import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { DeliverySlotController } from "./delivery-slot.controller";

const router = Router();

router.get("/admin", checkAuth(Role.ADMIN), DeliverySlotController.listAllSlotsForAdmin);
router.get("/", DeliverySlotController.listSlots);
router.post("/", checkAuth(Role.ADMIN), DeliverySlotController.createSlot);
router.patch("/:id", checkAuth(Role.ADMIN), DeliverySlotController.updateSlot);
router.delete(
  "/:id",
  checkAuth(Role.ADMIN),
  DeliverySlotController.deactivateSlot,
);

export const DeliverySlotRoutes = router;
