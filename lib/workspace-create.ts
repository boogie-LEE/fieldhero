import type { createClient } from "@/lib/supabase/client";

type Client = ReturnType<typeof createClient>;
type Table = "customers" | "employees" | "jobs";
type Row = { id: string; user_id: string; business_id: string; [key: string]: unknown };
export class WorkspaceSaveError extends Error {}

const uncertain = "Save unconfirmed. Keep this draft and retry when connected.";
const conflict = "A different version or part of this draft already exists. Review the saved records before making changes.";

function matches(sent: Row, saved: Row) {
  return Object.entries(sent).every(([key, value]) => {
    if (value === saved[key]) return true;
    // PostgreSQL time fields include the seconds even when the picker omits them.
    return (key === "working_start" || key === "working_end") &&
      typeof value === "string" && /^\d\d:\d\d$/.test(value) && saved[key] === value + ":00";
  });
}

// A draft owns a fixed set of IDs, including all potential slots in a repeat series.
// A shorter retry must never confirm only the first part of a previously saved series.
export async function createWorkspaceRows(
  db: Client, table: Table, rows: Row[], draftIds: string[], retry: boolean,
) {
  const first = rows[0];
  if (!first?.business_id || !first.user_id || !draftIds.length || draftIds.length > (table === "jobs" ? 12 : 1) ||
      new Set(draftIds).size !== draftIds.length || draftIds.some(id => !id) ||
      rows.some((row, i) => !row.id || row.id !== draftIds[i] ||
        row.user_id !== first.user_id || row.business_id !== first.business_id)) {
    throw new WorkspaceSaveError("Reopen the draft to confirm your workspace.");
  }

  function confirm<T extends Row>(saved: T[]) {
    if (saved.length !== rows.length) throw new WorkspaceSaveError(conflict);
    return rows.map(row => {
      const found = saved.find(item => item.id === row.id);
      if (!found || !matches(row, found)) throw new WorkspaceSaveError(conflict);
      return found;
    });
  }

  async function findSaved() {
    let check;
    try {
      check = await db.from(table).select("*")
        .eq("business_id", first.business_id).eq("user_id", first.user_id).in("id", draftIds);
    } catch {
      throw new WorkspaceSaveError(uncertain);
    }
    if (check.error || !Array.isArray(check.data)) throw new WorkspaceSaveError(uncertain);
    return check.data.length ? confirm(check.data) : null;
  }

  // Check first on a user retry. A committed hire may now occupy the final staff seat.
  if (retry) {
    const saved = await findSaved();
    if (saved) return saved;
  }
  let result;
  try {
    result = await db.from(table).insert(rows.length === 1 ? first : rows).select();
  } catch {
    // The write may have committed even though the response never arrived.
  }
  if (result && !result.error && Array.isArray(result.data) && result.data.length === rows.length) {
    return confirm(result.data);
  }
  const duplicate = result?.error?.code === "23505";
  if (result?.error && !duplicate && result.status >= 400 && result.status < 500 && result.status !== 408) {
    const message = table === "employees" ? "Check employee details, available staff seats and your permissions." :
      table === "jobs" ? "Check job details, staff availability and your permissions." :
      "Check the customer details and your permissions.";
    throw new WorkspaceSaveError("Save rejected. " + message);
  }
  const saved = await findSaved();
  if (saved) return saved;
  throw new WorkspaceSaveError(duplicate ? "Check for an existing record before retrying." : uncertain);
}
