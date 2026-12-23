import type { createClient } from "@/lib/supabase/client";

type Draft = { id: string; user_id: string; business_id: string; [field: string]: unknown };
type Client = ReturnType<typeof createClient>;
export class FinancialSaveError extends Error {}

export function calendarDate(date = new Date(), days = 0) {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, "0"), String(day.getDate()).padStart(2, "0")].join("-");
}

// Postgres JSONB can reorder object keys. The order of the line items still matters.
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => sameValue(x, b[i]));
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(b)) return false;
  return Object.keys(a).length === Object.keys(b).length &&
    Object.entries(a).every(([key, value]) => sameValue(value, (b as Record<string, unknown>)[key]));
}

function matches(sent: Draft, stored: Record<string, unknown>) {
  return Object.entries(sent).every(([key, value]) => {
    const other = stored[key];
    if (key === "paid_at" && typeof value === "string" && typeof other === "string") {
      return Date.parse(value) === Date.parse(other);
    }
    return sameValue(value, other);
  });
}

// One primary key per in-memory draft. Never replay, upsert or overwrite a conflicting record.
export async function insertFinancialRecord(db: Client, table: "invoices" | "quotes", record: Draft) {
  const unconfirmed = "Save unconfirmed. Check your connection and retry this same draft.";
  if (!record.id || !record.user_id || !record.business_id) throw new FinancialSaveError("Reopen the form to confirm your workspace.");
  let result;
  try {
    result = await db.from(table).insert(record).select().single();
  } catch {
    // The server may already have committed the insert before the response was lost.
  }
  if (result && !result.error && result.data?.id === record.id &&
      result.data.business_id === record.business_id && result.data.user_id === record.user_id) {
    return result.data;
  }
  const duplicate = result?.error?.code === "23505";
  if (result?.error && !duplicate && result.status >= 400 && result.status < 500 && result.status !== 408) {
    throw new FinancialSaveError("Save rejected. Check your entries and workspace access.");
  }
  let check;
  try {
    check = await db.from(table).select("*").eq("business_id", record.business_id)
      .eq("user_id", record.user_id).eq("id", record.id).maybeSingle();
  } catch {
    throw new FinancialSaveError(unconfirmed);
  }
  if (check.error) throw new FinancialSaveError(unconfirmed);
  if (!check.data) throw new FinancialSaveError(duplicate ? "This reference may already be in use. Check your records." : unconfirmed);
  if (!matches(record, check.data)) throw new FinancialSaveError("A different version was saved. Review the existing record before making changes.");
  return check.data;
}
