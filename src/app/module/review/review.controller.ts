import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import {
  createReviewSchema,
  listAdminReviewsSchema,
  listReviewsSchema,
  replyReviewSchema,
  setReviewVisibilitySchema,
  updateReviewSchema,
} from "./review.interface";
import { ReviewService } from "./review.service";

const createReview = catchAsync(async (req: Request, res: Response) => {
  const payload = createReviewSchema.parse(req.body);
  const result = await ReviewService.createReview(req.user.userId, payload);

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Review submitted successfully",
    data: result,
  });
});

const getProductReviews = catchAsync(async (req: Request, res: Response) => {
  const { productId } = req.params;
  const query = listReviewsSchema.parse(req.query);
  const result = await ReviewService.getProductReviews(
    productId as string,
    query,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Reviews fetched successfully",
    data: result,
  });
});

const getMyReviews = catchAsync(async (req: Request, res: Response) => {
  const query = listReviewsSchema.parse(req.query);
  const result = await ReviewService.getMyReviews(req.user.userId, query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Reviews fetched successfully",
    data: result,
  });
});

const updateMyReview = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = updateReviewSchema.parse(req.body);
  const result = await ReviewService.updateMyReview(
    req.user.userId,
    id as string,
    payload,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Review updated successfully",
    data: result,
  });
});

const deleteMyReview = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await ReviewService.deleteMyReview(
    req.user.userId,
    id as string,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Review deleted successfully",
    data: result,
  });
});

const getSellerReviews = catchAsync(async (req: Request, res: Response) => {
  const query = listReviewsSchema.parse(req.query);
  const result = await ReviewService.getSellerReviews(
    req.user.userId,
    query,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Reviews fetched successfully",
    data: result,
  });
});

const replyToReview = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { reply } = replyReviewSchema.parse(req.body);
  const result = await ReviewService.replyToReview(
    req.user.userId,
    id as string,
    reply,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Reply submitted successfully",
    data: result,
  });
});

const getAllReviews = catchAsync(async (req: Request, res: Response) => {
  const query = listAdminReviewsSchema.parse(req.query);
  const result = await ReviewService.getAllReviews(query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Reviews fetched successfully",
    data: result,
  });
});

const setReviewVisibility = catchAsync(
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const { isVisible } = setReviewVisibilitySchema.parse(req.body);
    const result = await ReviewService.setReviewVisibility(
      id as string,
      isVisible,
    );

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Review visibility updated successfully",
      data: result,
    });
  },
);

export const ReviewController = {
  createReview,
  getProductReviews,
  getMyReviews,
  updateMyReview,
  deleteMyReview,
  getSellerReviews,
  replyToReview,
  getAllReviews,
  setReviewVisibility,
};
