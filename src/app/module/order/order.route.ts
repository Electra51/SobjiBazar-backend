import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { OrderController } from "./order.controller.js";

const router = Router();

// Customer checkout + own orders
router.post(
  "/",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  OrderController.placeOrder,
);
router.get(
  "/",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  OrderController.getMyOrders,
);
router.patch(
  "/:id/cancel",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  OrderController.cancelMyOrder,
);

// Seller order management (declared before /:id)
router.get("/seller", checkAuth(Role.SELLER), OrderController.getSellerOrders);
router.get(
  "/seller/:id",
  checkAuth(Role.SELLER),
  OrderController.getSellerOrderById,
);
router.patch(
  "/seller/:id/status",
  checkAuth(Role.SELLER),
  OrderController.updateSellerOrderStatus,
);

// Admin delivery + order oversight (declared before /:id)
router.get("/admin", checkAuth(Role.ADMIN), OrderController.getAdminOrders);
router.patch(
  "/admin/seller-orders/:id/status",
  checkAuth(Role.ADMIN),
  OrderController.updateAdminSellerOrderStatus,
);
router.patch(
  "/admin/:id/bulk-status",
  checkAuth(Role.ADMIN),
  OrderController.updateAdminOrderStatusBulk,
);
router.get(
  "/admin/:id",
  checkAuth(Role.ADMIN),
  OrderController.getAdminOrderById,
);

// Customer order detail (catch-all param route)
router.get(
  "/:id",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  OrderController.getMyOrderById,
);

export const OrderRoutes = router;
