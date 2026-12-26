import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { multerUpload } from "../../config/multer.config.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { CategoryController } from "./category.controller.js";

const router = Router();

router.post("/", checkAuth(Role.ADMIN), CategoryController.createCategory);
router.post(
  "/upload-image",
  checkAuth(Role.ADMIN),
  multerUpload.single("image"),
  CategoryController.uploadCategoryImage,
);
router.get(
  "/admin/all",
  checkAuth(Role.ADMIN),
  CategoryController.listAllCategoriesForAdmin,
);
router.get("/top", CategoryController.getTopCategories);
router.get("/", CategoryController.listCategories);
router.get("/:slug", CategoryController.getCategoryBySlug);
router.patch("/:id", checkAuth(Role.ADMIN), CategoryController.updateCategory);
router.delete("/:id", checkAuth(Role.ADMIN), CategoryController.deleteCategory);

export const CategoryRoutes = router;
