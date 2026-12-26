import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import {
  createWeeklyDiscountSchema,
  listAdminWeeklyDiscountsSchema,
  listMyWeeklyDiscountsSchema,
  listPublicWeeklyDiscountsSchema,
  updateWeeklyDiscountSchema,
} from "./weekly-discount.interface.js";
import { WeeklyDiscountService } from "./weekly-discount.service.js";

const listPublicOffers = catchAsync(async (req: Request, res: Response) => {
  const query = listPublicWeeklyDiscountsSchema.parse(req.query);
  const result = await WeeklyDiscountService.listPublicOffers(query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Weekly discounts fetched successfully",
    data: result,
  });
});

const getCurrentOfferInfo = catchAsync(async (_req: Request, res: Response) => {
  const result = await WeeklyDiscountService.getCurrentOfferInfo();

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Current weekly discount info fetched successfully",
    data: result,
  });
});

const createSellerOffer = catchAsync(async (req: Request, res: Response) => {
  const payload = createWeeklyDiscountSchema.parse(req.body);
  const result = await WeeklyDiscountService.createSellerOffer(
    req.user.userId,
    payload,
  );

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Weekly discount request submitted for admin approval",
    data: result,
  });
});

const listSellerOffers = catchAsync(async (req: Request, res: Response) => {
  const query = listMyWeeklyDiscountsSchema.parse(req.query);
  const result = await WeeklyDiscountService.listSellerOffers(
    req.user.userId,
    query,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Weekly discount requests fetched successfully",
    data: result,
  });
});

const cancelSellerOffer = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await WeeklyDiscountService.cancelSellerOffer(
    req.user.userId,
    id as string,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Weekly discount request cancelled",
    data: result,
  });
});

const createAdminOffer = catchAsync(async (req: Request, res: Response) => {
  const payload = createWeeklyDiscountSchema.parse(req.body);
  const result = await WeeklyDiscountService.createAdminOffer(
    req.user.userId,
    payload,
  );

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Weekly discount created successfully",
    data: result,
  });
});

const listAdminOffers = catchAsync(async (req: Request, res: Response) => {
  const query = listAdminWeeklyDiscountsSchema.parse(req.query);
  const result = await WeeklyDiscountService.listAdminOffers(query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Weekly discounts fetched successfully",
    data: result,
  });
});

const updateAdminOffer = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = updateWeeklyDiscountSchema.parse(req.body);
  const result = await WeeklyDiscountService.updateAdminOffer(
    id as string,
    req.user.userId,
    payload,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Weekly discount updated successfully",
    data: result,
  });
});

const deleteAdminOffer = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await WeeklyDiscountService.deleteAdminOffer(id as string);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Weekly discount deleted successfully",
    data: result,
  });
});

export const WeeklyDiscountController = {
  listPublicOffers,
  getCurrentOfferInfo,
  createSellerOffer,
  listSellerOffers,
  cancelSellerOffer,
  createAdminOffer,
  listAdminOffers,
  updateAdminOffer,
  deleteAdminOffer,
};
