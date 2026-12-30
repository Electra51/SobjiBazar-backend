import { Prisma } from "../../../generated/prisma/client.js";
import {
  NotificationType,
  OrderStatus,
  PaymentStatus,
  SellerOrderStatus,
  SettlementStatus,
} from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../shared/AppError.js";
import { getOrCreateCustomer } from "../../shared/customer.js";
import { getCartForCustomer } from "../cart/cart.service.js";
import {
  createNotifications,
  sendNotificationEmail,
} from "../notification/notification.service.js";
import {
  applyOfferToPrice,
  pickActiveOffer,
} from "../weekly-discount/weekly-discount.utils.js";
import {
  IAdminBulkOrderStatusPayload,
  IListAdminOrdersQuery,
  IListOrdersQuery,
  IListSellerOrdersQuery,
  IPlaceOrderPayload,
  IUpdateSellerOrderStatusPayload,
} from "./order.interface.js";

const DELIVERY_FEE = 50;
const FREE_DELIVERY_THRESHOLD = 1000;

const round2 = (value: number) => Math.round(value * 100) / 100;

const orderInclude = {
  customer: { select: { id: true, name: true, email: true } },
  deliverySlot: {
    select: { id: true, label: true, startTime: true, endTime: true },
  },
  sellerOrders: {
    orderBy: { createdAt: "asc" as const },
    include: {
      seller: { select: { id: true, name: true, slug: true, logo: true } },
      items: {
        orderBy: { createdAt: "asc" as const },
        include: {
          review: {
            select: {
              id: true,
              rating: true,
              comment: true,
              createdAt: true,
              updatedAt: true,
              isVisible: true,
            },
          },
        },
      },
    },
  },
} as const;

type OrderWithRelations = Prisma.OrderGetPayload<{
  include: typeof orderInclude;
}>;

const getProductImageMap = async (
  productIds: Array<string | null | undefined>,
) => {
  const ids = [...new Set(productIds.filter((id): id is string => Boolean(id)))];

  const products = ids.length
    ? await prisma.product.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          slug: true,
          images: {
            orderBy: { sortOrder: "asc" as const },
            select: { url: true, isPrimary: true },
          },
        },
      })
    : [];

  return new Map(
    products.map((product) => [
      product.id,
      {
        slug: product.slug,
        image:
          product.images.find((image) => image.isPrimary)?.url ??
          product.images[0]?.url ??
          null,
      },
    ]),
  );
};

/**
 * Order items store a snapshot of the product name/price, but not the image.
 * Attach the current product image and slug (when the product still exists)
 * for customer and seller order views.
 */
const withOrderItemImages = async (orders: OrderWithRelations[]) => {
  const productMap = await getProductImageMap(
    orders.flatMap((order) =>
      order.sellerOrders.flatMap((sellerOrder) =>
        sellerOrder.items.map((item) => item.productId),
      ),
    ),
  );

  return orders.map((order) => ({
    ...order,
    sellerOrders: order.sellerOrders.map((sellerOrder) => ({
      ...sellerOrder,
      items: sellerOrder.items.map((item) => {
        const product = item.productId
          ? productMap.get(item.productId)
          : undefined;

        return {
          ...item,
          productImage: product?.image ?? null,
          productSlug: product?.slug ?? null,
        };
      }),
    })),
  }));
};

const withSellerOrderItemImages = async <
  T extends { items: Array<{ productId: string | null }> },
>(
  sellerOrders: T[],
) => {
  const productMap = await getProductImageMap(
    sellerOrders.flatMap((sellerOrder) =>
      sellerOrder.items.map((item) => item.productId),
    ),
  );

  return sellerOrders.map((sellerOrder) => ({
    ...sellerOrder,
    items: sellerOrder.items.map((item) => {
      const product = item.productId
        ? productMap.get(item.productId)
        : undefined;

      return {
        ...item,
        productImage: product?.image ?? null,
        productSlug: product?.slug ?? null,
      };
    }),
  }));
};

