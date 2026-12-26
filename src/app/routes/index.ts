import { Router } from "express";
import { AddressRoutes } from "../module/address/address.route";
import { AdminRoutes } from "../module/admin/admin.route";
import { AuthRoutes } from "../module/auth/auth.route";
import { BannerRoutes } from "../module/banner/banner.route";
import { CartRoutes } from "../module/cart/cart.route";
import { CategoryRoutes } from "../module/category/category.route";
import { DeliverySlotRoutes } from "../module/delivery-slot/delivery-slot.route";
import { NotificationRoutes } from "../module/notification/notification.route";
import { OrderRoutes } from "../module/order/order.route";
import { ProductRoutes } from "../module/product/product.route";
import { ReviewRoutes } from "../module/review/review.route";
import { SellerRoutes } from "../module/seller/seller.route";
import { WeeklyDiscountRoutes } from "../module/weekly-discount/weekly-discount.route";

const router = Router();

router.use("/auth", AuthRoutes);
router.use("/banner", BannerRoutes);
router.use("/seller", SellerRoutes);
router.use("/category", CategoryRoutes);
router.use("/product", ProductRoutes);
router.use("/address", AddressRoutes);
router.use("/cart", CartRoutes);
router.use("/order", OrderRoutes);
router.use("/review", ReviewRoutes);
router.use("/notification", NotificationRoutes);
router.use("/delivery-slot", DeliverySlotRoutes);
router.use("/admin", AdminRoutes);
router.use("/weekly-discount", WeeklyDiscountRoutes);

export const IndexRoutes = router;
