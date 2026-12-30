import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { createPayoutSchema } from "./payout.interface.js";
import { PayoutService } from "./payout.service.js";

const getSellerEarnings = catchAsync(async (req: Request, res: Response) => {
  const result = await PayoutService.getSellerEarnings(req.user.userId);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Earnings fetched successfully",
    data: result,
  });
});

const getAdminPayoutOverview = catchAsync(
  async (_req: Request, res: Response) => {
    const result = await PayoutService.getAdminPayoutOverview();

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Payout overview fetched successfully",
      data: result,
    });
  },
);

const createSellerPayout = catchAsync(async (req: Request, res: Response) => {
  const payload = createPayoutSchema.parse(req.body);
  const result = await PayoutService.createSellerPayout(
    req.user.userId,
    payload,
  );

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Seller payout recorded successfully",
    data: result,
  });
});

export const PayoutController = {
  getSellerEarnings,
  getAdminPayoutOverview,
  createSellerPayout,
};
