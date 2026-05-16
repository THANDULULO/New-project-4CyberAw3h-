import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

export function requestContext(request: Request, response: Response, next: NextFunction) {
  const inboundRequestId = request.header("x-request-id")?.trim();
  const requestId = inboundRequestId && inboundRequestId.length <= 120 ? inboundRequestId : randomUUID();

  request.requestId = requestId;
  response.setHeader("x-request-id", requestId);
  next();
}
