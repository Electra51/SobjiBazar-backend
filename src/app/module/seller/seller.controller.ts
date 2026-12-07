import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { SellerService } from "./seller.service";

const getAllSeller = catchAsync(async (req: Request, res: Response) => {
  const result = await SellerService.getAllSeller();

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Seller fetched successfully",
    data: result,
  });
});

const getSellerById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const seller = await SellerService.getSellerById(id as string);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Seller fetched successfully",
    data: seller,
  });
});

const updateSeller = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = req.body;
  const updatedSeller = await SellerService.updateSeller(id as string, payload);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Seller updated successfully",
    data: updatedSeller,
  });
});

const deleteSeller = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await SellerService.deleteSeller(id as string);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Seller deleted successfully",
    data: result,
  });
});

export const SellerController = {
  getAllSeller,
  getSellerById,
  updateSeller,
  deleteSeller,
};
