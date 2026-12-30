import {
  SettlementStatus,
  SellerOrderStatus,
} from "../../../generated/prisma/enums.js";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../shared/AppError.js";
import { ICreatePayoutPayload } from "./payout.interface.js";

const round2 = (value: number) => Math.round(value * 100) / 100;

const getSellerForUser = async (userId: string) => {
  const seller = await prisma.seller.findUnique({ where: { userId } });

  if (!seller || seller.isDeleted) {
    throw new AppError(404, "Seller profile not found");
  }

  return seller;
};

const payoutSellerSelect = {
  id: true,
  name: true,
  email: true,
} as const;

const getSellerEarnings = async (userId: string) => {
  const seller = await getSellerForUser(userId);
  const deliveredWhere = {
    sellerId: seller.id,
    status: SellerOrderStatus.DELIVERED,
  } as const;

  const [
    deliveredOrders,
    unitsAggregate,
    totals,
    pendingTotals,
    pendingPackages,
    paidTotals,
    paidPackages,
    inProgressOrders,
    cancelledOrders,
    productRows,
    payoutRows,
  ] = await Promise.all([
    prisma.sellerOrder.count({ where: deliveredWhere }),
    prisma.orderItem.aggregate({
      where: { sellerOrder: deliveredWhere },
      _sum: { quantity: true },
    }),
    prisma.sellerOrder.aggregate({
      where: deliveredWhere,
      _sum: { subtotal: true, commissionAmount: true, sellerEarning: true },
    }),
    prisma.sellerOrder.aggregate({
      where: {
        ...deliveredWhere,
        settlementStatus: { not: SettlementStatus.PAID },
      },
      _sum: { sellerEarning: true },
    }),
    prisma.sellerOrder.count({
      where: {
        ...deliveredWhere,
        settlementStatus: { not: SettlementStatus.PAID },
      },
    }),
    prisma.sellerOrder.aggregate({
      where: {
        ...deliveredWhere,
        settlementStatus: SettlementStatus.PAID,
      },
      _sum: { sellerEarning: true },
    }),
    prisma.sellerOrder.count({
      where: {
        ...deliveredWhere,
        settlementStatus: SettlementStatus.PAID,
      },
    }),
    prisma.sellerOrder.count({
      where: {
        sellerId: seller.id,
        status: {
          in: [
            SellerOrderStatus.PLACED,
            SellerOrderStatus.CONFIRMED,
            SellerOrderStatus.PACKING,
            SellerOrderStatus.READY,
            SellerOrderStatus.OUT_FOR_DELIVERY,
          ],
        },
      },
    }),
    prisma.sellerOrder.count({
      where: { sellerId: seller.id, status: SellerOrderStatus.CANCELLED },
    }),
    prisma.orderItem.groupBy({
      by: ["productId", "productName"],
      where: {
        sellerOrder: deliveredWhere,
        productId: { not: null },
      },
      _sum: { quantity: true, totalPrice: true },
      orderBy: { _sum: { quantity: "desc" } },
      take: 10,
    }),
    prisma.sellerPayout.findMany({
      where: { sellerId: seller.id },
      orderBy: { paidAt: "desc" },
      include: { _count: { select: { sellerOrders: true } } },
    }),
  ]);

  const productIds = productRows
    .map((row) => row.productId)
    .filter((id): id is string => Boolean(id));

  const products = productIds.length
    ? await prisma.product.findMany({
        where: { id: { in: productIds } },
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

  const productMap = new Map(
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

  return {
    seller: {
      id: seller.id,
      name: seller.name,
      commissionRate: seller.commissionRate,
    },
    summary: {
      deliveredOrders,
      unitsSold: unitsAggregate._sum.quantity ?? 0,
      grossSales: round2(totals._sum.subtotal ?? 0),
      commissionTotal: round2(totals._sum.commissionAmount ?? 0),
      netEarnings: round2(totals._sum.sellerEarning ?? 0),
      pendingPayout: round2(pendingTotals._sum.sellerEarning ?? 0),
      pendingPackages,
      paidOut: round2(paidTotals._sum.sellerEarning ?? 0),
      paidPackages,
      inProgressOrders,
      cancelledOrders,
    },
    topProducts: productRows.map((row) => {
      const product = row.productId
        ? productMap.get(row.productId)
        : undefined;

      return {
        productId: row.productId,
        name: row.productName,
        slug: product?.slug ?? null,
        image: product?.image ?? null,
        unitsSold: row._sum.quantity ?? 0,
        grossSales: round2(row._sum.totalPrice ?? 0),
      };
    }),
    payouts: payoutRows.map((payout) => ({
      id: payout.id,
      amount: round2(payout.amount),
      method: payout.method,
      reference: payout.reference,
      note: payout.note,
      paidAt: payout.paidAt,
      orderCount: payout._count.sellerOrders,
    })),
  };
};

const getAdminPayoutOverview = async () => {
  const [sellers, eligibleRows, paidRows, recentPayouts] = await Promise.all([
    prisma.seller.findMany({
      where: { isDeleted: false },
      select: {
        id: true,
        name: true,
        email: true,
        commissionRate: true,
        isActive: true,
      },
      orderBy: { name: "asc" },
    }),
    prisma.sellerOrder.groupBy({
      by: ["sellerId"],
      where: {
        status: SellerOrderStatus.DELIVERED,
        settlementStatus: SettlementStatus.ELIGIBLE,
      },
      _sum: { sellerEarning: true, subtotal: true, commissionAmount: true },
      _count: { _all: true },
    }),
    prisma.sellerPayout.groupBy({
      by: ["sellerId"],
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.sellerPayout.findMany({
      orderBy: { paidAt: "desc" },
      take: 20,
      include: {
        seller: { select: payoutSellerSelect },
        _count: { select: { sellerOrders: true } },
      },
    }),
  ]);

  const eligibleMap = new Map(eligibleRows.map((row) => [row.sellerId, row]));
  const paidMap = new Map(paidRows.map((row) => [row.sellerId, row]));

  const payoutSellers = sellers
    .map((seller) => {
      const eligible = eligibleMap.get(seller.id);
      const paid = paidMap.get(seller.id);

      return {
        ...seller,
        eligibleOrders: eligible?._count._all ?? 0,
        eligibleAmount: round2(eligible?._sum.sellerEarning ?? 0),
        eligibleGross: round2(eligible?._sum.subtotal ?? 0),
        eligibleCommission: round2(eligible?._sum.commissionAmount ?? 0),
        paidAmount: round2(paid?._sum.amount ?? 0),
        payoutCount: paid?._count._all ?? 0,
      };
    })
    .sort(
      (first, second) =>
        second.eligibleAmount - first.eligibleAmount ||
        first.name.localeCompare(second.name),
    );

  return {
    sellers: payoutSellers,
    totals: {
      eligibleAmount: round2(
        payoutSellers.reduce((sum, seller) => sum + seller.eligibleAmount, 0),
      ),
      paidAmount: round2(
        payoutSellers.reduce((sum, seller) => sum + seller.paidAmount, 0),
      ),
    },
    recentPayouts: recentPayouts.map((payout) => ({
      id: payout.id,
      amount: round2(payout.amount),
      method: payout.method,
      reference: payout.reference,
      note: payout.note,
      paidAt: payout.paidAt,
      seller: payout.seller,
      orderCount: payout._count.sellerOrders,
    })),
  };
};

const createSellerPayout = async (
  adminUserId: string,
  payload: ICreatePayoutPayload,
) => {
  const seller = await prisma.seller.findUnique({
    where: { id: payload.sellerId },
  });

  if (!seller || seller.isDeleted) {
    throw new AppError(404, "Seller not found");
  }

  const payout = await prisma.$transaction(
    async (tx) => {
      const eligibleOrders = await tx.sellerOrder.findMany({
        where: {
          sellerId: seller.id,
          status: SellerOrderStatus.DELIVERED,
          settlementStatus: SettlementStatus.ELIGIBLE,
          payoutId: null,
        },
        select: { id: true, sellerEarning: true },
      });

      if (eligibleOrders.length === 0) {
        throw new AppError(
          409,
          "No eligible earnings to pay out for this seller",
        );
      }

      const amount = round2(
        eligibleOrders.reduce((sum, order) => sum + order.sellerEarning, 0),
      );

      if (amount <= 0) {
        throw new AppError(400, "Payout amount must be greater than zero");
      }

      const created = await tx.sellerPayout.create({
        data: {
          sellerId: seller.id,
          amount,
          method: payload.method,
          reference: payload.reference,
          note: payload.note,
          paidByUserId: adminUserId,
        },
        include: { seller: { select: payoutSellerSelect } },
      });

      await tx.sellerOrder.updateMany({
        where: { id: { in: eligibleOrders.map((order) => order.id) } },
        data: {
          settlementStatus: SettlementStatus.PAID,
          payoutId: created.id,
        },
      });

      return {
        id: created.id,
        amount: created.amount,
        method: created.method,
        reference: created.reference,
        note: created.note,
        paidAt: created.paidAt,
        seller: created.seller,
        orderCount: eligibleOrders.length,
      };
    },
    { timeout: 30_000 },
  );

  return payout;
};

export const PayoutService = {
  getSellerEarnings,
  getAdminPayoutOverview,
  createSellerPayout,
};
