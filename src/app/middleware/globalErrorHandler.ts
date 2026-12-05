import { NextFunction, Request, Response } from "express";
import status from "http-status";
import z from "zod";
import { envVars } from "../config/env";
import { TErrorResponse, TErrorSources } from "../interfaces/error.interface";

export const globalErrorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (envVars.NODE_ENV === "development") {
    console.error("Error from global error handler: ", err);
  }

  const errorSource: TErrorSources[] = [];
  let statusCode: number = status.INTERNAL_SERVER_ERROR;
  let message: string = "Internal Server Error";

  if (err instanceof z.ZodError) {
    statusCode = status.BAD_REQUEST;
    message = "Zod Validation Error";

    err.issues.forEach((issue) => {
      errorSource.push({
        path: issue.path.join(" "),
        message: issue.message,
      });
    });
  }

  const errorResponse: TErrorResponse = {
    success: false,
    message: message,
    error: envVars.NODE_ENV === "development" ? err : undefined,
    errorSource,
  };
  res.status(statusCode).json(errorResponse);
};
