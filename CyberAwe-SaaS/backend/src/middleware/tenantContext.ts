import type { NextFunction, Request, Response } from "express";

declare global {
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
  const tenantSlug = request.header("x-tenant-slug") ?? request.query.tenant?.toString();
  const tenantId = request.header("x-tenant-id");

  request.tenant = {
    slug: tenantSlug,
    id: tenantId
  };

  next();
}