const sellerOrderInclude = {
  order: {
    select: {
      id: true,
      orderNumber: true,
      status: true,
      paymentMethod: true,
      paymentStatus: true,
      shippingFullName: true,
      shippingPhone: true,
      shippingAddressLine1: true,
      shippingAddressLine2: true,
      shippingCity: true,
      shippingState: true,
      shippingPostalCode: true,
      shippingCountry: true,
      placedAt: true,
      customer: {
        select: { userId: true, email: true, name: true },
      },
    },
  },
  items: { orderBy: { createdAt: "asc" as const } },
  payout: {
    select: {
      id: true,
      amount: true,
      method: true,
      reference: true,
      paidAt: true,
    },
  },
} as const;

// Sellers confirm, pack and mark an order as ready for pickup. Delivery is
// controlled by the admin delivery team from READY onwards.
const sellerAllowedTransitions: Record<
  SellerOrderStatus,
  SellerOrderStatus[]
> = {
  [SellerOrderStatus.PLACED]: [
    SellerOrderStatus.CONFIRMED,
    SellerOrderStatus.CANCELLED,
  ],
  [SellerOrderStatus.CONFIRMED]: [
    SellerOrderStatus.PACKING,
    SellerOrderStatus.CANCELLED,
  ],
  [SellerOrderStatus.PACKING]: [
    SellerOrderStatus.READY,
    SellerOrderStatus.CANCELLED,
  ],
  [SellerOrderStatus.READY]: [],
  [SellerOrderStatus.OUT_FOR_DELIVERY]: [],
  [SellerOrderStatus.DELIVERED]: [],
  [SellerOrderStatus.CANCELLED]: [],
};

// Admin delivery team manages the complete fulfilment path.
const adminAllowedTransitions: Record<
  SellerOrderStatus,
  SellerOrderStatus[]
> = {
  [SellerOrderStatus.PLACED]: [
    SellerOrderStatus.CONFIRMED,
    SellerOrderStatus.CANCELLED,
  ],
  [SellerOrderStatus.CONFIRMED]: [
    SellerOrderStatus.PACKING,
    SellerOrderStatus.CANCELLED,
  ],
  [SellerOrderStatus.PACKING]: [
    SellerOrderStatus.READY,
    SellerOrderStatus.CANCELLED,
  ],
  [SellerOrderStatus.READY]: [
    SellerOrderStatus.OUT_FOR_DELIVERY,
    SellerOrderStatus.CANCELLED,
  ],
  [SellerOrderStatus.OUT_FOR_DELIVERY]: [SellerOrderStatus.DELIVERED],
  [SellerOrderStatus.DELIVERED]: [],
  [SellerOrderStatus.CANCELLED]: [],
};

const generateOrderNumber = () => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `SB-${date}-${random}`;
};

const parseDeliveryDate = (value: string) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(400, "Invalid delivery date");
  }

  return parsed;
};

const getSellerForUser = async (userId: string) => {
  const seller = await prisma.seller.findUnique({ where: { userId } });

  if (!seller || seller.isDeleted || !seller.isActive) {
    throw new AppError(403, "Seller profile is not active");
  }

  return seller;
};

