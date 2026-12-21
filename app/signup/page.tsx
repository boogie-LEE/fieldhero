"use client";

import { predictablePassword } from "@/lib/new-password";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {playMode} from "@/lib/play-mode";
import { createClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/config";
import { Sparkles } from "lucide-react";

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    full_name: "",
    business_name: "",
    email: "",
    password: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;

    if(form.full_name.trim().length<2||form.business_name.trim().length<2){setError("Enter your full name and business name.");return;}
    if(form.password.trim().length<12){setError("Choose a unique password with at least 12 characters, excluding leading and trailing spaces.");return;}
    if(predictablePassword(form.password,form.email)){
      setError("Choose a less predictable password. Avoid your email address, repeated patterns and common words followed by numbers.");
      return;
    }
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: form.email.trim().toLowerCase(),
        password: form.password,
        options: {
          data: {
            full_name: form.full_name.trim(),
            business_name: form.business_name.trim(),
          },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        },
      });

      if (signUpError) throw signUpError;

      if (data.session) {
        router.replace("/dashboard");
        router.refresh();
        return;
      }

      setMessage(
        "Your account request was accepted. Check your email and confirm your address before signing in. If no email arrives, check your spam folder, then contact FieldHero support."
      );
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="fh-auth min-h-screen grid place-items-center px-5 py-12">
      <div className="w-full max-w-lg">
        <Link href="/" className="flex items-center gap-2 justify-center mb-8">
          <img src="/fieldhero-icon.svg" width={48} height={48} alt=""/>
          <span className="font-bold text-lg">FieldHero</span>
        </Link>
        <section className="card p-6 sm:p-9">
          <h1 className="text-2xl font-bold tracking-tight">Create your business workspace</h1>
          <p className="text-sm text-slate-500 mt-3">
            {playMode?"Create your FieldHero account. Access depends on your workspace permissions.":"Start your private business workspace with a 7-day free trial, all available modules and up to 15 staff. No credit card required."}
          </p>
          <form onSubmit={onSubmit} className="mt-8 space-y-6">
            <div>
              <label className="label" htmlFor="full_name">Your full name</label>
              <input
                id="full_name"
                className="input"
                autoComplete="name"
                required
                maxLength={100}
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="business_name">Business name</label>
              <input
                id="business_name"
                className="input"
                autoComplete="organization"
                required
                minLength={2}
                maxLength={120}
                value={form.business_name}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                placeholder="e.g. Phiri Field Services"
              />
            </div>
            <div>
              <label className="label" htmlFor="email">Business email</label>
              <input
                id="email"
                className="input"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input
                id="password"
                className="input"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <p className="text-xs text-slate-500 mt-1">Use at least 12 characters and a unique password. A password manager can generate one. Never reuse your email password.</p>
            </div>
            {error && <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
            {message && <p role="status" className="text-sm text-emerald-700 bg-emerald-50 rounded-lg px-3 py-2">{message}</p>}
            <p className="text-sm text-slate-600">After registration: confirm your email, add your first customer, then create and schedule a job. Use fictional records while testing.</p><p className="text-xs text-slate-500">Read our <Link href="/privacy" className="underline">privacy notice</Link> and <Link href="/terms" className="underline">draft terms</Link> before registering.</p><button type="submit" className="btn-primary w-full" disabled={loading}>
              {loading ? "Creating workspace..." : "Create business account"}
            </button>
          </form>
          <p className="text-sm text-slate-500 mt-4 text-center">
            Already have an account? <Link href="/login" className="fh-public-secondary w-full mt-4">Log in</Link>
          </p>
        </section>
        <nav aria-label="Public pages" className="mt-7 flex flex-wrap justify-center gap-x-8 gap-y-4 text-sm text-slate-600"><Link href="/">Home</Link>{!playMode&&<Link href="/pricing">Pricing</Link>}<Link href="/account-deletion">Account deletion</Link><Link href="/privacy">Privacy</Link></nav>
      </div>
    </main>
  );
}
