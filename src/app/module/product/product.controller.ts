import { Request, Response } from "express";
import status from "http-status";
import { AppError } from "../../shared/AppError.js";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import {
  createProductSchema,
  listAdminProductsSchema,
  listMyProductsSchema,
  listProductsSchema,
  setProductFeaturedSchema,
  setProductVisibilitySchema,
  topProductsQuerySchema,
  trackProductEventSchema,
  updateProductSchema,
  updateProductStockSchema,
} from "./product.interface.js";
import { ProductService } from "./product.service.js";

const createProduct = catchAsync(async (req: Request, res: Response) => {
  const payload = createProductSchema.parse(req.body);
  const result = await ProductService.createProduct(req.user.userId, payload);

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Product published successfully",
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
    message: "Product updated successfully",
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

const setProductFeatured = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { isFeatured } = setProductFeaturedSchema.parse(req.body);
  const result = await ProductService.setProductFeatured(
    id as string,
    isFeatured,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: isFeatured
      ? "Product marked as featured"
      : "Product removed from featured",
    data: result,
  });
});

const setProductVisibility = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { hidden } = setProductVisibilitySchema.parse(req.body);
  const result = await ProductService.setProductVisibility(
    id as string,
    hidden,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: hidden
      ? "Product hidden from the storefront"
      : "Product visible on the storefront",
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
    const result = await ProductService.getPublicProductBySlug(slug as string);

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Product fetched successfully",
      data: result,
    });
  },
);

const getLowestPrice = catchAsync(async (req: Request, res: Response) => {
  const result = await ProductService.getLowestPrice();

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Lowest price fetched successfully",
    data: result,
  });
});

const getBestSellingProducts = catchAsync(
  async (req: Request, res: Response) => {
    const { limit } = topProductsQuerySchema.parse(req.query);
    const result = await ProductService.getBestSellingProducts(limit);

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Best selling products fetched successfully",
      data: result,
    });
  },
);

const getTrendingProducts = catchAsync(
  async (req: Request, res: Response) => {
    const { limit } = topProductsQuerySchema.parse(req.query);
    const result = await ProductService.getTrendingProducts(limit);

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Trending products fetched successfully",
      data: result,
    });
  },
);

const trackProductEvent = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = trackProductEventSchema.parse(req.body);
  const result = await ProductService.trackProductEvent(
    id as string,
    payload.type,
  );

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Product event tracked successfully",
    data: result,
  });
});

export const ProductController = {
  createProduct,
  uploadProductImage,
  getMyProducts,
  getMyProductById,
  updateProduct,
  updateProductStock,
  deleteMyProduct,
  getAdminProducts,
  setProductFeatured,
  setProductVisibility,
  getPublicProducts,
  getPublicProductBySlug,
  getLowestPrice,
  getBestSellingProducts,
  getTrendingProducts,
  trackProductEvent,
};
