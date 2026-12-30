import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { bearer, emailOTP } from "better-auth/plugins";
import { Role, UserStatus } from "../../generated/prisma/enums.js";
import { envVars } from "../config/env.js";
import { trustedOrigins } from "../config/origins.js";
import { sendEmail } from "../utils/email.js";
import { prisma } from "./prisma.js";

const isProduction = envVars.NODE_ENV === "production";

const normalizeUrl = (value: string) => value.trim().replace(/\/+$/, "");

// In production the frontend proxies /api/* (including /api/auth/*) to the
// backend. Keeping Better Auth's public base URL on the frontend origin makes
// OAuth state/session cookies first-party on the frontend domain, matching
// email/password login cookies.
const authBaseURL = normalizeUrl(
  isProduction ? envVars.FRONTEND_URL : envVars.BETTER_AUTH_URL,
);

export const auth = betterAuth({
  baseURL: authBaseURL,
  secret: envVars.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, {
    provider: "postgresql", // or "mysql", "sqlite", ...etc
  }),
  emailAndPassword: { enabled: true, requireEmailVerification: true },

  socialProviders: {
    google: {
      clientId: envVars.GOOGLE_CLIENT_ID,
      clientSecret: envVars.GOOGLE_CLIENT_SECRET,
      // callbackUrl: envVars.GOOGLE_CALLBACK_URL,

      mapProfileToUser: () => {
        return {
          role: Role.CUSTOMER,
          status: UserStatus.ACTIVE,
          emailVerified: true,
          isDeleted: false,
          deletedAt: null,
        };
      },
    },
  },
  emailVerification: {
    // OTPs are sent explicitly: on normal registration, and for seller
    // applicants only after an admin approves their application.
    sendOnSignUp: false,
    sendOnSignIn: false,
    // Registration must not create a session; the user has to sign in
    // explicitly after verifying their email.
    autoSignInAfterVerification: false,
  },

  user: {
    additionalFields: {
      role: {
        type: "string",
        required: true,
        defaultValue: Role.CUSTOMER,
      },
      status: {
        type: "string",
        required: true,
        defaultValue: UserStatus.ACTIVE,
      },
      needPasswordChange: {
        type: "boolean",
        required: true,
        defaultValue: false,
      },
      isDeleted: {
        type: "boolean",
        required: true,
        defaultValue: false,
      },
      deletedAt: {
        type: "date",
        required: false,
        defaultValue: null,
      },
    },
  },

  plugins: [
    bearer(),
    emailOTP({
      overrideDefaultEmailVerification: true,
      async sendVerificationOTP({ email, otp, type }) {
        if (type === "email-verification") {
          const user = await prisma.user.findUnique({
            where: { email },
          });

          if (user && !user.emailVerified) {
            await sendEmail({
              to: email,
              subject: "Verify your email",
              templateName: "otp",
              templateData: {
                name: user.name,
                otp,
                verifyUrl: `${envVars.FRONTEND_URL}/verify-email?email=${encodeURIComponent(email)}`,
              },
            });
          }
        } else if (type == "forget-password") {
          const user = await prisma.user.findUnique({
            where: { email },
          });
          if (user) {
            await sendEmail({
              to: email,
              subject: "Password reset otp",
              templateName: "otp",
              templateData: {
                name: user.name,
                otp,
              },
            });
          }
        }
      },

      expiresIn: 2 * 60,
      otpLength: 6,
    }),
  ],
  session: {
    // Better Auth expects seconds here. Keep sessions for 7 days and slide
    // the expiry forward once per day while the user is active.
    expiresIn: 7 * 24 * 60 * 60,
    updateAge: 24 * 60 * 60,
    cookieCache: {
      enabled: true,
      maxAge: 7 * 24 * 60 * 60,
    },
  },

  trustedOrigins,

  advanced: {
    useSecureCookies: isProduction,
    cookies: {
      state: {
        attributes: {
          sameSite: isProduction ? "none" : "lax",
          secure: isProduction,
          httpOnly: true,
          path: "/",
        },
      },
      sessionToken: {
        attributes: {
          sameSite: isProduction ? "none" : "lax",
          secure: isProduction,
          httpOnly: true,
          path: "/",
        },
      },
    },
  },
});
