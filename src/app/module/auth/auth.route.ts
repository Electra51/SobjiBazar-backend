import { Router } from "express";
import { Role } from "../../../generated/prisma/enums.js";
import { checkAuth } from "../../middleware/checkAuth.js";
import { AuthController } from "./auth.controller.js";

const router = Router();

router.post("/register", AuthController.registerUser);
router.post("/login", AuthController.loginUser);
router.get(
  "/me",
  checkAuth(Role.ADMIN, Role.CUSTOMER, Role.SELLER),
  AuthController.getMe,
);
router.get("/refresh-token", AuthController.getNewToken);
router.post(
  "/change-password",
  checkAuth(Role.ADMIN, Role.CUSTOMER, Role.SELLER),
  AuthController.changePassword,
);
router.post(
  "/logout",
  checkAuth(Role.ADMIN, Role.SELLER, Role.CUSTOMER),
  AuthController.logoutUser,
);

router.post("/verify-email", AuthController.verifyEmail);
router.post("/resend-otp", AuthController.resendVerificationOTP);
router.post("/forget-password", AuthController.forgetPassword);
router.post("/reset-password", AuthController.resetPassword);

router.get("/login/google", AuthController.googleLogin);
router.get("/google/success", AuthController.googleLoginSuccess);
router.get("/oauth/error", AuthController.handleOAuthError);

export const AuthRoutes = router;
