import { validAmount } from "@/lib/record-amounts";

type Row = { id: string; status: string; created_at: string };
export type InvoiceRow = Row & { invoice_number: string; total: number; amount_paid: number };
export type QuoteRow = Row & { quote_number: string; total: number };
export type JobRow = Row & { title: string };
export type Summary = Record<string, number>;

const dayLabel = new Intl.DateTimeFormat("en-ZA", {
  day: "2-digit", month: "short", year: "numeric", timeZone: "Africa/Johannesburg",
});

export function reportDate(instant: string) {
  const date = new Date(instant);
  return Number.isFinite(date.getTime()) ? dayLabel.format(date) : "—";
}

const counts = ["invoice_count", "quote_count", "job_count", "active_jobs", "completed_jobs", "affected_invoices"];
const amounts = ["invoiced", "received", "outstanding", "quoted", "expenses", "materials",
  "reconciliation_absolute", "recorded_payments", "reconciliation_net", "estimated_revenue"];

export function validSummary(value: Summary | null): value is Summary {
  return !!value &&
    counts.every(key => Number.isSafeInteger(value[key]) && value[key] >= 0) &&
    amounts.every(key => Number.isFinite(value[key]));
}

function cents(amount: number) {
  return validAmount(amount) ? Math.round(amount * 100) : NaN;
}

export function balance(row: InvoiceRow) {
  return Math.max(0, cents(row.total) - cents(row.amount_paid)) / 100;
}

function distinct(rows: Row[]) {
  return rows.every(row => !!row.id) && new Set(rows.map(row => row.id)).size === rows.length;
}

// Compare the paid balance on issued invoices, not the separate journal of
// adjustments recorded during the period. Their timelines can legitimately differ.
export function matchInvoices(rows: InvoiceRow[], summary: Summary) {
  if (rows.length !== summary.invoice_count || !distinct(rows)) return false;
  let total = 0, paid = 0, outstanding = 0;
  for (const row of rows) {
    if (["draft", "void", "cancelled"].includes(row.status)) return false;
    const gross = cents(row.total), received = cents(row.amount_paid);
    total += gross;
    paid += received;
    outstanding += Math.max(0, gross - received);
  }
  return total === cents(summary.invoiced) && paid === cents(summary.received) &&
    outstanding === cents(summary.outstanding);
}

export class ReportChanged extends Error {
  constructor() {
    super("The report details and totals don’t match. Update the report before exporting.");
  }
}

type Page<T> = {data: T[] | null; count: number | null; error: unknown};

// The response limit may be smaller than the requested page size. Advance by
// the actual number returned and reject missing or repeated rows.
export async function collectRows<T extends Row>(expected: number,
  read: (from: number, to: number) => PromiseLike<Page<T>>, signal: AbortSignal) {
  const rows: T[] = [];
  const seen = new Set<string>();
  do {
    signal.throwIfAborted();
    const {data, count, error} = await read(rows.length, rows.length + 499);
    signal.throwIfAborted();
    if (error || !data) throw new Error("Report unavailable");
    if (count !== expected || (expected > 0 && !data.length) || rows.length + data.length > expected) {
      throw new ReportChanged();
    }
    for (const row of data) {
      if (!row.id || seen.has(row.id)) throw new ReportChanged();
      seen.add(row.id);
      rows.push(row);
    }
  } while (rows.length < expected);
  return rows;
}

export function reportCsv(summary: Summary, invoices: InvoiceRow[], quotes: QuoteRow[], jobs: JobRow[]) {
  if (!validSummary(summary) || !matchInvoices(invoices, summary) ||
      quotes.length !== summary.quote_count || !distinct(quotes) ||
      quotes.reduce((sum, row) => sum + cents(row.total), 0) !== cents(summary.quoted) ||
      jobs.length !== summary.job_count || !distinct(jobs) ||
      jobs.filter(row => ["scheduled", "in-progress"].includes(row.status)).length !== summary.active_jobs ||
      jobs.filter(row => row.status === "completed").length !== summary.completed_jobs) {
    throw new ReportChanged();
  }
  const rows = [
    ["Type", "Reference", "Status", "Created", "Total", "Paid", "Balance"],
    ...invoices.map(row => ["Invoice", row.invoice_number, row.status, row.created_at,
      row.total.toFixed(2), row.amount_paid.toFixed(2), balance(row).toFixed(2)]),
    ...quotes.map(row => ["Quote", row.quote_number, row.status, row.created_at, row.total.toFixed(2), "", ""]),
    ...jobs.map(row => ["Job", row.title, row.status, row.created_at, "", "", ""]),
  ];
  return rows.map(row => row.map(value =>
    '"' + String(value ?? "").replace(/^\s*[=+@-]/, m => "'" + m).replace(/"/g, '""') + '"'
  ).join(",")).join("\r\n");
}
