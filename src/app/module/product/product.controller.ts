import { Request, Response } from "express";
import status from "http-status";
import { AppError } from "../../shared/AppError";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import {
  createProductSchema,
  listAdminProductsSchema,
  listMyProductsSchema,
  listProductsSchema,
  rejectProductSchema,
  updateProductSchema,
  updateProductStockSchema,
} from "./product.interface";
import { ProductService } from "./product.service";

const createProduct = catchAsync(async (req: Request, res: Response) => {
  const payload = createProductSchema.parse(req.body);
  const result = await ProductService.createProduct(req.user.userId, payload);

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message:
      "Product created successfully. It will be visible after admin approval.",
    data: result,
  });
});

const uploadProductImage = catchAsync(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError(400, "Product image is required");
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

const getMyProducts = catchAsync(async (req: Request, res: Response) => {
  const query = listMyProductsSchema.parse(req.query);
  const result = await ProductService.getMyProducts(req.user.userId, query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Products fetched successfully",
    data: result,
  });
});

const getMyProductById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await ProductService.getMyProductById(
    req.user.userId,
    id as string,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Product fetched successfully",
    data: result,
  });
});

const updateProduct = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = updateProductSchema.parse(req.body);
  const result = await ProductService.updateProduct(
    req.user.userId,
    id as string,
    payload,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Product updated successfully. It will be reviewed again.",
    data: result,
  });
});

const updateProductStock = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = updateProductStockSchema.parse(req.body);
  const result = await ProductService.updateProductStock(
    req.user.userId,
    id as string,
    payload,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Product stock updated successfully",
    data: result,
  });
});

const deleteMyProduct = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await ProductService.deleteMyProduct(
    req.user.userId,
    id as string,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Product deleted successfully",
    data: result,
  });
});

const getAdminProducts = catchAsync(async (req: Request, res: Response) => {
  const query = listAdminProductsSchema.parse(req.query);
  const result = await ProductService.getAdminProducts(query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Products fetched successfully",
    data: result,
  });
});

const approveProduct = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await ProductService.approveProduct(
    id as string,
    req.user.userId,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Product approved successfully",
    data: result,
  });
});

const rejectProduct = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { reason } = rejectProductSchema.parse(req.body);
  const result = await ProductService.rejectProduct(
    id as string,
    req.user.userId,
    reason,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Product rejected successfully",
    data: result,
  });
});

const getPublicProducts = catchAsync(async (req: Request, res: Response) => {
  const query = listProductsSchema.parse(req.query);
  const result = await ProductService.getPublicProducts(query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Products fetched successfully",
    data: result,
  });
});

const getPublicProductBySlug = catchAsync(
  async (req: Request, res: Response) => {
    const { slug } = req.params;
    const result = await ProductService.getPublicProductBySlug(
      slug as string,
    );

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Product fetched successfully",
      data: result,
    });
  },
);

export const ProductController = {
  createProduct,
  uploadProductImage,
  getMyProducts,
  getMyProductById,
  updateProduct,
  updateProductStock,
  deleteMyProduct,
  getAdminProducts,
  approveProduct,
  rejectProduct,
  getPublicProducts,
  getPublicProductBySlug,
};
