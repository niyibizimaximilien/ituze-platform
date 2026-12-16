import "server-only";
import { z } from "zod";
import type { FormState } from "@/lib/action-state";
import { DomainError, ForbiddenError, NotFoundError } from "./auth/context";

export function zodFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0] ?? "form")] ??= issue.message;
  return out;
}

/** Echo text fields back so a failed submit keeps what the user typed. */
export function echo(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string" && !k.startsWith("$")) out[k] = v;
  return out;
}

/** Turn a service error into form feedback; unknown errors are rethrown to the error page. */
export function failure(e: unknown, form: FormData): FormState {
  if (e instanceof DomainError) return e.field ? { fieldErrors: { [e.field]: e.message }, values: echo(form) } : { error: e.message, values: echo(form) };
  if (e instanceof ForbiddenError || e instanceof NotFoundError) return { error: e.message, values: echo(form) };
  throw e;
}

// ── zod field helpers for FormData strings ──
const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
export const optText = (max = 500) => z.preprocess(blankToNull, z.string().trim().max(max).nullable().optional());
export const reqText = (msg: string, max = 120) => z.string({ error: msg }).trim().min(1, msg).max(max);
/** Money / counts typed with spaces or commas ("500,000"). */
const num = (v: unknown) => (typeof v === "string" ? (v.replace(/[\s,]/g, "") === "" ? null : Number(v.replace(/[\s,]/g, ""))) : v);
export const optInt = (msg: string, min = 0, max = 1_000_000_000) => z.preprocess(num, z.number({ error: msg }).int(msg).min(min, msg).max(max, msg).nullable().optional());
export const reqInt = (msg: string, min = 0, max = 1_000_000_000) => z.preprocess(num, z.number({ error: msg }).int(msg).min(min, msg).max(max, msg));
export const optFloat = (msg: string) => z.preprocess(num, z.number({ error: msg }).positive(msg).max(100_000, msg).nullable().optional());
export const reqDate = (msg: string) =>
  z.preprocess((v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : undefined), z.date({ error: msg }));
export const optDate = (msg: string) =>
  z.preprocess((v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : v === "" || v == null ? null : "bad"), z.date({ error: msg }).nullable().optional());

export function formObject(form: FormData) {
  return Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
}
