"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {playMode} from "@/lib/play-mode";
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
    <main className="fh-auth min-h-screen grid place-items-center px-5 py-12">
      <div className="w-full max-w-lg">
        <Link href="/" className="flex items-center gap-2 justify-center mb-8">
          <img src="/fieldhero-icon.svg" width={48} height={48} alt=""/>
          <span className="font-bold text-lg">FieldHero</span>
        </Link>
        <section className="card p-6 sm:p-9">
          <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
          <p className="text-sm text-slate-500 mt-3">Log in to your workspace.</p>
          <form onSubmit={onSubmit} className="mt-8 space-y-6">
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
          <div className="flex flex-col gap-4 text-center text-sm mt-6 border-t border-slate-200 pt-5">
            <Link href="/forgot-password" className="text-brand-600 font-medium">
              Forgot password?
            </Link>
            <Link href="/signup" className="fh-public-secondary w-full">
              Create account
            </Link>
          </div>
        </section>
        <nav aria-label="Public pages" className="mt-7 flex flex-wrap justify-center gap-x-8 gap-y-4 text-sm text-slate-600"><Link href="/">Home</Link>{!playMode&&<Link href="/pricing">Pricing</Link>}<Link href="/account-deletion">Account deletion</Link><Link href="/privacy">Privacy</Link></nav>
      </div>
    </main>
  );
}
