import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { multerUpload } from "../../config/multer.config";
import { checkAuth } from "../../middleware/checkAuth";
import { BannerController } from "./banner.controller";

const router = Router();

// Admin
router.get("/admin", checkAuth(Role.ADMIN), BannerController.listAdminBanners);
router.post(
  "/upload-image",
  checkAuth(Role.ADMIN),
  multerUpload.single("image"),
  BannerController.uploadBannerImage,
);
router.post("/", checkAuth(Role.ADMIN), BannerController.createBanner);
router.patch("/:id", checkAuth(Role.ADMIN), BannerController.updateBanner);
router.delete("/:id", checkAuth(Role.ADMIN), BannerController.deleteBanner);

// Public
router.get("/", BannerController.listPublicBanners);

export const BannerRoutes = router;
