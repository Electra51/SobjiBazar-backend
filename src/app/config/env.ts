import dotenv from "dotenv";
dotenv.config();

interface EnvConfig {
  NODE_ENV: string;
  PORT: string;
  DATABASE_URL: string;
  BETTER_AUTH_URL: string;
  BETTER_AUTH_SECRET: string;
}

const loadEnvVariable = (): EnvConfig => {
  const requireEnvVariable = [
    "NODE_ENV",
    "PORT",
    "DATABASE_URL",
    "BETTER_AUTH_URL",
    "BETTER_AUTH_SECRET",
  ];

  requireEnvVariable.forEach((variable) => {
    if (!process.env[variable]) {
      throw new Error(
        `Environment variable ${variable} is required but not set in .env file`,
      );
    }
  });

  return {
    NODE_ENV: (process.env.NODE_ENV as string) || "development",
    PORT: (process.env.PORT as string) || "5000",
    DATABASE_URL: (process.env.DATABASE_URL as string) || "",
    BETTER_AUTH_URL: (process.env.BETTER_AUTH_URL as string) || "",
    BETTER_AUTH_SECRET: (process.env.BETTER_AUTH_SECRET as string) || "",
  };
};

export const envVars = loadEnvVariable();
