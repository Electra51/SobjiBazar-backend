import { fromNodeHeaders } from "better-auth/node";
import { Request, Response } from "express";
import status from "http-status";
import { envVars } from "../../config/env.js";
import { auth } from "../../lib/auth.js";
import { AppError } from "../../shared/AppError.js";
import { catchAsync } from "../../shared/catchAsync.js";
import { sendResponse } from "../../shared/sendResponse.js";
import { tokenUtils } from "../../utils/token.js";
import { AuthService } from "./auth.service.js";

const registerUser = catchAsync(async (req: Request, res: Response) => {
  const payload = req.body;
  const result = await AuthService.registerUser(payload);

  const { accessToken, refreshToken, token, ...rest } = result as Record<
    string,
    unknown
  > & {
    accessToken?: string;
    refreshToken?: string;
    token?: string;
  };

  // Registration does not authenticate the user. Clear any existing auth
  // cookies and only set new ones if the backend actually issued tokens.
  tokenUtils.clearAuthCookies(res);

  if (accessToken && refreshToken && token) {
    tokenUtils.setAccessTokenCookie(res, accessToken);
    tokenUtils.setRefreshTokenCookie(res, refreshToken);
    tokenUtils.setBetterAuthSessionCookie(res, token);
  }

  sendResponse(res, {
    httpStatusCode: status.CREATED,
    success: true,
    message: "User registered successfully",
    data: {
      ...(token ? { token } : {}),
      ...(accessToken ? { accessToken } : {}),
      ...(refreshToken ? { refreshToken } : {}),
      ...rest,
    },
  });
});

const loginUser = catchAsync(async (req: Request, res: Response) => {
  const payload = req.body;
  const result = await AuthService.loginUser(payload);
  const { accessToken, refreshToken, token, ...rest } = result;

  //3 token set on cookie
  tokenUtils.setAccessTokenCookie(res, accessToken);
  tokenUtils.setRefreshTokenCookie(res, refreshToken);
  tokenUtils.setBetterAuthSessionCookie(res, token);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "User logged in successfully",
    data: {
      token,
      accessToken,
      refreshToken,
      ...rest,
    },
  });
});

const getMe = catchAsync(async (req: Request, res: Response) => {
  const user = req.user;
  const result = await AuthService.getMe(user);
  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "User profile fetched successfully",
    data: result,
  });
});

const getNewToken = catchAsync(async (req: Request, res: Response) => {
  const refreshToken = req.cookies.refreshToken;
  const betterAuthSessionToken = getSessionCookieToken(req);

  if (!refreshToken) {
    throw new Error("Refresh token is missing");
  }
  if (!betterAuthSessionToken) {
    throw new Error("Session token is missing");
  }

  const result = await AuthService.getNewToken(
    refreshToken,
    betterAuthSessionToken,
  );

  const { accessToken, refreshToken: newRefreshToken, sessionToken } = result;

  tokenUtils.setAccessTokenCookie(res, accessToken);
  tokenUtils.setRefreshTokenCookie(res, newRefreshToken);
  tokenUtils.setBetterAuthSessionCookie(res, sessionToken);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Token refreshed successfully",
    data: { accessToken, refreshToken: newRefreshToken },
  });
});

const changePassword = catchAsync(async (req: Request, res: Response) => {
  const payload = req.body;
  const betterAuthSession = getSessionCookieToken(req);

  const result = await AuthService.changePassword(
    payload,
    betterAuthSession ?? "",
  );
  const { accessToken, refreshToken, token } = result;

  //3 token set on cookie
  tokenUtils.setAccessTokenCookie(res, accessToken);
  tokenUtils.setRefreshTokenCookie(res, refreshToken);
  tokenUtils.setBetterAuthSessionCookie(res, token as string);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Password changed successfully",
    data: result,
  });
});

