import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { checkAuth } from "../../middleware/checkAuth";
import { AdminController } from "./admin.controller";

const router = Router();

router.get(
  "/dashboard",
  checkAuth(Role.ADMIN),
  AdminController.getDashboard,
);
router.get("/users", checkAuth(Role.ADMIN), AdminController.listUsers);
router.patch(
  "/users/:id/status",
  checkAuth(Role.ADMIN),
  AdminController.updateUserStatus,
);

export const AdminRoutes = router;
