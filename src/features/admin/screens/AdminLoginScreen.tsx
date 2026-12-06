"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import AdminToast from "@/features/admin/components/AdminToast";
import { adminSignIn, getAdminProfile } from "@/lib/supabase-rest";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let mounted = true;
    getAdminProfile().then((profile) => {
      if (mounted && profile) router.replace("/admin");
    }).catch(() => undefined);
    return () => { mounted = false; };
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await adminSignIn(email, password);
      router.replace("/admin");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Could not sign in. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <main className="auth-page admin-auth-page">
      {message && <AdminToast key={message} message={message} kind="error" onDismiss={() => setMessage("")} />}
      <section className="auth-card" aria-labelledby="login-title">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true"><Image src="/Img/2.png" alt="" width={36} height={36} /></span>
          <span><strong>Waste Collection</strong><small>Monitoring System</small></span>
        </div>
        <div className="auth-eyebrow">ADMINISTRATOR PORTAL</div>
        <h1 id="login-title">Welcome back</h1>
        <p className="auth-intro">Sign in with your administrator account to manage collection operations.</p>

        <form className="login-form" onSubmit={submit}>
          <label htmlFor="email">Email address</label>
          <input id="email" name="email" type="email" autoComplete="username" autoCapitalize="none" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@example.com" />

          <div className="password-label-row">
            <label htmlFor="password">Password</label>
            <button className="text-button" type="button" onClick={() => setShowPassword((value) => !value)}>{showPassword ? "Hide" : "Show"}</button>
          </div>
          <input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" />

          <button className="primary-button login-submit" type="submit" disabled={busy}>
            {busy ? <><span className="spinner" /> Signing in…</> : <>Sign in <span aria-hidden="true">→</span></>}
          </button>
        </form>
        <p className="auth-note">Administrator access is managed by your system administrator.</p>
      </section>
      <footer className="auth-footer">Keeping communities clean, one collection at a time.</footer>
    </main>
  );
}
