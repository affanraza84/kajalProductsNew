import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { ApiErrorResponse, ApiSuccessResponse, ErrorCode } from "@/types/api";

export class AppError extends Error {
  public readonly code: ErrorCode;
  public readonly status: number;
  public readonly fields?: Record<string, string[]>;

  constructor(
    code: ErrorCode,
    message: string,
    status = 400,
    fields?: Record<string, string[]>
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

export function apiSuccess<T>(data: T, status = 200) {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
  };
  return NextResponse.json(payload, { status });
}

export function apiError(
  code: ErrorCode,
  message: string,
  status = 400,
  fields?: Record<string, string[]>
) {
  const payload: ApiErrorResponse = {
    success: false,
    error: fields ? { code, message, fields } : { code, message },
  };
  return NextResponse.json(payload, { status });
}

export function handleRouteError(error: unknown) {
  if (error instanceof AppError) {
    return apiError(error.code, error.message, error.status, error.fields);
  }

  if (error instanceof ZodError) {
    const fields: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const path = issue.path.join(".") || "request";
      if (!fields[path]) fields[path] = [];
      fields[path].push(issue.message);
    }
    return apiError("VALIDATION_ERROR", "Invalid request", 400, fields);
  }

  if (error instanceof SyntaxError) {
    return apiError("BAD_REQUEST", "Invalid JSON payload", 400);
  }

  console.error("Unhandled API error:", error);
  return apiError("INTERNAL_ERROR", "An unexpected error occurred", 500);
}
