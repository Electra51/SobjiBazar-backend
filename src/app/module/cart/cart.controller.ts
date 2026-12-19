import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import {
  addCartItemSchema,
  updateCartItemSchema,
} from "./cart.interface";
import { CartService } from "./cart.service";

const getCart = catchAsync(async (req: Request, res: Response) => {
  const result = await CartService.getCart(req.user.userId);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Cart fetched successfully",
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
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
};
