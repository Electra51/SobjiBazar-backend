import { CookieOptions, Response } from "express";
import { JwtPayload, SignOptions } from "jsonwebtoken";
import { envVars } from "../config/env.js";
import { cookieUtils } from "./cookie.js";
import { jwtUtils } from "./jwt.js";

const isProduction = envVars.NODE_ENV === "production";

// Express res.cookie expects maxAge in milliseconds. Env values look like
// "1d", "7d", "15m" or "3600s".
const parseDurationMs = (value: string | undefined, fallbackMs: number) => {
  const match = value?.trim().match(/^(\d+(?:\.\d+)?)\s*([smhd])$/i);

  if (!match) return fallbackMs;

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const unitMs =
    unit === "s"
      ? 1000
      : unit === "m"
        ? 60 * 1000
        : unit === "h"
          ? 60 * 60 * 1000
          : 24 * 60 * 60 * 1000;

  return amount * unitMs;
};

const accessCookieMaxAge = parseDurationMs(
  envVars.ACCESS_TOKEN_EXPIRES_IN,
  24 * 60 * 60 * 1000,
);
const refreshCookieMaxAge = parseDurationMs(
  envVars.REFRESH_TOKEN_EXPIRES_IN,
  7 * 24 * 60 * 60 * 1000,
);
const sessionCookieMaxAge = Math.max(refreshCookieMaxAge, 7 * 24 * 60 * 60 * 1000);

// In production the frontend and API are on different sites, so cookies must
// be SameSite=None + Secure. In local development both run on http://localhost
// (different ports = same site), so Lax + non-secure cookies work reliably.
const authCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? "none" : "lax",
  path: "/",
};

//creating access token
const getAccessToken = (payload: JwtPayload) => {
  const accessToken = jwtUtils.createToken(
    payload,
    envVars.ACCESS_TOKEN_SECRET,
    {
      expiresIn: envVars.ACCESS_TOKEN_EXPIRES_IN,
    } as SignOptions,
  );
  return accessToken;
};

const getRefreshToken = (payload: JwtPayload) => {
  const refreshToken = jwtUtils.createToken(
    payload,
    envVars.REFRESH_TOKEN_SECRET,
    { expiresIn: envVars.REFRESH_TOKEN_EXPIRES_IN } as SignOptions,
  );
  return refreshToken;
};

const setAccessTokenCookie = (res: Response, token: string) => {
  cookieUtils.setCookie(res, "accessToken", token, {
    ...authCookieOptions,
    maxAge: accessCookieMaxAge,
  });
};

const setRefreshTokenCookie = (res: Response, token: string) => {
  cookieUtils.setCookie(res, "refreshToken", token, {
    ...authCookieOptions,
    maxAge: refreshCookieMaxAge,
  });
};

const setBetterAuthSessionCookie = (res: Response, token: string) => {
  cookieUtils.setCookie(res, "better-auth.session_token", token, {
    ...authCookieOptions,
    maxAge: sessionCookieMaxAge,
  });
};

const clearAuthCookies = (res: Response) => {
  cookieUtils.clearCookie(res, "accessToken", authCookieOptions);
  cookieUtils.clearCookie(res, "refreshToken", authCookieOptions);
  cookieUtils.clearCookie(res, "better-auth.session_token", authCookieOptions);
  cookieUtils.clearCookie(res, "better-auth.session_data", authCookieOptions);
  cookieUtils.clearCookie(res, "better-auth.state", authCookieOptions);
  // Better Auth prefixes cookies with `__Secure-` when useSecureCookies is on.
  cookieUtils.clearCookie(
    res,
    "__Secure-better-auth.session_token",
    authCookieOptions,
  );
  cookieUtils.clearCookie(
    res,
    "__Secure-better-auth.session_data",
    authCookieOptions,
  );
  cookieUtils.clearCookie(res, "__Secure-better-auth.state", authCookieOptions);
};

export const tokenUtils = {
  getAccessToken,
  getRefreshToken,
  setAccessTokenCookie,
  setRefreshTokenCookie,
  setBetterAuthSessionCookie,
  clearAuthCookies,
};