const syncOrderStatus = async (
  tx: Prisma.TransactionClient,
  orderId: string,
) => {
  const sellerOrders = await tx.sellerOrder.findMany({
    where: { orderId },
    select: { status: true },
  });

  if (sellerOrders.length === 0) {
    return;
  }

  const statuses = sellerOrders.map((sellerOrder) => sellerOrder.status);
  let nextStatus: OrderStatus;

  if (statuses.every((status) => status === SellerOrderStatus.CANCELLED)) {
    nextStatus = OrderStatus.CANCELLED;
  } else if (
    statuses.every(
      (status) =>
        status === SellerOrderStatus.DELIVERED ||
        status === SellerOrderStatus.CANCELLED,
    )
  ) {
    nextStatus = OrderStatus.DELIVERED;
  } else {
    const activeStatuses: SellerOrderStatus[] = statuses.filter(
      (status) =>
        status !== SellerOrderStatus.CANCELLED &&
        status !== SellerOrderStatus.DELIVERED,
    );

    const progression: SellerOrderStatus[] = [
      SellerOrderStatus.PLACED,
      SellerOrderStatus.CONFIRMED,
      SellerOrderStatus.PACKING,
      SellerOrderStatus.READY,
      SellerOrderStatus.OUT_FOR_DELIVERY,
    ];

    const leastAdvanced =
      progression.find((status) => activeStatuses.includes(status)) ??
      SellerOrderStatus.OUT_FOR_DELIVERY;

    switch (leastAdvanced) {
      case SellerOrderStatus.PLACED:
        nextStatus = OrderStatus.PLACED;
        break;
      case SellerOrderStatus.CONFIRMED:
        nextStatus = OrderStatus.CONFIRMED;
        break;
      case SellerOrderStatus.PACKING:
      case SellerOrderStatus.READY:
        nextStatus = OrderStatus.PACKING;
        break;
      default:
        nextStatus = OrderStatus.OUT_FOR_DELIVERY;
    }
  }

  await tx.order.update({
    where: { id: orderId },
    data: {
      status: nextStatus,
      ...(nextStatus === OrderStatus.DELIVERED
        ? { deliveredAt: new Date(), paymentStatus: PaymentStatus.PAID }
        : {}),
      ...(nextStatus === OrderStatus.CANCELLED
        ? { cancelledAt: new Date() }
        : {}),
    },
  });
};

