import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import {
  addCartItemSchema,
  cartItemsSchema,
  updateCartItemSchema,
} from "./cart.interface.js";
import { CartService } from "./cart.service.js";

const getCart = catchAsync(async (req: Request, res: Response) => {
  const result = await CartService.getCart(req.user.userId);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Cart fetched successfully",
    data: result,
  });
});

const previewCart = catchAsync(async (req: Request, res: Response) => {
  const payload = cartItemsSchema.parse(req.body);
  const result = await CartService.previewCart(payload);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Cart preview generated successfully",
    data: result,
  });
});

const mergeGuestCart = catchAsync(async (req: Request, res: Response) => {
  const payload = cartItemsSchema.parse(req.body);
  const result = await CartService.mergeGuestCart(req.user.userId, payload);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Cart merged successfully",
    data: result,
  });
});

const addCartItem = catchAsync(async (req: Request, res: Response) => {
  const payload = addCartItemSchema.parse(req.body);
  const result = await CartService.addCartItem(req.user.userId, payload);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Item added to cart successfully",
    data: result,
  });
});

const updateCartItem = catchAsync(async (req: Request, res: Response) => {
  const { itemId } = req.params;
  const payload = updateCartItemSchema.parse(req.body);
  const result = await CartService.updateCartItem(
    req.user.userId,
    itemId as string,
    payload,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Cart item updated successfully",
    data: result,
  });
});

const removeCartItem = catchAsync(async (req: Request, res: Response) => {
  const { itemId } = req.params;
  const result = await CartService.removeCartItem(
    req.user.userId,
    itemId as string,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Cart item removed successfully",
    data: result,
  });
});

const clearCart = catchAsync(async (req: Request, res: Response) => {
  const result = await CartService.clearCart(req.user.userId);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Cart cleared successfully",
    data: result,
  });
});

export const CartController = {
  getCart,
  previewCart,
  mergeGuestCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
};
