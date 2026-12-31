"use client";
import {useCopy,LanguagePicker} from "@/components/pilot/Language";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { createClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/config";


export default function LoginPage() {
 const tr=useCopy();
  const router = useRouter();
  const emailInput=useRef<HTMLInputElement>(null);
  const passwordInput=useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show,setShow]=useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // The main site sends only the tester number. Never treat a hint as a session.
  useEffect(() => {
    const match = /^#tester=T(0[1-9]|1[0-9]|20)$/.exec(window.location.hash);
    if (!match) return;
    setEmail((current) => current || `pilot${match[1]}@fieldhero.example`);
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;

    // Password managers can populate the DOM without triggering a React change.
    const address=(emailInput.current?.value??email).trim().toLowerCase();
    const submittedPassword=passwordInput.current?.value??password;
    if(!/^pilot(0[1-9]|1[0-9]|20)@fieldhero\.example$/i.test(address)){setError(tr("Use the email on your private tester card."));emailInput.current?.focus();return;}
    setLoading(true);
    setError("");

    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: address,
        password: submittedPassword.trim(),
      });

      if (signInError) throw signInError;

      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(getAuthErrorMessage(err));
      setLoading(false);
    }
  }

  return (
    <main className="fh-auth min-h-screen grid place-items-center px-5 py-12">
      <div className="w-full max-w-lg">
        <Link href="/login" className="flex items-center gap-2 justify-center mb-8">
          <img src="/fieldhero-icon.svg" width={48} height={48} alt=""/>
          <span className="font-bold text-lg">FieldHero</span>
        </Link>
        <section className="card p-6 sm:p-9">
          <LanguagePicker/><h1 className="text-2xl font-bold tracking-tight">{tr("FieldHero beta")}</h1>
          <p className="text-sm text-slate-500 mt-3">{tr("Sign in with your private tester card. Use sample data only.")}</p>
          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            <div>
              <label className="label" htmlFor="email">{tr("Email")}</label>
              <input
                id="email" ref={emailInput} name="email"
                className="input"
                type="email"
                aria-describedby={error?"login-error":undefined} autoComplete="email" autoCapitalize="none" spellCheck={false} autoCorrect="off"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="password">{tr("Password")}</label>
              <input
                id="password" ref={passwordInput} name="password"
                className="input"
                type={show?"text":"password"} autoCapitalize="none" spellCheck={false} autoCorrect="off"
                aria-describedby={error?"login-error":undefined} autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={show} onChange={e=>setShow(e.target.checked)} />{tr("Show password")}</label>
            {error && (
              <p role="alert" id="login-error" className="break-words text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">
                {tr(error)}
              </p>
            )}
            <button type="submit" className="btn-primary w-full" disabled={loading}>
              {loading ? tr("Signing in...") : tr("Sign in")}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
