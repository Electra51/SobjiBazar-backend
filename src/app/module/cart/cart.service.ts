import { Prisma } from "../../../generated/prisma/client.js";
import { OfferStatus, ProductEventType } from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../shared/AppError.js";
import { getOrCreateCustomer } from "../../shared/customer.js";
import {
  applyOfferToPrice,
  pickActiveOffer,
} from "../weekly-discount/weekly-discount.utils.js";
import {
  IAddCartItemPayload,
  ICartItemsPayload,
  IUpdateCartItemPayload,
} from "./cart.interface.js";

const DELIVERY_FEE = 50;
const FREE_DELIVERY_THRESHOLD = 1000;

const round2 = (value: number) => Math.round(value * 100) / 100;

const cartVariantInclude = {
  product: {
    include: {
      images: { orderBy: { sortOrder: "asc" as const }, take: 1 },
      seller: {
        select: {
          id: true,
          name: true,
          slug: true,
          logo: true,
          minOrderAmount: true,
          commissionRate: true,
          isActive: true,
          isDeleted: true,
          userId: true,
        },
      },
      category: {
        select: {
          id: true,
          name: true,
          slug: true,
          isActive: true,
          isDeleted: true,
        },
      },
      weeklyDiscounts: {
        where: { status: OfferStatus.APPROVED, isActive: true },
        orderBy: { createdAt: "desc" as const },
      },
    },
  },
} as const;

const cartInclude = {
  items: {
    orderBy: { createdAt: "asc" as const },
    include: {
      variant: { include: cartVariantInclude },
    },
  },
} as const;

type CartVariantRow = Prisma.ProductVariantGetPayload<{
  include: typeof cartVariantInclude;
}>;

interface CartResponseSource {
  id: string;
  items: Array<{ id: string; quantity: number; variant: CartVariantRow }>;
}

export const getCartForCustomer = async (customerId: string) => {
  const existing = await prisma.cart.findUnique({
    where: { customerId },
    include: cartInclude,
  });

  if (existing) {
    return existing;
  }

  return prisma.cart.create({
    data: { customerId },
    include: cartInclude,
  });
};

type CartWithItems = NonNullable<
  Awaited<ReturnType<typeof getCartForCustomer>>
>;

const buildCartResponse = (cart: CartResponseSource) => {
  const items = cart.items.map((item) => {
    const product = item.variant.product;
    const seller = product.seller;
    const category = product.category;

    const available =
      item.variant.isActive &&
      !product.isDeleted &&
      product.isActive &&
      !product.isHiddenByAdmin &&
      product.status === "APPROVED" &&
      !seller.isDeleted &&
      seller.isActive &&
      !category.isDeleted &&
      category.isActive;

    const activeOffer = pickActiveOffer(product.weeklyDiscounts);
    const pricing = applyOfferToPrice(item.variant.price, activeOffer);
    const lineDiscount = round2(pricing.discountAmount * item.quantity);

    return {
      id: item.id,
      quantity: item.quantity,
      unitPrice: pricing.effectivePrice,
      originalUnitPrice: item.variant.price,
      discountAmount: lineDiscount,
      lineTotal: round2(pricing.effectivePrice * item.quantity),
      stock: item.variant.stock,
      available,
      weeklyDiscount: activeOffer
        ? {
            id: activeOffer.id,
            discountType: activeOffer.discountType,
            discountValue: activeOffer.discountValue,
            startAt: activeOffer.startAt,
            endAt: activeOffer.endAt,
          }
        : null,
      variant: {
        id: item.variant.id,
        label: item.variant.label,
        unit: item.variant.unit,
        price: item.variant.price,
        effectivePrice: pricing.effectivePrice,
        discountAmount: pricing.discountAmount,
        mrp: item.variant.mrp,
        isActive: item.variant.isActive,
      },
      product: {
        id: product.id,
        name: product.name,
        nameBn: product.nameBn,
        slug: product.slug,
        image: product.images[0]?.url ?? null,
      },
      seller: {
        id: seller.id,
        name: seller.name,
        slug: seller.slug,
        logo: seller.logo,
        minOrderAmount: seller.minOrderAmount,
      },
    };
  });

  const groupsMap = new Map<
    string,
    {
      seller: (typeof items)[number]["seller"];
      items: (typeof items)[number][];
      subtotal: number;
    }
  >();

  for (const item of items) {
    let group = groupsMap.get(item.seller.id);

    if (!group) {
      group = { seller: item.seller, items: [], subtotal: 0 };
      groupsMap.set(item.seller.id, group);
    }

    group.items.push(item);
    group.subtotal = round2(group.subtotal + item.lineTotal);
  }

  const groups = [...groupsMap.values()];
  const subtotal = round2(
    groups.reduce((sum, group) => sum + group.subtotal, 0),
  );
  const deliveryFee =
    items.length === 0 || subtotal >= FREE_DELIVERY_THRESHOLD
      ? 0
      : DELIVERY_FEE;
  const discountTotal = round2(
    items.reduce((sum, item) => sum + item.discountAmount, 0),
  );

  return {
    id: cart.id,
    items,
    groups,
    summary: {
      itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
      lineCount: items.length,
      subtotal,
      discountTotal,
      deliveryFee,
      total: round2(subtotal + deliveryFee),
    },
  };
};

