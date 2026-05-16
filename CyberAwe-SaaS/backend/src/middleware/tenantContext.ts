import type { NextFunction, Request, Response } from "express";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      tenant?: {
        slug?: string;
        id?: string;
      };
    }
  }
}

export function tenantContext(request: Request, _response: Response, next: NextFunction) {
  request.tenant = undefined;
  next();
}
