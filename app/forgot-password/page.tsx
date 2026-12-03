"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/config";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        { redirectTo: `${window.location.origin}/auth/callback?next=/update-password` }
      );
      if (resetError) throw resetError;
      setMessage("If an account exists for that email address, a password reset link has been sent. Check your inbox and spam folder.");
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen grid place-items-center px-5 py-10 bg-gradient-to-b from-brand-50 to-white">
      <section className="card p-6 w-full max-w-sm">
        <h1 className="text-xl font-semibold">Reset your password</h1>
        <p className="text-sm text-slate-500 mt-1">Enter the email address linked to your FieldHero account.</p>
        <form onSubmit={onSubmit} className="mt-5 space-y-3">
          <label className="label" htmlFor="email">Email</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          {error && <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
          {message && <p role="status" className="text-sm text-emerald-700 bg-emerald-50 rounded-lg px-3 py-2">{message}</p>}
          <button type="submit" className="btn-primary w-full" disabled={loading}>{loading ? "Sending..." : "Send reset link"}</button>
        </form>
        <p className="text-sm mt-4"><Link href="/login" className="text-brand-600 font-medium">Back to sign in</Link></p>
      </section>
    </main>
  );
}
