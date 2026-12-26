import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { multerUpload } from "../../config/multer.config.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { SellerController } from "./seller.controller.js";

const router = Router();

// Guest visitor -> seller application (creates a customer account)
router.post("/apply-guest", SellerController.applyForSellerAsGuest);

// Customer -> seller application
router.post(
  "/apply",
  checkAuth(Role.CUSTOMER),
  SellerController.applyForSeller,
);
router.get(
  "/application",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  SellerController.getMySellerApplication,
);
router.post(
  "/application/upload-logo",
  checkAuth(Role.CUSTOMER),
  multerUpload.single("image"),
  SellerController.uploadApplicationLogo,
);

// Seller dashboard
router.get("/me", checkAuth(Role.SELLER), SellerController.getMySellerProfile);
router.patch(
  "/me",
  checkAuth(Role.SELLER),
  SellerController.updateMySellerProfile,
);

// Admin: application review
router.get(
  "/applications",
  checkAuth(Role.ADMIN),
  SellerController.getAllSellerApplications,
);
router.patch(
  "/applications/:id/approve",
  checkAuth(Role.ADMIN),
  SellerController.approveSellerApplication,
);
router.patch(
  "/applications/:id/reject",
  checkAuth(Role.ADMIN),
  SellerController.rejectSellerApplication,
);

// Admin: seller management
router.get("/", checkAuth(Role.ADMIN), SellerController.getAllSeller);
router.get("/:id", checkAuth(Role.ADMIN), SellerController.getSellerById);
router.patch("/:id", checkAuth(Role.ADMIN), SellerController.updateSeller);
router.delete("/:id", checkAuth(Role.ADMIN), SellerController.deleteSeller);

export const SellerRoutes = router;
