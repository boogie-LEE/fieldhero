"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {playMode} from "@/lib/play-mode";
import { createClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/config";
import { Fingerprint } from "lucide-react";

// Only a card number can cross to the fixed beta site. Credentials stay on the site that verifies them.
function testerNumber(address: string) {
  return /^pilot(0[1-9]|1[0-9]|20)@fieldhero\.example$/.exec(address)?.[1];
}

function isPilotAddress(address: string) {
  return /^pilot[^@]*@fieldhero\.example$/.test(address);
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const address = email.trim().toLowerCase();
  const pilot = isPilotAddress(address);
  const tester = testerNumber(address);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;

    // Some password managers fill the DOM without dispatching a React change event.
    const submitted = (emailInput.current?.value ?? email).trim().toLowerCase();
    if (isPilotAddress(submitted)) {
      setEmail(submitted);
      setError("");
      const number = testerNumber(submitted);
      if (number && !playMode) {
        window.location.assign("https://fieldhero-pilot-14d.vercel.app/login#tester=T" + number);
      }
      return;
    }
    if (pilot || !passwordInput.current?.value) {
      setEmail(submitted);
      setError("Enter your password to sign in.");
      return;
    }
    const password = passwordInput.current.value;
    setLoading(true);
    setError("");

    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: submitted,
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
                ref={emailInput}
                className="input"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError(""); }}
              />
            </div>
            {pilot ? (
              <p role="status" className="text-sm leading-6">
                {!tester
                  ? "Check the tester email on your card, including the two digits."
                  : playMode
                    ? "Open the private beta link on your tester card to sign in."
                    : `Tester T${tester} uses the private beta. Your email will be filled in there. Enter your temporary password on the next page.`}
              </p>
            ) : (
              <div>
                <label className="label" htmlFor="password">Password</label>
                <input
                  id="password"
                  ref={passwordInput}
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            {(!pilot || (tester && !playMode)) && (
              <button type="submit" className="btn-primary w-full" disabled={loading}>
                {loading ? "Signing in..." : pilot ? "Continue to private beta" : "Sign in"}
              </button>
            )}
          </form>
          {!pilot && (
            <>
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
            </>
          )}
        </section>
        <nav aria-label="Public pages" className="mt-7 flex flex-wrap justify-center gap-x-8 gap-y-4 text-sm text-slate-600"><Link href="/">Home</Link>{!playMode&&<Link href="/pricing">Pricing</Link>}<Link href="/account-deletion">Account deletion</Link><Link href="/privacy">Privacy</Link></nav>
      </div>
    </main>
  );
}
