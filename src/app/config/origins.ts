import { envVars } from "./env.js";

const normalizeOrigin = (value?: string | null) =>
  value?.trim().replace(/\/+$/, "");

const extraOrigins = (process.env.CORS_ORIGINS ?? "")
  .split(",")
  .map((value) => normalizeOrigin(value))
  .filter((value): value is string => Boolean(value));

export const allowedOrigins = Array.from(
  new Set(
    [
      normalizeOrigin(envVars.FRONTEND_URL),
      normalizeOrigin(envVars.BETTER_AUTH_URL),
      "http://localhost:3000",
      "http://localhost:5000",
      "https://sobji-bazar-chi.vercel.app",
      ...extraOrigins,
    ].filter((value): value is string => Boolean(value)),
  ),
);

const projectVercelOriginPattern =
  /^https:\/\/sobji-bazar(?:-[a-z0-9-]+)?\.vercel\.app$/i;

export const isAllowedOrigin = (origin?: string | null) => {
  if (!origin) return true;

  const normalized = normalizeOrigin(origin);

  if (!normalized) return true;

  return (
    allowedOrigins.includes(normalized) ||
    projectVercelOriginPattern.test(normalized)
  );
};

export const trustedOrigins = Array.from(
  new Set([...allowedOrigins, "https://sobji-bazar-*.vercel.app"]),
);
