import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { multerUpload } from "../../config/multer.config";
import { checkAuth } from "../../middleware/checkAuth";
import { ProductController } from "./product.controller";

const router = Router();

// Seller: image upload + own products
router.post(
  "/upload-image",
  checkAuth(Role.SELLER),
  multerUpload.single("image"),
  ProductController.uploadProductImage,
);
router.post("/", checkAuth(Role.SELLER), ProductController.createProduct);
router.get("/my", checkAuth(Role.SELLER), ProductController.getMyProducts);
router.get(
  "/my/:id",
  checkAuth(Role.SELLER),
  ProductController.getMyProductById,
);
router.patch(
  "/my/:id/stock",
  checkAuth(Role.SELLER),
  ProductController.updateProductStock,
);
router.patch(
  "/my/:id",
  checkAuth(Role.SELLER),
  ProductController.updateProduct,
);
router.delete(
  "/my/:id",
  checkAuth(Role.SELLER),
  ProductController.deleteMyProduct,
);

// Admin: product review
router.get("/admin", checkAuth(Role.ADMIN), ProductController.getAdminProducts);
router.patch(
  "/admin/:id/approve",
  checkAuth(Role.ADMIN),
  ProductController.approveProduct,
);
router.patch(
  "/admin/:id/reject",
  checkAuth(Role.ADMIN),
  ProductController.rejectProduct,
);
router.patch(
  "/admin/:id/featured",
  checkAuth(Role.ADMIN),
  ProductController.setProductFeatured,
);
router.patch(
  "/admin/:id/visibility",
  checkAuth(Role.ADMIN),
  ProductController.setProductVisibility,
);

// Public
router.get("/lowest-price", ProductController.getLowestPrice);
router.get("/", ProductController.getPublicProducts);
router.get("/:slug", ProductController.getPublicProductBySlug);

export const ProductRoutes = router;