const assertCustomerPurchaser = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });

  if (!user || user.role !== "CUSTOMER") {
    throw new AppError(403, "Only customer accounts can purchase products");
  }
};

const getOwnSellerId = async (userId: string) => {
  const seller = await prisma.seller.findUnique({
    where: { userId },
    select: { id: true },
  });

  return seller?.id ?? null;
};

const getAvailableVariant = async (variantId: string) => {
  const variant = await prisma.productVariant.findUnique({
    where: { id: variantId },
    include: {
      product: {
        include: {
          seller: true,
          category: true,
        },
      },
    },
  });

  if (!variant || !variant.isActive) {
    throw new AppError(404, "Product variant not found");
  }

  const product = variant.product;

  if (product.isDeleted || !product.isActive || product.status !== "APPROVED") {
    throw new AppError(400, "Product is not available");
  }

  if (product.seller.isDeleted || !product.seller.isActive) {
    throw new AppError(400, "Seller is not available");
  }

  if (product.category.isDeleted || !product.category.isActive) {
    throw new AppError(400, "Product category is not available");
  }

  return variant;
};

const getCart = async (userId: string) => {
  const customer = await getOrCreateCustomer(userId);
  const cart = await getCartForCustomer(customer.id);
  return buildCartResponse(cart);
};

const addCartItem = async (userId: string, payload: IAddCartItemPayload) => {
  await assertCustomerPurchaser(userId);
  const customer = await getOrCreateCustomer(userId);
  const variant = await getAvailableVariant(payload.variantId);
  const ownSellerId = await getOwnSellerId(userId);

  if (ownSellerId && variant.product.sellerId === ownSellerId) {
    throw new AppError(
      403,
      "You cannot add products from your own store to the cart",
    );
  }

  const cart = await getCartForCustomer(customer.id);

  const existingItem = cart.items.find(
    (item) => item.variantId === variant.id,
  );
  const newQuantity = (existingItem?.quantity ?? 0) + payload.quantity;

  if (newQuantity > variant.stock) {
    throw new AppError(
      409,
      `Only ${variant.stock} item(s) available in stock`,
    );
  }

  await prisma.cartItem.upsert({
    where: {
      cartId_variantId: {
        cartId: cart.id,
        variantId: variant.id,
      },
    },
    create: {
      cartId: cart.id,
      variantId: variant.id,
      quantity: newQuantity,
    },
    update: {
      quantity: newQuantity,
    },
  });

  // Track cart adds for trending products without failing the cart request.
  try {
    await prisma.productEvent.create({
      data: {
        productId: variant.productId,
        type: ProductEventType.CART_ADD,
      },
    });
  } catch (error) {
    console.error("Failed to track cart-add event", error);
  }

  return getCart(userId);
};

const updateCartItem = async (
  userId: string,
  itemId: string,
  payload: IUpdateCartItemPayload,
) => {
  await assertCustomerPurchaser(userId);
  const customer = await getOrCreateCustomer(userId);

  const cart = await prisma.cart.findUnique({
    where: { customerId: customer.id },
  });

  if (!cart) {
    throw new AppError(404, "Cart is empty");
  }

  const item = await prisma.cartItem.findFirst({
    where: { id: itemId, cartId: cart.id },
    include: { variant: true },
  });

  if (!item) {
    throw new AppError(404, "Cart item not found");
  }

  if (!item.variant.isActive) {
    throw new AppError(400, "Product variant is not available");
  }

  if (payload.quantity > item.variant.stock) {
    throw new AppError(
      409,
      `Only ${item.variant.stock} item(s) available in stock`,
    );
  }

  await prisma.cartItem.update({
    where: { id: item.id },
    data: { quantity: payload.quantity },
  });

  return getCart(userId);
};

