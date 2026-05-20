import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

type HttpError = Error & {
  status?: number;
  statusCode?: number;
  type?: string;
};

export const errorHandler: ErrorRequestHandler = (error: HttpError, _request, response, _next) => {
  if (error instanceof ZodError) {
    response.status(400).json({
      message: "Invalid request payload.",
      issues: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message
      }))
    });
    return;
  }

  if (error.type === "entity.parse.failed") {
    response.status(400).json({ message: "Request body must be valid JSON." });
    return;
  }

  if (error.type === "entity.too.large" || error.status === 413 || error.statusCode === 413) {
    response.status(413).json({ message: "Request body is too large." });
    return;
  }

  console.error(error);

  response.status(500).json({
    message: "CyberAw3h API encountered an unexpected error."
  });
};
