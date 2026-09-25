import type { ErrorRequestHandler, Request } from "express";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { trackException } from "../config/appinsights.js";

type HttpError = Error & {
  status?: number;
  statusCode?: number;
  type?: string;
  code?: string;
};

const MULTER_ERROR_MESSAGES: Record<string, string> = {
  LIMIT_FILE_SIZE: "File is too large.",
  LIMIT_UNEXPECTED_FILE: "Unexpected file field."
};

export const errorHandler: ErrorRequestHandler = (error: HttpError, request, response, _next) => {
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

  if (error.name === "MulterError") {
    response.status(400).json({
      message: MULTER_ERROR_MESSAGES[error.code ?? ""] ?? "Unable to process the uploaded file."
    });
    return;
  }

  if (error.name === "UnsupportedUploadTypeError") {
    response.status(400).json({ message: error.message });
    return;
  }

  console.error("[500]", request.method, request.path, error);
  trackException(error, { method: request.method, path: request.path, env: env.nodeEnv });
  fireAlert(error, request).catch(() => undefined);

  response.status(500).json({
    message: "CyberAw3h API encountered an unexpected error."
  });
};

async function fireAlert(error: HttpError, request: Request) {
  if (!env.alertWebhookUrl) return;

  const requestId = (request.headers["x-request-id"] as string | undefined) ?? "—";
  const body = {
    text: `🚨 *CyberAw3h API 500*\n*${request.method} ${request.path}*\n${error.message ?? "Unknown error"}\nRequest-ID: ${requestId}\nEnv: ${env.nodeEnv}`
  };

  await fetch(env.alertWebhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000)
  });
}
