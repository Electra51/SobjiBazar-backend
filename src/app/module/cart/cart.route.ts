import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { CartController } from "./cart.controller.js";

const router = Router();

// Public: stateless guest cart pricing preview
router.post("/preview", CartController.previewCart);

// Customer/seller: merge guest cart after login
router.post(
  "/merge",
  checkAuth(Role.CUSTOMER),
  CartController.mergeGuestCart,
);

router.get(
  "/",
  checkAuth(Role.CUSTOMER),
  CartController.getCart,
);
router.post(
  "/items",
  checkAuth(Role.CUSTOMER),
  CartController.addCartItem,
);
router.patch(
  "/items/:itemId",
  checkAuth(Role.CUSTOMER),
  CartController.updateCartItem,
);
router.delete(
  "/items/:itemId",
  checkAuth(Role.CUSTOMER),
  CartController.removeCartItem,
);
router.delete(
  "/",
  checkAuth(Role.CUSTOMER),
  CartController.clearCart,
);

export const CartRoutes = router;
