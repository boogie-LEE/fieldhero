"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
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
  const supabase = useMemo(() => createClient(), []);
  const { push } = useToast();
  const currency = useBusinessCurrency();
  const setBusinessCurrency = useSetBusinessCurrency();
  const setBusinessTax = useSetBusinessTax();
  const [form, setForm] = useState<BusinessForm>(initialForm);
  const [canEdit, setCanEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    async function load() {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) {
        if (active) {
          push("Please sign in again.", "error");
          setLoading(false);
        }
        return;
      }

      const { data: membership, error: membershipError } = await supabase
        .from("business_members")
        .select("business_id, role")
        .eq("user_id", auth.user.id)
        .limit(1)
        .maybeSingle();

      if (membershipError || !membership) {
        if (active) {
          push(membershipError?.message || "No business workspace was found.", "error");
          setLoading(false);
        }
        return;
      }

      const { data: business, error } = await supabase
        .from("businesses")
        .select("id, name, email, phone, address, currency_code, tax_label, tax_rate")
        .eq("id", membership.business_id)
        .single();

      if (!active) return;
      if (error || !business) {
        push(error?.message || "Could not load business settings.", "error");
      } else {
        setForm({
          ...initialForm,
          ...business,
          email: business.email || "",
          phone: business.phone || "",
          address: business.address || "",
          tax_rate: Number(business.tax_rate || 0),
        });
        setCanEdit(["owner", "admin", "manager"].includes(membership.role));
      }
      setLoading(false);
    }

    load();
    return () => {
      active = false;
    };
  }, [supabase, push]);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canEdit) return;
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

    setSaving(true);
    const { error, data:saved } = await supabase
      .from("businesses")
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

    if (error || !saved) {
      push(error?.message || "Changes could not be confirmed. Refresh and retry.", "error");
    } else {
      window.dispatchEvent(new Event("fh-business-updated"));
      setBusinessCurrency(form.currency_code);
      setBusinessTax({ rate: Number(form.tax_rate), label: form.tax_label.trim() || "Tax" });
      push("Business settings saved.");
    }
    setSaving(false);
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
      <CompanyBranding/>
      {loading ? (
        <div className="card h-64 animate-pulse" />
      ) : (
        <form className="card p-5 space-y-4" onSubmit={save}>
          <div>
            <label className="label" htmlFor="business-name">Business name</label>
            <input id="business-name" className="input" required minLength={2} maxLength={120}
              disabled={!canEdit} value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="business-email">Business email</label>
              <input id="business-email" className="input" type="email" disabled={!canEdit}
                value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="business-phone">Business phone</label>
              <input id="business-phone" className="input" disabled={!canEdit}
                value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="business-address">Business address</label>
            <textarea id="business-address" className="input" rows={2} disabled={!canEdit}
              value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
          <div className="border-t border-slate-100 pt-4">
            <h2 className="font-semibold">Financial defaults</h2>
            <p className="text-xs text-slate-500 mt-1">These settings control how amounts are displayed throughout this workspace.</p>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="label" htmlFor="currency">Currency</label>
              <select id="currency" className="input" disabled={!canEdit} value={form.currency_code}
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
              <input id="tax-label" className="input" disabled={!canEdit} value={form.tax_label}
                onChange={(e) => setForm({ ...form, tax_label: e.target.value })} placeholder="VAT" />
            </div>
            <div>
              <label className="label" htmlFor="tax-rate">Default tax rate (%)</label>
              <input id="tax-rate" className="input" type="number" min="0" max="100" step="0.01"
                disabled={!canEdit} value={form.tax_rate}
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
