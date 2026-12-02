import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { PlanTier, UserRole } from "@/lib/db/types";

const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;

export function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048 || CONTROL_CHARS_REGEX.test(trimmed)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  if (parsed.username || parsed.password) {
    return null;
  }

  if (!parsed.hostname) {
    return null;
  }

  return parsed.toString();
}

export function sanitizeSafeNextPath(raw: string | null | undefined, fallback = "/hesabim"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return fallback;
  }
  if (CONTROL_CHARS_REGEX.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export interface UserDtoSource {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  preferredRegion: string | null;
  role: UserRole;
  planTier: PlanTier;
  credits: number;
  isActive: boolean;
  createdAt: Date;
}

export interface PublicUserDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  preferredRegion: string | null;
  role: UserRole;
  planTier: PlanTier;
  credits: number;
  isActive: boolean;
  createdAt: string;
}

export function toUserDto(userRow: UserDtoSource): PublicUserDto {
  return {
    id: userRow.id,
    email: userRow.email,
    fullName: userRow.fullName,
    phone: userRow.phone ?? null,
    preferredRegion: userRow.preferredRegion ?? null,
    role: userRow.role,
    planTier: userRow.planTier,
    credits: userRow.credits,
    isActive: userRow.isActive,
    createdAt: userRow.createdAt instanceof Date
      ? userRow.createdAt.toISOString()
      : new Date(userRow.createdAt).toISOString(),
  };
}

export function allowlistSortColumn<T extends Record<string, unknown>>(
  column: string | null | undefined,
  allowlist: T,
  fallback: keyof T,
): T[keyof T] {
  if (typeof column === "string" && Object.hasOwn(allowlist, column)) {
    return allowlist[column as keyof T];
  }
  return allowlist[fallback];
}

export function allowlistSortDirection(dir: string | null | undefined): "asc" | "desc" {
  return dir === "asc" ? "asc" : "desc";
}

export function formatZodErrorsAz(error: z.ZodError): {
  message: string;
  fieldErrors: Record<string, string[]>;
  formErrors: string[];
} {
  const flattened = z.flattenError(error);
  const fieldErrors: Record<string, string[]> = {};
  const formErrors: string[] = [...flattened.formErrors];

  for (const [key, msgs] of Object.entries(flattened.fieldErrors)) {
    if (Array.isArray(msgs) && msgs.length > 0) {
      fieldErrors[key] = msgs;
    }
  }

  for (const issue of error.issues) {
    if (issue.code === "unrecognized_keys") {
      const keys = (issue as { keys?: string[] }).keys ?? [];
      formErrors.push(`İcazə verilməyən sahələr göndərildi: ${keys.join(", ")}`);
    }
  }

  const firstFieldMsg = Object.values(fieldErrors)[0]?.[0];
  const message =
    formErrors[0] ??
    firstFieldMsg ??
    "Daxil edilən məlumatlar düzgün deyil";

  return { message, fieldErrors, formErrors };
}

export async function parseStrictJson<T extends z.ZodTypeAny>(
  req: Request,
  schema: T,
): Promise<
  | { ok: true; data: z.infer<T> }
  | { ok: false; response: NextResponse }
> {
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Yanlış JSON formatı", code: "INVALID_JSON" },
        { status: 400 },
      ),
    };
  }

  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    const formatted = formatZodErrorsAz(parsed.error);
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: formatted.message,
          code: "VALIDATION_ERROR",
          fieldErrors: formatted.fieldErrors,
          formErrors: formatted.formErrors,
        },
        { status: 400 },
      ),
    };
  }

  return { ok: true, data: parsed.data };
}
