"use client";

import { useEffect, useRef, useState } from "react";
import { useWorkspace } from "@/lib/use-workspace";
import { useBusinessCurrency, useSetBusinessCurrency, useSetBusinessTax } from "@/lib/business-context";
import { useToast } from "@/components/ui/Toast";
import CompanyBranding from "@/components/CompanyBranding";
import { Save, Settings } from "lucide-react";

type BusinessForm = {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  currency_code: string;
  tax_label: string;
  tax_rate: number;
};

const initialForm: BusinessForm = {
  id: "",
  name: "",
  email: "",
  phone: "",
  address: "",
  currency_code: "ZAR",
  tax_label: "VAT",
  tax_rate: 0,
};

export default function SettingsPage() {
  const { db: supabase, workspace, manage } = useWorkspace();
  const workspaceId = workspace?.id;
  const savingNow = useRef(false);
  const { push } = useToast();
  const currency = useBusinessCurrency();
  const setBusinessCurrency = useSetBusinessCurrency();
  const setBusinessTax = useSetBusinessTax();
  const [form, setForm] = useState<BusinessForm>(initialForm);
  const [logo, setLogo] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const loading = !workspaceId || form.id !== workspaceId;
  const canEdit = manage && !loading && !failed;

  useEffect(() => {
    if (!workspaceId) return;
    const controller = new AbortController();
    async function load() {
      setFailed(false);
      try {
        // Always use the workspace already selected by the signed-in shell.
        const { data, error } = await supabase.from("businesses")
          .select("id,name,email,phone,address,currency_code,tax_label,tax_rate,logo_url")
          .eq("id", workspaceId).abortSignal(controller.signal).single();
        if (controller.signal.aborted) return;
        if (error || !data || data.id !== workspaceId) throw Error();
        setLogo(data.logo_url ?? null);
        setForm({
          id: data.id, name: data.name ?? "", email: data.email ?? "",
          phone: data.phone ?? "", address: data.address ?? "",
          currency_code: data.currency_code || "ZAR", tax_label: data.tax_label || "VAT",
          tax_rate: Number(data.tax_rate ?? 0),
        });
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [supabase, workspaceId, retry]);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canEdit || savingNow.current) return;
    if (form.name.trim().length < 2) {
      push("Business name must contain at least 2 characters.", "error");
      return;
    }
    if (!/^[A-Z]{3}$/.test(form.currency_code)) {
      push("Choose a valid three-letter currency code.", "error");
      return;
    }
    if (!Number.isFinite(Number(form.tax_rate)) || Number(form.tax_rate) < 0 || Number(form.tax_rate) > 100) {
      push("Tax rate must be between 0 and 100.", "error");
      return;
    }

    savingNow.current = true;
    setSaving(true);
    try {
      const { error, data } = await supabase.from("businesses")
        .update({
          name: form.name.trim(),
          email: form.email.trim() || null,
          phone: form.phone.trim() || null,
          address: form.address.trim() || null,
          currency_code: form.currency_code,
          tax_label: form.tax_label.trim() || "Tax",
          tax_rate: Number(form.tax_rate),
          updated_at: new Date().toISOString(),
        })
        .eq("id", form.id).select("id").maybeSingle();
      if (error || data?.id !== form.id) throw Error();
      window.dispatchEvent(new Event("fh-business-updated"));
      setBusinessCurrency(form.currency_code);
      setBusinessTax({ rate: Number(form.tax_rate), label: form.tax_label.trim() || "Tax" });
      push("Business settings saved.");
    } catch {
      push("Changes could not be confirmed. Check your connection and try again.", "error");
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <Settings className="h-5 w-5 text-brand-600" />
          <h1 className="text-2xl font-bold tracking-tight">Business settings</h1>
        </div>
        <p className="text-sm text-slate-500 mt-1">Manage the details and financial defaults for this workspace.</p>
      </div>

      <p className="text-sm">Use sample details only. <a href="/dashboard" className="underline">Change business type on your dashboard</a>.</p>
      {canEdit && <CompanyBranding key={form.id} initialLogo={logo}/>}
      {failed ? (
        <div role="alert" className="card p-5 space-y-3">
          <p>Could not load business settings. Check your connection and try again.</p>
          <button type="button" className="btn-secondary" onClick={()=>setRetry(n=>n+1)}>Retry settings</button>
        </div>
      ) : loading ? (
        <div className="card h-64 animate-pulse" />
      ) : (
        <form className="card p-5 space-y-4" onSubmit={save}>
          <div>
            <label className="label" htmlFor="business-name">Business name</label>
            <input id="business-name" className="input" required minLength={2} maxLength={120}
              disabled={!canEdit || saving} value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="business-email">Business email</label>
              <input id="business-email" className="input" type="email" disabled={!canEdit || saving}
                value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="business-phone">Business phone</label>
              <input id="business-phone" className="input" disabled={!canEdit || saving}
                value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="business-address">Business address</label>
            <textarea id="business-address" className="input" rows={2} disabled={!canEdit || saving}
              value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div className="border-t border-slate-100 pt-4">
            <h2 className="font-semibold">Financial defaults</h2>
            <p className="text-xs text-slate-500 mt-1">These settings control how amounts are displayed throughout this workspace.</p>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="label" htmlFor="currency">Currency</label>
              <select id="currency" className="input" disabled={!canEdit || saving} value={form.currency_code}
                onChange={(e) => setForm({ ...form, currency_code: e.target.value })}>
                <option value="ZAR">South African Rand (ZAR)</option>
                <option value="USD">US Dollar (USD)</option>
                <option value="GBP">British Pound (GBP)</option>
                <option value="EUR">Euro (EUR)</option>
                <option value="AUD">Australian Dollar (AUD)</option>
                <option value="CAD">Canadian Dollar (CAD)</option>
                <option value="BWP">Botswana Pula (BWP)</option>
                <option value="NAD">Namibian Dollar (NAD)</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="tax-label">Tax label</label>
              <input id="tax-label" className="input" disabled={!canEdit || saving} value={form.tax_label}
                onChange={(e) => setForm({ ...form, tax_label: e.target.value })} placeholder="VAT" />
            </div>
            <div>
              <label className="label" htmlFor="tax-rate">Default tax rate (%)</label>
              <input id="tax-rate" className="input" type="number" min="0" max="100" step="0.01"
                disabled={!canEdit || saving} value={form.tax_rate}
                onChange={(e) => setForm({ ...form, tax_rate: Number(e.target.value) })} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 pt-2">
            <p className="text-xs text-slate-500">Current display currency: {currency}</p>
            {canEdit && (
              <button className="btn-primary" type="submit" disabled={saving}>
                <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save settings"}
              </button>
            )}
          </div>
          {!canEdit && <p className="text-sm text-amber-700 bg-amber-50 rounded-lg p-3">Only a business owner, admin or manager can change these settings.</p>}
        </form>
      )}
    </div>
  );
}
