import { ConvexError } from "convex/values";

export const today = () => new Date().toISOString().slice(0, 10);

export function text(value: string, field: string, max: number) {
  const trimmed = value.trim();
  if (!trimmed) throw new ConvexError(`${field} is required`);
  if (trimmed.length > max) throw new ConvexError(`${field} is too long (max ${max})`);
  return trimmed;
}

export function oneOf<T extends string>(value: string, allowed: readonly T[], field: string): T {
  if (!(allowed as readonly string[]).includes(value)) {
    throw new ConvexError(`Invalid ${field}`);
  }
  return value as T;
}

export function isoDate(value: string, field: string) {
  const time = Date.parse(value);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
  if (!valid) throw new ConvexError(`${field} must be a valid date`);
  return value;
}

export const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) =>
  aStart <= bEnd && bStart <= aEnd;
