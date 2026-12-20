/**
 * The enums of the database, in one place. They mirror the `check (... in (...))` lists of
 * supabase/migrations/*_init.sql; domain.test.ts fails if the two drift apart.
 */
export const CATEGORIES = ["flour", "butter_dairy", "sugar_chocolate", "frozen", "packaging", "other"] as const;
export const UNIT_TYPES = ["bag", "box", "bucket", "tray", "unit"] as const;
export const STOCK_UNITS = ["kg", "unit"] as const;
export const SESSION_STATUSES = ["draft", "locked"] as const;
export const CAPTURE_TYPES = ["shelf_photo", "open_bag", "scale_reading", "delivery_note"] as const;
export const CAPTURE_STATUSES = ["queued", "processing", "done", "failed"] as const;
export const CONFIDENCES = ["high", "medium", "low"] as const;
/** The notches of the fill selector, as stored (numeric). The AI schema uses the same values as strings. */
export const FILL_RATIOS = [0, 0.1, 0.25, 0.5, 0.75, 1] as const;

export type Category = (typeof CATEGORIES)[number];
export type UnitType = (typeof UNIT_TYPES)[number];
export type StockUnit = (typeof STOCK_UNITS)[number];
export type SessionStatus = (typeof SESSION_STATUSES)[number];
export type CaptureType = (typeof CAPTURE_TYPES)[number];
export type CaptureStatus = (typeof CAPTURE_STATUSES)[number];
export type Confidence = (typeof CONFIDENCES)[number];
export type FillRatio = (typeof FILL_RATIOS)[number];

declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };
export type BakeryId = Brand<string, "BakeryId">;
