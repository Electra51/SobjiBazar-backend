import { Router } from "express";
import { AddressRoutes } from "../module/address/address.route.js";
import { AdminRoutes } from "../module/admin/admin.route.js";
import { AuthRoutes } from "../module/auth/auth.route.js";
import { BannerRoutes } from "../module/banner/banner.route.js";
import { CartRoutes } from "../module/cart/cart.route.js";
import { CategoryRoutes } from "../module/category/category.route.js";
import { DeliverySlotRoutes } from "../module/delivery-slot/delivery-slot.route.js";
import { NotificationRoutes } from "../module/notification/notification.route.js";
import { OrderRoutes } from "../module/order/order.route.js";
import { PayoutRoutes } from "../module/payout/payout.route.js";
import { ProductRoutes } from "../module/product/product.route.js";
import { ReviewRoutes } from "../module/review/review.route.js";
import { SellerRoutes } from "../module/seller/seller.route.js";
import { WeeklyDiscountRoutes } from "../module/weekly-discount/weekly-discount.route.js";

const router = Router();

router.use("/auth", AuthRoutes);
router.use("/banner", BannerRoutes);
router.use("/seller", SellerRoutes);
router.use("/category", CategoryRoutes);
router.use("/product", ProductRoutes);
router.use("/address", AddressRoutes);
router.use("/cart", CartRoutes);
router.use("/order", OrderRoutes);
router.use("/payout", PayoutRoutes);
router.use("/review", ReviewRoutes);
router.use("/notification", NotificationRoutes);
router.use("/delivery-slot", DeliverySlotRoutes);
router.use("/admin", AdminRoutes);
router.use("/weekly-discount", WeeklyDiscountRoutes);

export const IndexRoutes = router;
