import { Request, Response } from "express";
import status from "http-status";
import { AppError } from "../../shared/AppError.js";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import {
  createBannerSchema,
  listAdminBannersSchema,
  updateBannerSchema,
} from "./banner.interface.js";
import { BannerService } from "./banner.service.js";

const listPublicBanners = catchAsync(async (_req: Request, res: Response) => {
  const result = await BannerService.listPublicBanners();

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Banners fetched successfully",
    data: result,
  });
});

const listAdminBanners = catchAsync(async (req: Request, res: Response) => {
  const query = listAdminBannersSchema.parse(req.query);
  const result = await BannerService.listAdminBanners(query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Banners fetched successfully",
    data: result,
  });
});

const uploadBannerImage = catchAsync(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError(400, "Banner image is required");
  }

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Banner image uploaded successfully",
    data: {
      url: req.file.path,
      publicId: req.file.filename,
    },
  });
});

const createBanner = catchAsync(async (req: Request, res: Response) => {
  const payload = createBannerSchema.parse(req.body);
  const result = await BannerService.createBanner(payload);

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Banner created successfully",
    data: result,
  });
});

const updateBanner = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = updateBannerSchema.parse(req.body);
  const result = await BannerService.updateBanner(id as string, payload);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Banner updated successfully",
    data: result,
  });
});

const deleteBanner = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await BannerService.deleteBanner(id as string);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Banner deleted successfully",
    data: result,
  });
});

export const BannerController = {
  listPublicBanners,
  listAdminBanners,
  uploadBannerImage,
  createBanner,
  updateBanner,
  deleteBanner,
};
