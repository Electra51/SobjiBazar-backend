import { NextFunction, Request, Response } from "express";
import { Role, UserStatus } from "../../generated/prisma/enums";
import { envVars } from "../config/env";
import { prisma } from "../lib/prisma";
import { cookieUtils } from "../utils/cookie";
import { jwtUtils } from "../utils/jwt";

export const checkAuth =
  (...authRoles: Role[]) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      //session token verification
      const sessionToken = cookieUtils.getCookie(
        req,
        "better-auth_session_token",
      );
      if (!sessionToken) {
        throw new Error("Unauthorized access! No session token provided.");
      }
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

            console.log("session expiring soon !!");
          }
          if (
            user.status === UserStatus.BLOCKED ||
            user.status === UserStatus.DELETED
          ) {
            throw new Error("Unauthorized access! User is not active");
          }
          if (user.isDeleted) {
            throw new Error("Unauthorized access! User is deleted");
          }

          if (authRoles.length > 0 && !authRoles.includes(user.role)) {
            throw new Error(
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

      //access token verification
      const accessToken = cookieUtils.getCookie(req, "accessToken");
      if (!accessToken) {
        throw new Error("Unauthorized access! No access token provided.");
      }

      const verifiedToken = jwtUtils.verifyToken(
        accessToken,
        envVars.ACCESS_TOKEN_SECRET,
      );
      if (!verifiedToken.success) {
        throw new Error("Unauthorized access! Invalid access token.");
      }
      if (verifiedToken.data!.role !== "ADMIN") {
        throw new Error(
          "Forbidden access! You do not have permission to access this resource",
        );
      }

      next();
    } catch (error: any) {
      next(error);
    }
  };
