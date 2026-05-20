import type { Request } from "express";

export function getClientIp(request: Request) {
  return request.ip || request.socket.remoteAddress || "unknown";
}
