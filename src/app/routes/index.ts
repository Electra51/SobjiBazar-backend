import { Router } from "express";
import { AuthRoutes } from "../module/auth/auth.route";
import { SellerRoutes } from "../module/seller/seller.route";

const router = Router();

router.use("/auth", AuthRoutes);
router.use("/seller", SellerRoutes);

export const IndexRoutes = router;
