import { Request, Response } from "express";
import status from "http-status";
import { AppError } from "../../shared/AppError.js";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import {
  applySellerAsGuestSchema,
  applySellerSchema,
  listSellerApplicationsSchema,
  rejectSellerApplicationSchema,
  updateSellerProfileSchema,
} from "./seller.interface.js";
import { SellerService } from "./seller.service.js";

const applyForSeller = catchAsync(async (req: Request, res: Response) => {
  const payload = applySellerSchema.parse(req.body);
  const result = await SellerService.applyForSeller(req.user.userId, payload);

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Seller application submitted successfully",
    data: result,
  });
});

const applyForSellerAsGuest = catchAsync(
  async (req: Request, res: Response) => {
    const payload = applySellerAsGuestSchema.parse(req.body);
    const result = await SellerService.applyForSellerAsGuest(payload);

    sendResponse(res, {
      httpStatusCode: status.CREATED,
      success: true,
      message:
        "Seller application submitted. Check your email to verify your account.",
      data: result,
    });
  },
);

const uploadApplicationLogo = catchAsync(
  async (req: Request, res: Response) => {
    if (!req.file) {
      throw new AppError(400, "Store logo image is required");
    }

    sendResponse(res, {
      httpStatusCode: status.CREATED,
      success: true,
      message: "Logo uploaded successfully",
      data: {
        url: req.file.path,
        publicId: req.file.filename,
      },
    });
  },
);

const getMySellerApplication = catchAsync(
  async (req: Request, res: Response) => {
    const result = await SellerService.getMySellerApplication(req.user.userId);

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: result
        ? "Seller application fetched successfully"
        : "No seller application found",
      data: result,
    });
  },
);

const getMySellerProfile = catchAsync(async (req: Request, res: Response) => {
  const result = await SellerService.getMySellerProfile(req.user.userId);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Seller profile fetched successfully",
    data: result,
  });
});

const updateMySellerProfile = catchAsync(
  async (req: Request, res: Response) => {
    const payload = updateSellerProfileSchema.parse(req.body);
    const result = await SellerService.updateMySellerProfile(
      req.user.userId,
      payload,
    );

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Seller profile updated successfully",
      data: result,
    });
  },
);

const getAllSellerApplications = catchAsync(
  async (req: Request, res: Response) => {
    const query = listSellerApplicationsSchema.parse(req.query);
    const result = await SellerService.getAllSellerApplications(query);

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Seller applications fetched successfully",
      data: result,
    });
  },
);

const approveSellerApplication = catchAsync(
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await SellerService.approveSellerApplication(
      id as string,
      req.user.userId,
    );

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Seller application approved successfully",
      data: result,
    });
  },
);

const rejectSellerApplication = catchAsync(
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const { adminNote } = rejectSellerApplicationSchema.parse(req.body);
    const result = await SellerService.rejectSellerApplication(
      id as string,
      req.user.userId,
      adminNote,
    );

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Seller application rejected successfully",
      data: result,
    });
  },
);

const getAllSeller = catchAsync(async (req: Request, res: Response) => {
  const result = await SellerService.getAllSeller();

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Sellers fetched successfully",
    data: result,
  });
});

const getSellerById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await SellerService.getSellerById(id as string);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Seller fetched successfully",
    data: result,
  });
});

const updateSeller = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = req.body;
  const result = await SellerService.updateSeller(id as string, payload);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Seller updated successfully",
    data: result,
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
  applyForSeller,
  applyForSellerAsGuest,
  uploadApplicationLogo,
  getMySellerApplication,
  getMySellerProfile,
  updateMySellerProfile,
  getAllSellerApplications,
  approveSellerApplication,
  rejectSellerApplication,
  getAllSeller,
  getSellerById,
  updateSeller,
  deleteSeller,
};
