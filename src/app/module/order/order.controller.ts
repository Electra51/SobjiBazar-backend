import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import {
  adminBulkOrderStatusSchema,
  listAdminOrdersSchema,
  listOrdersSchema,
  listSellerOrdersSchema,
  placeOrderSchema,
  updateSellerOrderStatusSchema,
} from "./order.interface.js";
import { OrderService } from "./order.service.js";

const placeOrder = catchAsync(async (req: Request, res: Response) => {
  const payload = placeOrderSchema.parse(req.body);
  const result = await OrderService.placeOrder(req.user.userId, payload);

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "Order placed successfully",
    data: result,
  });
});

const getMyOrders = catchAsync(async (req: Request, res: Response) => {
  const query = listOrdersSchema.parse(req.query);
  const result = await OrderService.getMyOrders(req.user.userId, query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Orders fetched successfully",
    data: result,
  });
});

const getMyOrderById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await OrderService.getMyOrderById(
    req.user.userId,
    id as string,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Order fetched successfully",
    data: result,
  });
});

const cancelMyOrder = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await OrderService.cancelMyOrder(
    req.user.userId,
    id as string,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Order cancelled successfully",
    data: result,
  });
});

const getSellerOrders = catchAsync(async (req: Request, res: Response) => {
  const query = listSellerOrdersSchema.parse(req.query);
  const result = await OrderService.getSellerOrders(req.user.userId, query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Seller orders fetched successfully",
    data: result,
  });
});

const getSellerOrderById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await OrderService.getSellerOrderById(
    req.user.userId,
    id as string,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Seller order fetched successfully",
    data: result,
  });
});

const updateSellerOrderStatus = catchAsync(
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const payload = updateSellerOrderStatusSchema.parse(req.body);
    const result = await OrderService.updateSellerOrderStatus(
      req.user.userId,
      id as string,
      payload,
    );

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Seller order status updated successfully",
      data: result,
    });
  },
);

const updateAdminSellerOrderStatus = catchAsync(
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const payload = updateSellerOrderStatusSchema.parse(req.body);
    const result = await OrderService.updateAdminSellerOrderStatus(
      req.user.userId,
      id as string,
      payload,
    );

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Delivery status updated successfully",
      data: result,
    });
  },
);

const updateAdminOrderStatusBulk = catchAsync(
  async (req: Request, res: Response) => {
    const { id } = req.params;
    const payload = adminBulkOrderStatusSchema.parse(req.body);
    const result = await OrderService.updateAdminOrderStatusBulk(
      id as string,
      payload,
    );

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Order status updated successfully",
      data: result,
    });
  },
);

const getAdminOrders = catchAsync(async (req: Request, res: Response) => {
  const query = listAdminOrdersSchema.parse(req.query);
  const result = await OrderService.getAdminOrders(query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Orders fetched successfully",
    data: result,
  });
});

const getAdminOrderById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await OrderService.getAdminOrderById(id as string);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Order fetched successfully",
    data: result,
  });
});

export const OrderController = {
  placeOrder,
  getMyOrders,
  getMyOrderById,
  cancelMyOrder,
  getSellerOrders,
  getSellerOrderById,
  updateSellerOrderStatus,
  updateAdminSellerOrderStatus,
  updateAdminOrderStatusBulk,
  getAdminOrders,
  getAdminOrderById,
};