const placeOrder = async (userId: string, payload: IPlaceOrderPayload) => {
  const customer = await getOrCreateCustomer(userId);

  const address = await prisma.address.findFirst({
    where: {
      id: payload.addressId,
      customerId: customer.id,
      isDeleted: false,
    },
  });

  if (!address) {
    throw new AppError(404, "Delivery address not found");
  }

  const cart = await getCartForCustomer(customer.id);

  if (!cart || cart.items.length === 0) {
    throw new AppError(400, "Cart is empty");
  }

  type CartItem = (typeof cart.items)[number];

  const groups = new Map<
    string,
    {
      seller: CartItem["variant"]["product"]["seller"];
      items: CartItem[];
      subtotal: number;
    }
  >();
  const itemPricing = new Map<string, ReturnType<typeof applyOfferToPrice>>();

  for (const item of cart.items) {
    const product = item.variant.product;
    const seller = product.seller;
    const category = product.category;

    if (
      !item.variant.isActive ||
      product.isDeleted ||
      !product.isActive ||
      product.isHiddenByAdmin ||
      product.status !== "APPROVED"
    ) {
      throw new AppError(400, `${product.name} is no longer available`);
    }

    if (seller.isDeleted || !seller.isActive) {
      throw new AppError(400, `Seller ${seller.name} is not available`);
    }

    if (category.isDeleted || !category.isActive) {
      throw new AppError(400, `Category for ${product.name} is not available`);
    }

    if (item.quantity > item.variant.stock) {
      throw new AppError(
        409,
        `Only ${item.variant.stock} item(s) of ${product.name} left in stock`,
      );
    }

    let group = groups.get(seller.id);

    if (!group) {
      group = { seller, items: [], subtotal: 0 };
      groups.set(seller.id, group);
    }

    const activeOffer = pickActiveOffer(product.weeklyDiscounts);
    const pricing = applyOfferToPrice(item.variant.price, activeOffer);
    itemPricing.set(item.id, pricing);

    group.items.push(item);
    group.subtotal = round2(
      group.subtotal + pricing.effectivePrice * item.quantity,
    );
  }

  for (const group of groups.values()) {
    if (group.subtotal < group.seller.minOrderAmount) {
      throw new AppError(
        400,
        `Minimum order amount for ${group.seller.name} is ${group.seller.minOrderAmount}`,
      );
    }
  }

  const subtotal = round2(
    [...groups.values()].reduce((sum, group) => sum + group.subtotal, 0),
  );
  const discount = round2(
    cart.items.reduce((sum, item) => {
      const pricing = itemPricing.get(item.id);
      return sum + (pricing?.discountAmount ?? 0) * item.quantity;
    }, 0),
  );
  const deliveryFee = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
  const total = round2(subtotal + deliveryFee);
  const orderNumber = generateOrderNumber();

  let deliverySlot: { id: string; capacity: number } | null = null;
  let deliveryDate: Date | undefined;

  if (payload.deliverySlotId && payload.deliveryDate) {
    const slot = await prisma.deliverySlot.findUnique({
      where: { id: payload.deliverySlotId },
    });

    if (!slot || !slot.isActive) {
      throw new AppError(404, "Selected delivery slot is not available");
    }

    deliveryDate = parseDeliveryDate(payload.deliveryDate);

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    if (deliveryDate < today) {
      throw new AppError(400, "Delivery date cannot be in the past");
    }

    deliverySlot = { id: slot.id, capacity: slot.capacity };
  }

  const order = await prisma.$transaction(
    async (tx) => {
      if (deliverySlot && deliveryDate) {
        const booked = await tx.order.count({
          where: {
            deliverySlotId: deliverySlot.id,
            deliveryDate,
            status: { not: OrderStatus.CANCELLED },
          },
        });

        if (booked >= deliverySlot.capacity) {
          throw new AppError(409, "Selected delivery slot is fully booked");
        }
      }

      for (const item of cart.items) {
        const stockUpdate = await tx.productVariant.updateMany({
          where: {
            id: item.variantId,
            isActive: true,
            stock: { gte: item.quantity },
          },
          data: { stock: { decrement: item.quantity } },
        });

        if (stockUpdate.count === 0) {
          throw new AppError(
            409,
            `${item.variant.product.name} just went out of stock`,
          );
        }
      }

      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          customerId: customer.id,
          shippingFullName: address.fullName,
          shippingPhone: address.phone,
          shippingAddressLine1: address.addressLine1,
          shippingAddressLine2: address.addressLine2,
          shippingCity: address.city,
          shippingState: address.state,
          shippingPostalCode: address.postalCode,
          shippingCountry: address.country,
          subtotal,
          deliveryFee,
          discount,
          total,
          paymentMethod: payload.paymentMethod,
          status: OrderStatus.PLACED,
          note: payload.note,
          deliverySlotId: deliverySlot?.id,
          deliveryDate,
          sellerOrders: {
            create: [...groups.values()].map((group) => {
              const commissionAmount = round2(
                (group.subtotal * group.seller.commissionRate) / 100,
              );

              return {
                sellerId: group.seller.id,
                subtotal: group.subtotal,
                commissionRate: group.seller.commissionRate,
                commissionAmount,
                sellerEarning: round2(group.subtotal - commissionAmount),
                status: SellerOrderStatus.PLACED,
                items: {
                  create: group.items.map((item) => {
                    const pricing = itemPricing.get(item.id) ?? {
                      effectivePrice: item.variant.price,
                      discountAmount: 0,
                      discountPercent: 0,
                    };

                    return {
                      variantId: item.variantId,
                      productId: item.variant.product.id,
                      productName: item.variant.product.name,
                      variantLabel: item.variant.label,
                      unit: item.variant.unit,
                      unitPrice: pricing.effectivePrice,
                      originalPrice: item.variant.price,
                      discountAmount: round2(
                        pricing.discountAmount * item.quantity,
                      ),
                      quantity: item.quantity,
                      totalPrice: round2(
                        pricing.effectivePrice * item.quantity,
                      ),
                    };
                  }),
                },
              };
            }),
          },
        },
        include: orderInclude,
      });

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

      return createdOrder;
    },
    { timeout: 30_000 },
  );

  try {
    const notifications: {
      userId: string;
      type: NotificationType;
      title: string;
      message: string;
      data: { orderId: string };
    }[] = [];

    if (customer.userId) {
      notifications.push({
        userId: customer.userId,
        type: NotificationType.ORDER_PLACED,
        title: "Order placed",
        message: `Your order ${order.orderNumber} has been placed successfully.`,
        data: { orderId: order.id },
      });
    }

    for (const group of groups.values()) {
      if (group.seller.userId) {
        notifications.push({
          userId: group.seller.userId,
          type: NotificationType.ORDER_PLACED,
          title: "New order received",
          message: `You have a new order ${order.orderNumber}.`,
          data: { orderId: order.id },
        });
      }
    }

    await createNotifications(notifications);

    sendNotificationEmail(
      customer.email,
      "Order placed",
      `Your order ${order.orderNumber} has been placed successfully.`,
    );
  } catch (error) {
    console.error("Order notification failed", error);
  }

  return order;
};

