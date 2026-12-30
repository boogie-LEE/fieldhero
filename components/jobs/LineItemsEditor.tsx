"use client";
import {lineSubtotal} from "@/lib/record-amounts";
import { Plus, Trash2 } from "lucide-react";
import { money } from "@/lib/utils";
import type { LineItem } from "@/lib/types";
import { useBusinessCurrency } from "@/lib/business-context";

export function LineItemsEditor({ items, onChange }: { items: LineItem[]; onChange: (v: LineItem[]) => void }) {
  const currency = useBusinessCurrency();

  function update(i: number, patch: Partial<LineItem>) {
    onChange(items.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
  }
  const subtotal = lineSubtotal(items);
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 items-end sm:grid-cols-[minmax(0,1fr)_5rem_7rem_auto]">
          <label className="col-span-full min-w-0 sm:col-span-1">
            <span className="label sm:sr-only">Description</span>
            <input className="input block min-w-0 w-full" required placeholder="Description" aria-label={`Description for line ${i + 1}`} value={it.description} onChange={(e) => update(i, { description: e.target.value })} />
          </label>
          <label className="min-w-0"><span className="label sm:sr-only">Quantity</span><input className="input w-full min-w-0" type="number" inputMode="decimal" min="0.01" step="0.01" aria-label={`Quantity for line ${i + 1}`} placeholder="Qty" value={it.qty} onChange={(e) => update(i, { qty: e.target.value === "" ? 0 : Number(e.target.value) })} /></label>
          <label className="min-w-0"><span className="label sm:sr-only">Rate ({currency})</span><input className="input w-full min-w-0" type="number" inputMode="decimal" min="0" step="0.01" aria-label={`Rate for line ${i + 1}`} placeholder="Rate" value={it.rate} onChange={(e) => update(i, { rate: e.target.value === "" ? 0 : Number(e.target.value) })} /></label>
          <button type="button" aria-label={`Remove line ${i + 1}`} className="min-h-11 min-w-11 grid place-items-center rounded hover:bg-red-50 text-red-600 shrink-0" onClick={() => onChange(items.filter((_, x) => x !== i))}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2 items-center justify-between">
        <button type="button" className="btn-ghost text-xs min-h-11" onClick={() => onChange([...items, { description: "", qty: 1, rate: 0 }])}>
          <Plus className="h-3.5 w-3.5" /> Add line
        </button>
        <p className="text-sm font-medium">Subtotal: {Number.isFinite(subtotal)?money(subtotal, currency):"Check amounts"}</p>
      </div>
    </div>
  );
}
