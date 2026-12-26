import {
  DiscountType,
  OfferStatus,
} from "../../../generated/prisma/enums.js";

export const round2 = (value: number) => Math.round(value * 100) / 100;

export const activeOfferWhere = (now = new Date()) => ({
  status: OfferStatus.APPROVED,
  isActive: true,
  startAt: { lte: now },
  endAt: { gte: now },
});

export interface OfferWindow {
  status: OfferStatus;
  isActive: boolean;
  startAt: Date;
  endAt: Date;
}

export const isOfferActive = (offer: OfferWindow, now = new Date()) =>
  offer.status === OfferStatus.APPROVED &&
  offer.isActive &&
  offer.startAt <= now &&
  offer.endAt >= now;

export const pickActiveOffer = <T extends OfferWindow>(
  offers: T[] | undefined,
  now = new Date(),
) => offers?.find((offer) => isOfferActive(offer, now)) ?? null;

export interface OfferPricing {
  discountType: DiscountType;
  discountValue: number;
}

export const applyOfferToPrice = (
  price: number,
  offer: OfferPricing | null,
) => {
  if (!offer) {
    return {
      effectivePrice: round2(price),
      discountAmount: 0,
      discountPercent: 0,
    };
  }

  const rawPrice =
    offer.discountType === DiscountType.PERCENTAGE
      ? price * (1 - offer.discountValue / 100)
      : price - offer.discountValue;

  const effectivePrice = Math.max(0, round2(rawPrice));
  const discountAmount = round2(Math.max(0, price - effectivePrice));
  const discountPercent =
    price > 0 ? Math.round((discountAmount / price) * 100) : 0;

  return { effectivePrice, discountAmount, discountPercent };
};

export const serializeOffer = (offer: {
  id: string;
  discountType: DiscountType;
  discountValue: number;
  startAt: Date;
  endAt: Date;
}) => ({
  id: offer.id,
  discountType: offer.discountType,
  discountValue: offer.discountValue,
  startAt: offer.startAt,
  endAt: offer.endAt,
});
