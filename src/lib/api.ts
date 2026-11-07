import { NextResponse } from "next/server";
import { ValidationError, NotFoundError, ConflictError } from "@/application/heisenbergService";
import { StateConflictError } from "@/infrastructure/jsonFileRepository";
import { AIBudgetError } from "@/application/aiBudget";
import { GeminiServiceError } from "@/ai/geminiTransport";
import { MemoryPolicyError } from "@/domain/memoryKnowledge";

export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > 64000) throw new ValidationError("Request is too large.");
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new ValidationError("Request must contain valid JSON."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ValidationError("Expected an object.");
  return value as Record<string, unknown>;
}

export function apiError(error: unknown) {
  if (error instanceof GeminiServiceError) {
    return NextResponse.json({ error: error.message }, { status: error.status,
      headers: { "Cache-Control": "no-store", ...(error.status === 429 || error.status === 503 ? { "Retry-After": "30" } : {}) } });
  }
  const status = error instanceof MemoryPolicyError ? 409 : error instanceof AIBudgetError ? 429 : error instanceof ValidationError ? 400 : error instanceof NotFoundError ? 404
    : error instanceof ConflictError || error instanceof StateConflictError ? 409 : 503;
  return NextResponse.json({ error: status === 503 ? "Storage or service unavailable. Your data has not been replaced." : (error as Error).message }, { status });
}

export function optionalText(value: unknown, max = 4000): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.length > max) throw new ValidationError("Invalid text value.");
  return value;
}
