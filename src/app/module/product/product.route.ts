import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { multerUpload } from "../../config/multer.config.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { ProductController } from "./product.controller.js";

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
router.get("/best-selling", ProductController.getBestSellingProducts);
router.get("/trending", ProductController.getTrendingProducts);
router.post("/:id/events", ProductController.trackProductEvent);
router.get("/", ProductController.getPublicProducts);
router.get("/:slug", ProductController.getPublicProductBySlug);

export const ProductRoutes = router;