const removeCartItem = async (userId: string, itemId: string) => {
  const customer = await getOrCreateCustomer(userId);

  const cart = await prisma.cart.findUnique({
    where: { customerId: customer.id },
  });

  if (!cart) {
    throw new AppError(404, "Cart is empty");
  }

  const deleted = await prisma.cartItem.deleteMany({
    where: { id: itemId, cartId: cart.id },
  });

  if (deleted.count === 0) {
    throw new AppError(404, "Cart item not found");
  }

  return getCart(userId);
};

const clearCart = async (userId: string) => {
  const customer = await getOrCreateCustomer(userId);

  const cart = await prisma.cart.findUnique({
    where: { customerId: customer.id },
  });

  if (cart) {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
  }

  return getCart(userId);
};

const isVariantAvailable = (variant: CartVariantRow) => {
  const product = variant.product;
  const seller = product.seller;
  const category = product.category;

  return (
    variant.isActive &&
    !product.isDeleted &&
    product.isActive &&
    !product.isHiddenByAdmin &&
    product.status === "APPROVED" &&
    !seller.isDeleted &&
    seller.isActive &&
    !category.isDeleted &&
    category.isActive
  );
};

const previewCart = async (payload: ICartItemsPayload) => {
  const quantityMap = new Map<string, number>();

  for (const item of payload.items) {
    const next = Math.min(
      99,
      (quantityMap.get(item.variantId) ?? 0) + item.quantity,
    );
    quantityMap.set(item.variantId, next);
  }

  const variantIds = [...quantityMap.keys()];
  const variants = variantIds.length
    ? await prisma.productVariant.findMany({
        where: { id: { in: variantIds } },
        include: cartVariantInclude,
      })
    : [];
  const variantMap = new Map(variants.map((variant) => [variant.id, variant]));

  const items = variantIds.flatMap((variantId) => {
    const variant = variantMap.get(variantId);
    const quantity = quantityMap.get(variantId) ?? 0;

    if (!variant || quantity <= 0) {
      return [];
    }

    return [{ id: variantId, quantity, variant }];
  });

  return buildCartResponse({ id: "guest-cart", items });
};

const mergeGuestCart = async (
  userId: string,
  payload: ICartItemsPayload,
) => {
  await assertCustomerPurchaser(userId);
  const customer = await getOrCreateCustomer(userId);
  const cart = await getCartForCustomer(customer.id);

  const quantityMap = new Map<string, number>();

  for (const item of payload.items) {
    const next = Math.min(
      99,
      (quantityMap.get(item.variantId) ?? 0) + item.quantity,
    );
    quantityMap.set(item.variantId, next);
  }

  if (quantityMap.size === 0) {
    return buildCartResponse(cart);
  }

  const [variants, ownSellerId] = await Promise.all([
    prisma.productVariant.findMany({
      where: { id: { in: [...quantityMap.keys()] } },
      include: cartVariantInclude,
    }),
    getOwnSellerId(userId),
  ]);
  const existingQuantity = new Map(
    cart.items.map((item) => [item.variantId, item.quantity]),
  );

  const operations: Prisma.PrismaPromise<unknown>[] = [];

  for (const variant of variants) {
    if (!isVariantAvailable(variant) || variant.stock <= 0) {
      continue;
    }

    if (ownSellerId && variant.product.sellerId === ownSellerId) {
      continue;
    }

    const guestQuantity = quantityMap.get(variant.id) ?? 0;
    const existing = existingQuantity.get(variant.id) ?? 0;
    const targetQuantity = Math.min(
      99,
      existing + guestQuantity,
      variant.stock,
    );

    if (targetQuantity <= 0) {
      continue;
    }

    operations.push(
      prisma.cartItem.upsert({
        where: {
          cartId_variantId: {
            cartId: cart.id,
            variantId: variant.id,
          },
        },
        create: {
          cartId: cart.id,
          variantId: variant.id,
          quantity: targetQuantity,
        },
        update: {
          quantity: targetQuantity,
        },
      }),
    );
  }

  if (operations.length > 0) {
    await prisma.$transaction(operations);
  }

  return getCart(userId);
};

export const CartService = {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
  previewCart,
  mergeGuestCart,
};
