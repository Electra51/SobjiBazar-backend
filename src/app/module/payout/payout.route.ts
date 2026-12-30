import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { PayoutController } from "./payout.controller.js";

const router = Router();

router.get(
  "/seller/summary",
  checkAuth(Role.SELLER),
  PayoutController.getSellerEarnings,
);

router.get(
  "/admin/overview",
  checkAuth(Role.ADMIN),
  PayoutController.getAdminPayoutOverview,
);
router.post(
  "/admin/pay",
  checkAuth(Role.ADMIN),
  PayoutController.createSellerPayout,
);

export const PayoutRoutes = router;
