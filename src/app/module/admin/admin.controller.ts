import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import {
  listUsersSchema,
  updateUserStatusSchema,
} from "./admin.interface.js";
import { AdminService } from "./admin.service.js";

const getDashboard = catchAsync(async (req: Request, res: Response) => {
  const result = await AdminService.getDashboardStats();

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Dashboard stats fetched successfully",
    data: result,
  });
});

const listUsers = catchAsync(async (req: Request, res: Response) => {
  const query = listUsersSchema.parse(req.query);
  const result = await AdminService.listUsers(query);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Users fetched successfully",
    data: result,
  });
});

const updateUserStatus = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const payload = updateUserStatusSchema.parse(req.body);
  const result = await AdminService.updateUserStatus(
    id as string,
    req.user.userId,
    payload,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "User status updated successfully",
    data: result,
  });
});

export const AdminController = {
  getDashboard,
  listUsers,
  updateUserStatus,
};
