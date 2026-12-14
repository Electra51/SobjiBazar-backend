import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { listNotificationsSchema } from "./notification.interface";
import { NotificationService } from "./notification.service";

const listNotifications = catchAsync(
  async (req: Request, res: Response) => {
    const query = listNotificationsSchema.parse(req.query);
    const result = await NotificationService.listNotifications(
      req.user.userId,
      query,
    );

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Notifications fetched successfully",
      data: result,
    });
  },
);

const getUnreadCount = catchAsync(async (req: Request, res: Response) => {
  const result = await NotificationService.getUnreadCount(req.user.userId);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Unread notification count fetched successfully",
    data: result,
  });
});

const markAsRead = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await NotificationService.markAsRead(
    req.user.userId,
    id as string,
  );

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Notification marked as read",
    data: result,
  });
});

const markAllAsRead = catchAsync(async (req: Request, res: Response) => {
  const result = await NotificationService.markAllAsRead(req.user.userId);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "All notifications marked as read",
    data: result,
  });
});

export const NotificationController = {
  listNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
};