const getMyOrders = async (userId: string, query: IListOrdersQuery) => {
  const customer = await getOrCreateCustomer(userId);
  const { page, limit, status: orderStatus } = query;

  const where: Prisma.OrderWhereInput = {
    customerId: customer.id,
    ...(orderStatus ? { status: orderStatus } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: orderInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.order.count({ where }),
  ]);

  return {
    items: await withOrderItemImages(items),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const getMyOrderById = async (userId: string, orderId: string) => {
  const customer = await getOrCreateCustomer(userId);

  const order = await prisma.order.findFirst({
    where: { id: orderId, customerId: customer.id },
    include: orderInclude,
  });

  if (!order) {
    throw new AppError(404, "Order not found");
  }

  const [withImages] = await withOrderItemImages([order]);
  return withImages;
};

const cancelMyOrder = async (userId: string, orderId: string) => {
  const customer = await getOrCreateCustomer(userId);

  const order = await prisma.order.findFirst({
    where: { id: orderId, customerId: customer.id },
    include: {
      sellerOrders: {
        include: {
          items: true,
          seller: { select: { userId: true } },
        },
      },
    },
  });

  if (!order) {
    throw new AppError(404, "Order not found");
  }

  if (order.status === OrderStatus.CANCELLED) {
    throw new AppError(409, "Order is already cancelled");
  }

  if (
    order.status === OrderStatus.DELIVERED ||
    order.status === OrderStatus.COMPLETED
  ) {
    throw new AppError(409, "Delivered orders cannot be cancelled");
  }

  if (
    order.status !== OrderStatus.PLACED &&
    order.status !== OrderStatus.CONFIRMED
  ) {
    throw new AppError(
      409,
      "Order cannot be cancelled after packing has started",
    );
  }

  const cancellableSellerOrders = order.sellerOrders.filter(
    (sellerOrder) => sellerOrder.status !== SellerOrderStatus.CANCELLED,
  );

  if (
    cancellableSellerOrders.some(
      (sellerOrder) => sellerOrder.status === SellerOrderStatus.DELIVERED,
    )
  ) {
    throw new AppError(409, "Some items in this order are already delivered");
  }

  const cancelledOrder = await prisma.$transaction(
    async (tx) => {
      for (const sellerOrder of cancellableSellerOrders) {
        for (const item of sellerOrder.items) {
          if (item.variantId) {
            await tx.productVariant.update({
              where: { id: item.variantId },
              data: { stock: { increment: item.quantity } },
            });
          }
        }

        await tx.sellerOrder.update({
          where: { id: sellerOrder.id },
          data: { status: SellerOrderStatus.CANCELLED },
        });
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledAt: new Date(),
        },
      });

      return tx.order.findUniqueOrThrow({
        where: { id: order.id },
        include: orderInclude,
      });
    },
    { timeout: 30_000 },
  );

  try {
    const sellerUserIds = [
      ...new Set(
        cancellableSellerOrders
          .map((sellerOrder) => sellerOrder.seller.userId)
          .filter((value): value is string => Boolean(value)),
      ),
    ];

    await createNotifications(
      sellerUserIds.map((userId) => ({
        userId,
        type: NotificationType.ORDER_STATUS,
        title: "Order cancelled",
        message: `Order ${order.orderNumber} was cancelled by the customer.`,
        data: { orderId: order.id },
      })),
    );
  } catch (error) {
    console.error("Order cancellation notification failed", error);
  }

  return cancelledOrder;
};

