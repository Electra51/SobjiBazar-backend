import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { ReviewController } from "./review.controller.js";

const router = Router();

router.post(
  "/",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  ReviewController.createReview,
);
router.get(
  "/my",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  ReviewController.getMyReviews,
);
router.get(
  "/seller",
  checkAuth(Role.SELLER),
  ReviewController.getSellerReviews,
);
router.patch(
  "/seller/:id/reply",
  checkAuth(Role.SELLER),
  ReviewController.replyToReview,
);
router.get("/admin", checkAuth(Role.ADMIN), ReviewController.getAllReviews);
router.patch(
  "/admin/:id/visibility",
  checkAuth(Role.ADMIN),
  ReviewController.setReviewVisibility,
);
router.get("/product/:productId", ReviewController.getProductReviews);
router.patch(
  "/:id",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  ReviewController.updateMyReview,
);
router.delete(
  "/:id",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  ReviewController.deleteMyReview,
);

export const ReviewRoutes = router;
