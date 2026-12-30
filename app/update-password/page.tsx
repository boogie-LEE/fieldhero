"use client";

import { predictablePassword } from "@/lib/new-password";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { getAuthErrorMessage } from "@/lib/supabase/config";

export default function UpdatePasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    setMessage("");

    if (password.trim().length < 12) {
      setError("Your new password must contain at least 12 characters, excluding leading and trailing spaces.");
      return;
    }
    if (predictablePassword(password)) {
      setError("Choose a less predictable password. Avoid repeated patterns and common words followed by numbers.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      const signedOut=await supabase.auth.signOut({scope:"global"});
      if(signedOut.error){setMessage("Password updated. Sign out manually before signing in again.");setLoading(false);return;}
      setMessage("Password updated. Sign in again.");router.replace("/login");router.refresh();
    } catch (err) {
      setError(getAuthErrorMessage(err));
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen grid place-items-center px-5 py-10 bg-gradient-to-b from-brand-50 to-white">
      <section className="card p-6 w-full max-w-sm">
        <h1 className="text-xl font-semibold">Choose a new password</h1>
        <form onSubmit={onSubmit} className="mt-5 space-y-3">
          <label className="label" htmlFor="password">New password</label>
          <input id="password" className="input" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(event) => setPassword(event.target.value)} />
          <label className="label" htmlFor="confirmPassword">Confirm new password</label>
          <input id="confirmPassword" className="input" type="password" autoComplete="new-password" minLength={12} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
          {error && <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
          {message && <p role="status" className="text-sm text-emerald-700 bg-emerald-50 rounded-lg px-3 py-2">{message}</p>}
          <button type="submit" className="btn-primary w-full" disabled={loading}>{loading ? "Updating..." : "Update password"}</button>
        </form>
        <p className="text-sm mt-4"><Link href="/login" className="text-brand-600 font-medium">Back to sign in</Link></p>
      </section>
    </main>
  );
}
