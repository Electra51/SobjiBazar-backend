import { PrismaPg } from "@prisma/adapter-pg";
import "dotenv/config";
import pg from "pg";
import { PrismaClient } from "../../generated/prisma/client.js";
import { envVars } from "../config/env.js";

const connectionString = envVars.DATABASE_URL;

const isServerless = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME,
);

// Remote Postgres has a small connection limit. Keep the pool small so local
// dev processes and Vercel serverless instances do not exhaust connections.
const pool = new pg.Pool({
  connectionString,
  max: isServerless ? 1 : 3,
  idleTimeoutMillis: 5_000,
  connectionTimeoutMillis: 10_000,
  allowExitOnIdle: true,
});

const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({
  adapter,
  transactionOptions: {
    maxWait: 10_000,
    timeout: 30_000,
  },
});

export { prisma };
