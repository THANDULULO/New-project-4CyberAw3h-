import type { NextFunction, Request, Response } from "express";

const blockedObjectKeys = new Set(["__proto__", "constructor", "prototype"]);
const maxDepth = 20;
const maxArrayItems = 500;

export class UnsafeInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeInputError";
  }
}

export function inputSecurity(request: Request, response: Response, next: NextFunction) {
  try {
    request.body = sanitizeInputValue(request.body);
    request.query = sanitizeInputValue(request.query) as typeof request.query;
    request.params = sanitizeInputValue(request.params) as typeof request.params;
    next();
  } catch (error) {
    if (error instanceof UnsafeInputError) {
      response.status(400).json({ message: error.message });
      return;
    }

    next(error);
  }
}

export function sanitizeInputValue(value: unknown, depth = 0): unknown {
  if (depth > maxDepth) {
    throw new UnsafeInputError("Request input is too deeply nested.");
  }

  if (typeof value === "string") {
    return sanitizeString(value);
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  if (Array.isArray(value)) {
    if (value.length > maxArrayItems) {
      throw new UnsafeInputError("Request input contains too many items.");
    }

    return value.map((item) => sanitizeInputValue(item, depth + 1));
  }

  const sanitized: Record<string, unknown> = {};

  for (const [key, entryValue] of Object.entries(value)) {
    if (blockedObjectKeys.has(key)) {
      throw new UnsafeInputError("Request input contains a reserved object key.");
    }

    sanitized[key] = sanitizeInputValue(entryValue, depth + 1);
  }

  return sanitized;
}

function sanitizeString(value: string) {
  return Array.from(value)
    .filter((character) => {
      const codePoint = character.codePointAt(0);
      if (codePoint === undefined) return false;
      if (codePoint === 9 || codePoint === 10 || codePoint === 13) return true;

      return codePoint > 31 && codePoint !== 127;
    })
    .join("");
}
