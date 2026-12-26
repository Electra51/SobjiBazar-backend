import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { AddressController } from "./address.controller.js";

const router = Router();

router.get(
  "/",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  AddressController.listAddresses,
);
router.post(
  "/",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  AddressController.createAddress,
);
router.patch(
  "/:id/default",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  AddressController.setDefaultAddress,
);
router.get(
  "/:id",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  AddressController.getAddressById,
);
router.patch(
  "/:id",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  AddressController.updateAddress,
);
router.delete(
  "/:id",
  checkAuth(Role.CUSTOMER, Role.SELLER),
  AddressController.deleteAddress,
);

export const AddressRoutes = router;