const logoutUser = catchAsync(async (req: Request, res: Response) => {
  const betterAuthSessionToken = getSessionCookieToken(req);
  const result = await AuthService.logoutUser(betterAuthSessionToken ?? "");
  tokenUtils.clearAuthCookies(res);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "User logged out successfully",
    data: result,
  });
});

const verifyEmail = catchAsync(async (req: Request, res: Response) => {
  const { email, otp } = req.body;
  await AuthService.verifyEmail(email, otp);

  // Verification does not sign the user in; they must use the login page.
  tokenUtils.clearAuthCookies(res);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Email Verified Successfully",
  });
});

const resendVerificationOTP = catchAsync(
  async (req: Request, res: Response) => {
    const email = String(req.body?.email ?? "").trim();

    if (!email) {
      throw new AppError(400, "Email is required");
    }

    const result = await AuthService.resendVerificationOTP(email);

    sendResponse(res, {
      httpStatusCode: status.OK,
      success: true,
      message: "Verification OTP sent to your email",
      data: result,
    });
  },
);

const forgetPassword = catchAsync(async (req: Request, res: Response) => {
  const { email } = req.body;
  await AuthService.forgetPassword(email);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Password reset OTP sent to email successfully",
  });
});

const resetPassword = catchAsync(async (req: Request, res: Response) => {
  const { email, otp, newPassword } = req.body;
  await AuthService.resetPassword(email, otp, newPassword);

  sendResponse(res, {
    httpStatusCode: status.OK,
    success: true,
    message: "Password reset successfully",
  });
});

// /api/v1/auth/login/google?redirect=/profile
const frontendUrl = envVars.FRONTEND_URL.trim().replace(/\/+$/, "");

const getSessionCookieToken = (req: Request) =>
  (req.cookies["better-auth.session_token"] as string | undefined) ??
  (req.cookies["__Secure-better-auth.session_token"] as string | undefined);

const googleLogin = catchAsync((req: Request, res: Response) => {
  const rawRedirect =
    typeof req.query.redirect === "string" ? req.query.redirect : "/account";
  const redirectPath =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//")
      ? rawRedirect
      : "/account";

  const encodedRedirectPath = encodeURIComponent(redirectPath);

  // Redirect back through the frontend proxy so Better Auth's session cookie
  // is stored first-party on the frontend origin.
  const callbackURL = `${frontendUrl}/api/v1/auth/google/success?redirect=${encodedRedirectPath}`;

  res.render("googleRedirect", { callbackURL });
});

const googleLoginSuccess = catchAsync(async (req: Request, res: Response) => {
  const redirectPath = (req.query.redirect as string) || "/account";

  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session || !session.user) {
    return res.redirect(`${frontendUrl}/login?error=no_session_found`);
  }

  const result = await AuthService.googleLoginSuccess(session);

  const { accessToken, refreshToken } = result;

  tokenUtils.setAccessTokenCookie(res, accessToken);
  tokenUtils.setRefreshTokenCookie(res, refreshToken);

  // Mirror the raw session token into the app's own cookie so the existing
  // checkAuth middleware works for Google logins too.
  if (session.session?.token) {
    tokenUtils.setBetterAuthSessionCookie(res, session.session.token);
  }

  // ?redirect=//profile -> /profile
  const isValidRedirectPath =
    redirectPath.startsWith("/") && !redirectPath.startsWith("//");
  const finalRedirectPath = isValidRedirectPath ? redirectPath : "/account";

  res.redirect(`${frontendUrl}${finalRedirectPath}`);
});

const handleOAuthError = catchAsync((req: Request, res: Response) => {
  const error = (req.query.error as string) || "oauth_failed";
  res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(error)}`);
});

export const AuthController = {
  resendVerificationOTP,
  registerUser,
  loginUser,
  getMe,
  getNewToken,
  changePassword,
  logoutUser,
  verifyEmail,
  forgetPassword,
  resetPassword,
  googleLogin,
  googleLoginSuccess,
  handleOAuthError,
};
