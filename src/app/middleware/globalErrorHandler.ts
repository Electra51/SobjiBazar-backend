import { NextFunction, Request, Response } from "express";
import status from "http-status";
import z from "zod";
import { envVars } from "../config/env.js";
import { TErrorResponse, TErrorSources } from "../interfaces/error.interface.js";
import { AppError } from "../shared/AppError.js";

const isPrismaError = (err: unknown): err is { code: string } =>
  typeof err === "object" &&
  err !== null &&
  "code" in err &&
  typeof (err as { code: unknown }).code === "string";

const isHttpStatusError = (
  err: unknown,
): err is { statusCode: number; message?: string } =>
  typeof err === "object" &&
  err !== null &&
  "statusCode" in err &&
  typeof (err as { statusCode: unknown }).statusCode === "number";

export const globalErrorHandler = (
  err: unknown,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction,
) => {
  const errorSource: TErrorSources[] = [];
  let statusCode: number = status.INTERNAL_SERVER_ERROR;
  let message = "Internal Server Error";

  if (err instanceof z.ZodError) {
    statusCode = status.BAD_REQUEST;
    message = "Validation Error";

    err.issues.forEach((issue) => {
      errorSource.push({
        path: issue.path.join("."),
        message: issue.message,
      });
    });
  } else if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
  } else if (isHttpStatusError(err)) {
    statusCode = err.statusCode;
    message = err.message || "Request failed";
  } else if (isPrismaError(err)) {
    if (err.code === "P2002") {
      statusCode = status.CONFLICT;
      message = "Duplicate value violates a unique constraint";
    } else if (err.code === "P2025") {
      statusCode = status.NOT_FOUND;
      message = "Requested resource not found";
    } else if (err.code === "P2003") {
      statusCode = status.BAD_REQUEST;
      message = "Related resource does not exist";
    }
  } else if (envVars.NODE_ENV === "development" && err instanceof Error) {
    message = err.message;
  }

  // 4xx responses are expected client errors (missing session, validation,
  // not found, etc.) and should not clutter the server logs. Only unexpected
  // server errors are logged.
  if (envVars.NODE_ENV === "development" && statusCode >= 500) {
    console.error("Error from global error handler: ", err);
  }

  const errorResponse: TErrorResponse = {
    success: false,
    message,
    error: envVars.NODE_ENV === "development" ? err : undefined,
    errorSource,
  };

  res.status(statusCode).json(errorResponse);
};
