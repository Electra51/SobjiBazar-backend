import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { WeeklyDiscountController } from "./weekly-discount.controller.js";

const router = Router();

// Seller: request weekly discount for own approved product
router.get(
  "/seller",
  checkAuth(Role.SELLER),
  WeeklyDiscountController.listSellerOffers,
);
router.post(
  "/seller",
  checkAuth(Role.SELLER),
  WeeklyDiscountController.createSellerOffer,
);
router.delete(
  "/seller/:id",
  checkAuth(Role.SELLER),
  WeeklyDiscountController.cancelSellerOffer,
);

// Admin: create, review, manage weekly discounts
router.get(
  "/admin",
  checkAuth(Role.ADMIN),
  WeeklyDiscountController.listAdminOffers,
);
router.post(
  "/admin",
  checkAuth(Role.ADMIN),
  WeeklyDiscountController.createAdminOffer,
);
router.patch(
  "/admin/:id",
  checkAuth(Role.ADMIN),
  WeeklyDiscountController.updateAdminOffer,
);
router.delete(
  "/admin/:id",
  checkAuth(Role.ADMIN),
  WeeklyDiscountController.deleteAdminOffer,
);

// Public
router.get("/current", WeeklyDiscountController.getCurrentOfferInfo);
router.get("/", WeeklyDiscountController.listPublicOffers);

export const WeeklyDiscountRoutes = router;
