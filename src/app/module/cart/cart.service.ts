import { prisma } from "../../lib/prisma";
import { AppError } from "../../shared/AppError";
import { getOrCreateCustomer } from "../../shared/customer";
import {
  IAddCartItemPayload,
  IUpdateCartItemPayload,
} from "./cart.interface";

const DELIVERY_FEE = 50;
const FREE_DELIVERY_THRESHOLD = 1000;

const round2 = (value: number) => Math.round(value * 100) / 100;

const cartInclude = {
  items: {
    orderBy: { createdAt: "asc" as const },
    include: {
      variant: {
        include: {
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
            },
          },
        },
      },
    },
  },
} as const;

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

const buildCartResponse = (cart: CartWithItems) => {
  const items = cart.items.map((item) => {
    const product = item.variant.product;
    const seller = product.seller;
    const category = product.category;

    const available =
      item.variant.isActive &&
      !product.isDeleted &&
      product.isActive &&
      product.status === "APPROVED" &&
      !seller.isDeleted &&
      seller.isActive &&
      !category.isDeleted &&
      category.isActive;

    return {
      id: item.id,
      quantity: item.quantity,
      unitPrice: item.variant.price,
      lineTotal: round2(item.variant.price * item.quantity),
      stock: item.variant.stock,
      available,
      variant: {
        id: item.variant.id,
        label: item.variant.label,
        unit: item.variant.unit,
        price: item.variant.price,
        mrp: item.variant.mrp,
        isActive: item.variant.isActive,
      },
      product: {
        id: product.id,
        name: product.name,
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

  return {
    id: cart.id,
    items,
    groups,
    summary: {
      itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
      lineCount: items.length,
      subtotal,
      deliveryFee,
      total: round2(subtotal + deliveryFee),
    },
  };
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
  const customer = await getOrCreateCustomer(userId);
  const variant = await getAvailableVariant(payload.variantId);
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

  return getCart(userId);
};

const updateCartItem = async (
  userId: string,
  itemId: string,
  payload: IUpdateCartItemPayload,
) => {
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

export const CartService = {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
};