const getSellerOrders = async (
  userId: string,
  query: IListSellerOrdersQuery,
) => {
  const seller = await getSellerForUser(userId);
  const { page, limit, status: sellerOrderStatus } = query;

  const where: Prisma.SellerOrderWhereInput = {
    sellerId: seller.id,
    ...(sellerOrderStatus ? { status: sellerOrderStatus } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.sellerOrder.findMany({
      where,
      include: sellerOrderInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.sellerOrder.count({ where }),
  ]);

  return {
    items: await withSellerOrderItemImages(items),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const getSellerOrderById = async (userId: string, sellerOrderId: string) => {
  const seller = await getSellerForUser(userId);

  const sellerOrder = await prisma.sellerOrder.findFirst({
    where: { id: sellerOrderId, sellerId: seller.id },
    include: sellerOrderInclude,
  });

  if (!sellerOrder) {
    throw new AppError(404, "Seller order not found");
  }

  const [withImages] = await withSellerOrderItemImages([sellerOrder]);
  return withImages;
};

type OrderStatusActor = "SELLER" | "ADMIN";

const updateSellerOrderStatusInternal = async (
  actor: OrderStatusActor,
  userId: string | null,
  sellerOrderId: string,
  payload: IUpdateSellerOrderStatusPayload,
) => {
  let sellerIdFilter: string | undefined;

  if (actor === "SELLER") {
    if (!userId) {
      throw new AppError(401, "Unauthorized");
    }
    const seller = await getSellerForUser(userId);
    sellerIdFilter = seller.id;
  }

  const sellerOrder = await prisma.sellerOrder.findFirst({
    where: {
      id: sellerOrderId,
      ...(sellerIdFilter ? { sellerId: sellerIdFilter } : {}),
    },
    include: {
      items: true,
      seller: { select: { userId: true } },
      order: {
        select: {
          id: true,
          status: true,
          orderNumber: true,
          customer: { select: { userId: true, email: true } },
        },
      },
    },
  });

  if (!sellerOrder) {
    throw new AppError(
      404,
      actor === "SELLER" ? "Seller order not found" : "Order package not found",
    );
  }

  if (sellerOrder.order.status === OrderStatus.CANCELLED) {
    throw new AppError(409, "Order is already cancelled");
  }

  const transitions =
    actor === "ADMIN" ? adminAllowedTransitions : sellerAllowedTransitions;

  if (!transitions[sellerOrder.status].includes(payload.status)) {
    throw new AppError(
      400,
      `Cannot change status from ${sellerOrder.status} to ${payload.status}`,
    );
  }

  const updatedSellerOrder = await prisma.$transaction(
    async (tx) => {
      if (payload.status === SellerOrderStatus.CANCELLED) {
        for (const item of sellerOrder.items) {
          if (item.variantId) {
            await tx.productVariant.update({
              where: { id: item.variantId },
              data: { stock: { increment: item.quantity } },
            });
          }
        }
      }

      await tx.sellerOrder.update({
        where: { id: sellerOrder.id },
        data: {
          status: payload.status,
          ...(payload.status === SellerOrderStatus.DELIVERED
            ? {
                paymentStatus: PaymentStatus.PAID,
                paymentCollectedAt: new Date(),
                settlementStatus: SettlementStatus.ELIGIBLE,
              }
            : {}),
          ...(payload.status === SellerOrderStatus.CANCELLED
            ? {
                paymentStatus: PaymentStatus.PENDING,
                settlementStatus: SettlementStatus.PENDING,
              }
            : {}),
        },
      });

      await syncOrderStatus(tx, sellerOrder.order.id);

      return tx.sellerOrder.findUniqueOrThrow({
        where: { id: sellerOrder.id },
        include: sellerOrderInclude,
      });
    },
    { timeout: 30_000 },
  );

  const customer = updatedSellerOrder.order.customer;

  try {
    const notifications = [];

    if (customer?.userId) {
      notifications.push({
        userId: customer.userId,
        type: NotificationType.ORDER_STATUS,
        title: "Order status updated",
        message: `Order ${updatedSellerOrder.order.orderNumber} is now ${payload.status}.`,
        data: { orderId: updatedSellerOrder.order.id },
      });
    }

    if (actor === "ADMIN" && sellerOrder.seller.userId) {
      notifications.push({
        userId: sellerOrder.seller.userId,
        type: NotificationType.ORDER_STATUS,
        title: "Order status updated by delivery team",
        message: `Order ${updatedSellerOrder.order.orderNumber} is now ${payload.status}.`,
        data: { orderId: updatedSellerOrder.order.id },
      });
    }

    if (notifications.length > 0) {
      await createNotifications(notifications);
    }

    if (customer?.email) {
      sendNotificationEmail(
        customer.email,
        "Order status updated",
        `Order ${updatedSellerOrder.order.orderNumber} is now ${payload.status}.`,
      );
    }
  } catch (error) {
    console.error("Order status notification failed", error);
  }

  const [withImages] = await withSellerOrderItemImages([updatedSellerOrder]);
  return withImages;
};

const updateSellerOrderStatus = async (
  userId: string,
  sellerOrderId: string,
  payload: IUpdateSellerOrderStatusPayload,
) => {
  return updateSellerOrderStatusInternal(
    "SELLER",
    userId,
    sellerOrderId,
    payload,
  );
};

const updateAdminSellerOrderStatus = async (
  adminUserId: string,
  sellerOrderId: string,
  payload: IUpdateSellerOrderStatusPayload,
) => {
  return updateSellerOrderStatusInternal(
    "ADMIN",
    adminUserId,
    sellerOrderId,
    payload,
  );
};

const adminBulkActionStatus: Record<
  IAdminBulkOrderStatusPayload["action"],
  SellerOrderStatus
> = {
  CONFIRM: SellerOrderStatus.CONFIRMED,
  OUT_FOR_DELIVERY: SellerOrderStatus.OUT_FOR_DELIVERY,
  DELIVERED: SellerOrderStatus.DELIVERED,
};

const adminBulkActionLabel: Record<
  IAdminBulkOrderStatusPayload["action"],
  string
> = {
  CONFIRM: "confirmed",
  OUT_FOR_DELIVERY: "out for delivery",
  DELIVERED: "delivered",
};

/**
 * Order-level delivery actions for admin. Updates every active seller package
 * together so the admin does not have to click store-by-store, and can still
 * deliver even if a seller has not moved their package to READY.
 */
const updateAdminOrderStatusBulk = async (
  orderId: string,
  payload: IAdminBulkOrderStatusPayload,
) => {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      customer: { select: { userId: true, email: true } },
      sellerOrders: {
        include: { seller: { select: { userId: true } } },
      },
    },
  });

  if (!order) {
    throw new AppError(404, "Order not found");
  }

  if (order.status === OrderStatus.CANCELLED) {
    throw new AppError(409, "Order is already cancelled");
  }

  const activeStatuses = order.sellerOrders.filter(
    (sellerOrder) =>
      sellerOrder.status !== SellerOrderStatus.DELIVERED &&
      sellerOrder.status !== SellerOrderStatus.CANCELLED,
  );

  const targets = order.sellerOrders.filter((sellerOrder) => {
    if (payload.action === "CONFIRM") {
      return sellerOrder.status === SellerOrderStatus.PLACED;
    }

    if (payload.action === "OUT_FOR_DELIVERY") {
      return (
        sellerOrder.status !== SellerOrderStatus.DELIVERED &&
        sellerOrder.status !== SellerOrderStatus.CANCELLED &&
        sellerOrder.status !== SellerOrderStatus.OUT_FOR_DELIVERY
      );
    }

    return (
      sellerOrder.status !== SellerOrderStatus.DELIVERED &&
      sellerOrder.status !== SellerOrderStatus.CANCELLED
    );
  });

  if (targets.length === 0) {
    if (
      payload.action === "OUT_FOR_DELIVERY" &&
      activeStatuses.length > 0 &&
      activeStatuses.every(
        (sellerOrder) =>
          sellerOrder.status === SellerOrderStatus.OUT_FOR_DELIVERY,
      )
    ) {
      return order;
    }

    throw new AppError(
      409,
      payload.action === "CONFIRM"
        ? "No placed packages are waiting for confirmation"
        : payload.action === "OUT_FOR_DELIVERY"
          ? "No packages are ready to be dispatched"
          : "No active packages are left to deliver",
    );
  }

  const nextStatus = adminBulkActionStatus[payload.action];
  const targetIds = targets.map((sellerOrder) => sellerOrder.id);
  const deliveredAt = new Date();

  const updatedOrder = await prisma.$transaction(
    async (tx) => {
      await tx.sellerOrder.updateMany({
        where: { id: { in: targetIds } },
        data: {
          status: nextStatus,
          ...(nextStatus === SellerOrderStatus.DELIVERED
            ? {
                paymentStatus: PaymentStatus.PAID,
                paymentCollectedAt: deliveredAt,
                settlementStatus: SettlementStatus.ELIGIBLE,
              }
            : {}),
        },
      });

      await syncOrderStatus(tx, orderId);

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: orderInclude,
      });
    },
    { timeout: 30_000 },
  );

  try {
    const notifications = [];

    if (order.customer.userId) {
      notifications.push({
        userId: order.customer.userId,
        type: NotificationType.ORDER_STATUS,
        title: "Order status updated",
        message: `Order ${order.orderNumber} is ${adminBulkActionLabel[payload.action]}.`,
        data: { orderId },
      });
    }

    const sellerUserIds = [
      ...new Set(
        order.sellerOrders
          .map((sellerOrder) => sellerOrder.seller.userId)
          .filter((userId): userId is string => Boolean(userId)),
      ),
    ];

    for (const sellerUserId of sellerUserIds) {
      notifications.push({
        userId: sellerUserId,
        type: NotificationType.ORDER_STATUS,
        title: "Order status updated by delivery team",
        message: `Order ${order.orderNumber} is ${adminBulkActionLabel[payload.action]}.`,
        data: { orderId },
      });
    }

    if (notifications.length > 0) {
      await createNotifications(notifications);
    }

    if (order.customer.email) {
      sendNotificationEmail(
        order.customer.email,
        "Order status updated",
        `Order ${order.orderNumber} is ${adminBulkActionLabel[payload.action]}.`,
      );
    }
  } catch (error) {
    console.error("Order status notification failed", error);
  }

  return updatedOrder;
};

const getAdminOrders = async (query: IListAdminOrdersQuery) => {
  const { page, limit, status: orderStatus, search } = query;

  const where: Prisma.OrderWhereInput = {
    ...(orderStatus ? { status: orderStatus } : {}),
    ...(search
      ? {
          orderNumber: { contains: search, mode: "insensitive" },
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: orderInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.order.count({ where }),
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const getAdminOrderById = async (orderId: string) => {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: orderInclude,
  });

  if (!order) {
    throw new AppError(404, "Order not found");
  }

  return order;
};

export const OrderService = {
  placeOrder,
  getMyOrders,
  getMyOrderById,
  cancelMyOrder,
  getSellerOrders,
  getSellerOrderById,
  updateSellerOrderStatus,
  updateAdminSellerOrderStatus,
  updateAdminOrderStatusBulk,
  getAdminOrders,
  getAdminOrderById,
};
