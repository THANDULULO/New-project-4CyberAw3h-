import type { Request, Response } from "express";

export function notFound(request: Request, response: Response) {
  response.status(404).json({
    message: `No route matches ${request.method} ${request.path}.`
  });
}
