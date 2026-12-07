import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { SellerController } from "./seller.controller";

const router = Router();

router.get("/", checkAuth(Role.ADMIN), SellerController.getAllSeller);
router.get("/:id", checkAuth(Role.ADMIN), SellerController.getSellerById);
router.patch("/", checkAuth(Role.ADMIN), SellerController.updateSeller);
router.delete("/:id", checkAuth(Role.ADMIN), SellerController.deleteSeller);

export const SellerRoutes = router;
