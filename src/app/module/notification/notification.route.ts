import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { NotificationController } from "./notification.controller";

const router = Router();

router.get(
  "/",
  checkAuth(Role.CUSTOMER, Role.SELLER, Role.ADMIN),
  NotificationController.listNotifications,
);
router.get(
  "/unread-count",
  checkAuth(Role.CUSTOMER, Role.SELLER, Role.ADMIN),
  NotificationController.getUnreadCount,
);
router.patch(
  "/read-all",
  checkAuth(Role.CUSTOMER, Role.SELLER, Role.ADMIN),
  NotificationController.markAllAsRead,
);
router.patch(
  "/:id/read",
  checkAuth(Role.CUSTOMER, Role.SELLER, Role.ADMIN),
  NotificationController.markAsRead,
);

export const NotificationRoutes = router;
