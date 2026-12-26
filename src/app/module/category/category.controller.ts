import { Request, Response } from "express";
import status from "http-status";
import { AppError } from "../../shared/AppError.js";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import {
  createCategorySchema,
  listCategoriesSchema,
  topCategoriesSchema,
  updateCategorySchema,
} from "./category.interface.js";
import { CategoryService } from "./category.service.js";

const createCategory = catchAsync(async (req: Request, res: Response) => {
  const payload = createCategorySchema.parse(req.body);
  const result = await CategoryService.createCategory(payload);

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Category created successfully",
    data: result,
  });
});

const listCategories = catchAsync(async (req: Request, res: Response) => {
  const query = listCategoriesSchema.parse(req.query);
  const result = await CategoryService.listCategories(query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Categories fetched successfully",
    data: result,
  });
});

const listAllCategoriesForAdmin = catchAsync(
  async (req: Request, res: Response) => {
    const query = listCategoriesSchema.parse(req.query);
    const result = await CategoryService.listCategories({
      ...query,
      includeInactive: true,
      forAdmin: true,
    });

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Categories fetched successfully",
      data: result,
    });
  },
);

const getTopCategories = catchAsync(async (req: Request, res: Response) => {
  const { limit } = topCategoriesSchema.parse(req.query);
  const result = await CategoryService.getTopCategories(limit);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Top categories fetched successfully",
    data: result,
  });
});

const uploadCategoryImage = catchAsync(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError(400, "Category image is required");
  }

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Image uploaded successfully",
    data: {
      url: req.file.path,
      publicId: req.file.filename,
    },
  });
});

const getCategoryBySlug = catchAsync(async (req: Request, res: Response) => {
  const { slug } = req.params;
  const result = await CategoryService.getCategoryBySlug(slug as string);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Category fetched successfully",
    data: result,
  });
});

const updateCategory = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = updateCategorySchema.parse(req.body);
  const result = await CategoryService.updateCategory(id as string, payload);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Category updated successfully",
    data: result,
  });
});

const deleteCategory = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await CategoryService.deleteCategory(id as string);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Category deleted successfully",
    data: result,
  });
});

export const CategoryController = {
  createCategory,
  listCategories,
  listAllCategoriesForAdmin,
  getTopCategories,
  uploadCategoryImage,
  getCategoryBySlug,
  updateCategory,
  deleteCategory,
};
