import { NextFunction, Request, Response } from "express";
import status from "http-status";
import { Role, UserStatus } from "../../generated/prisma/enums.js";
import { envVars } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../shared/AppError.js";
import { cookieUtils } from "../utils/cookie.js";
import { jwtUtils } from "../utils/jwt.js";

export const checkAuth =
  (...authRoles: Role[]) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // 1) Better Auth session token verification
      const sessionToken =
        cookieUtils.getCookie(req, "better-auth.session_token") ??
        cookieUtils.getCookie(req, "__Secure-better-auth.session_token");

      if (sessionToken) {
        const sessionExists = await prisma.session.findFirst({
          where: {
            token: sessionToken,
            expiresAt: {
              gt: new Date(),
            },
          },
          include: {
            user: true,
          },
        });

        if (sessionExists && sessionExists.user) {
          const user = sessionExists.user;
          const now = new Date();
          const expiresAt = new Date(sessionExists.expiresAt);
          const createdAt = new Date(sessionExists.createdAt);

          const sessionLifeTime = expiresAt.getTime() - createdAt.getTime();
          const timeRemaining = expiresAt.getTime() - now.getTime();
          const percentRemaining = (timeRemaining / sessionLifeTime) * 100;

          if (percentRemaining < 20) {
            res.setHeader("X-Session-Refresh", "true");
            res.setHeader("X-Session-Expires-At", expiresAt.toISOString());
            res.setHeader("X-Time-Remaining", timeRemaining.toString());
          }

          if (user.status === UserStatus.SUSPENDED || user.isDeleted) {
            throw new AppError(
              status.FORBIDDEN,
              "Unauthorized access! User is not active",
            );
          }

          if (!user.emailVerified) {
            throw new AppError(
              status.FORBIDDEN,
              "Please verify your email address before continuing",
            );
          }

          if (authRoles.length > 0 && !authRoles.includes(user.role)) {
            throw new AppError(
              status.FORBIDDEN,
              "Forbidden access! You do not have permission to access this resource",
            );
          }

          req.user = {
            userId: user.id,
            role: user.role,
            email: user.email,
          };

          return next();
        }
      }

      // 2) Fallback: JWT access token
      const accessToken = cookieUtils.getCookie(req, "accessToken");
      if (!accessToken) {
        throw new AppError(
          status.UNAUTHORIZED,
          "Unauthorized access! No valid session or access token provided.",
        );
      }

      const verifiedToken = jwtUtils.verifyToken(
        accessToken,
        envVars.ACCESS_TOKEN_SECRET,
      );

      if (!verifiedToken.success || !verifiedToken.data) {
        throw new AppError(
          status.UNAUTHORIZED,
          "Unauthorized access! Invalid access token.",
        );
      }

      const payload = verifiedToken.data;

      if (payload.isDeleted || payload.status === UserStatus.SUSPENDED) {
        throw new AppError(
          status.FORBIDDEN,
          "Unauthorized access! User is not active",
        );
      }

      if (payload.emailVerified === false) {
        throw new AppError(
          status.FORBIDDEN,
          "Please verify your email address before continuing",
        );
      }

      if (authRoles.length > 0 && !authRoles.includes(payload.role as Role)) {
        throw new AppError(
          status.FORBIDDEN,
          "Forbidden access! You do not have permission to access this resource",
        );
      }

      req.user = {
        userId: payload.userId as string,
        role: payload.role as Role,
        email: payload.email as string,
      };

      return next();
    } catch (error) {
      next(error);
    }
  };
