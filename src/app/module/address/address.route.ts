import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { AddressController } from "./address.controller.js";

const router = Router();

router.get(
  "/",
  checkAuth(Role.CUSTOMER),
  AddressController.listAddresses,
);
router.post(
  "/",
  checkAuth(Role.CUSTOMER),
  AddressController.createAddress,
);
router.patch(
  "/:id/default",
  checkAuth(Role.CUSTOMER),
  AddressController.setDefaultAddress,
);
router.get(
  "/:id",
  checkAuth(Role.CUSTOMER),
  AddressController.getAddressById,
);
router.patch(
  "/:id",
  checkAuth(Role.CUSTOMER),
  AddressController.updateAddress,
);
router.delete(
  "/:id",
  checkAuth(Role.CUSTOMER),
  AddressController.deleteAddress,
);

export const AddressRoutes = router;
