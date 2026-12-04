"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/config";
import { Fingerprint, Sparkles } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInError) throw signInError;

      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(getAuthErrorMessage(err));
      setLoading(false);
    }
  }

  async function passkeyLogin() {
    if (loading) return;
    setLoading(true); setError("");
    try {
      if (!window.isSecureContext || !window.PublicKeyCredential) throw new Error("Passkeys are not supported in this browser.");
      const { data, error } = await createClient().auth.signInWithPasskey();
      if (error) throw error;
      if (!data.session) throw new Error("No verified session was returned.");
      router.replace("/dashboard"); router.refresh();
    } catch (err) { setError(getAuthErrorMessage(err)); setLoading(false); }
  }

  return (
    <main className="min-h-screen grid place-items-center px-5 py-10 bg-gradient-to-b from-brand-50 to-white">
      <div className="w-full max-w-sm">
        <Link href="/" className="flex items-center gap-2 justify-center mb-8">
          <div className="w-9 h-9 rounded-lg bg-brand-600 flex items-center justify-center">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <span className="font-bold text-lg">FieldHero</span>
        </Link>
        <section className="card p-6">
          <h1 className="text-xl font-semibold">Welcome back</h1>
          <p className="text-sm text-slate-500 mt-1">Log in to your workspace.</p>
          <form onSubmit={onSubmit} className="mt-5 space-y-3">
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input
                id="email"
                className="input"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input
                id="password"
                className="input"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            <button type="submit" className="btn-primary w-full" disabled={loading}>
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>
          <button type="button" disabled={loading} onClick={passkeyLogin} className="btn-secondary w-full mt-4"><Fingerprint size={20}/> Sign in with passkey</button>
          <p className="text-xs text-slate-500 mt-2">Use a registered passkey with Face ID, fingerprint or device verification.</p>
          <div className="flex justify-between items-center text-sm mt-4">
            <Link href="/forgot-password" className="text-brand-600 font-medium">
              Forgot password?
            </Link>
            <Link href="/signup" className="text-brand-600 font-medium">
              Create account
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
