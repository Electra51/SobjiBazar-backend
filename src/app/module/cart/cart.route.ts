import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { CartController } from "./cart.controller";

const router = Router();

// Public: stateless guest cart pricing preview
router.post("/preview", CartController.previewCart);

// Customer/seller: merge guest cart after login
router.post(
  "/merge",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  CartController.mergeGuestCart,
);

router.get(
  "/",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  CartController.getCart,
);
router.post(
  "/items",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  CartController.addCartItem,
);
router.patch(
  "/items/:itemId",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  CartController.updateCartItem,
);
router.delete(
  "/items/:itemId",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  CartController.removeCartItem,
);
router.delete(
  "/",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  CartController.clearCart,
);

export const CartRoutes = router;
