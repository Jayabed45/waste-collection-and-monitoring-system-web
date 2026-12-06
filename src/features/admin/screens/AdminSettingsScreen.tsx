"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import AdminNavigation from "@/features/admin/components/AdminNavigation";
import AdminNotificationBell from "@/features/admin/components/AdminNotificationBell";
import { LineIcon } from "@/components/ui/LineIcon";
import { getAdminProfile, updateAdminProfile, type AdminProfile } from "@/lib/supabase-rest";

export default function AdminSettingsScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  useEffect(() => {
    let active = true;
    getAdminProfile().then((result) => {
      if (!active) return;
      if (!result) router.replace("/admin/login");
      else setProfile(result);
    }).catch(() => router.replace("/admin/login"));
    return () => { active = false; };
  }, [router]);

  if (!profile) return <main className="dashboard-loading"><span className="spinner spinner-dark" /> Loading account settings...</main>;
  return <main className="dashboard-page admin-shell">
    <AdminNavigation profile={profile} pathname="/admin/settings" />
    <section className="dashboard-main">
      <header className="dashboard-topbar"><span className="breadcrumbs">Workspace <span>/</span> Account</span><div className="topbar-right"><span className="live-indicator"><i /> System online</span><AdminNotificationBell /><span className="avatar avatar-small">{profile.full_name.slice(0, 1).toUpperCase() || "A"}</span></div></header>
      <div className="dashboard-content account-settings-content">
        <div className="dashboard-heading-row"><div><div className="auth-eyebrow">ACCOUNT</div><h1>Account settings</h1><p>Manage your administrator details and sign-in security.</p></div></div>
        <div className="account-settings-grid">
          <AccountProfileForm profile={profile} onSaved={setProfile} />
          <aside className="panel account-security-panel">
            <div className="account-security-icon"><LineIcon name="profile" size={19} /></div>
            <h2>Administrator access</h2>
            <p>Your role and access status are controlled by your system administrator.</p>
            <dl><div><dt>Role</dt><dd>Administrator</dd></div><div><dt>Status</dt><dd><span className="status-pill active">{profile.status}</span></dd></div></dl>
            <div className="account-security-note"><LineIcon name="active" size={16} /><span>{profile.must_change_password ? "A password update is required for this account." : "Your administrator access is active and protected."}</span></div>
          </aside>
        </div>
      </div>
    </section>
  </main>;
}

function AccountProfileForm({ profile, onSaved }: { profile: AdminProfile; onSaved: (profile: AdminProfile | null) => void }) {
  const [name, setName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone_number ?? "");
  const [email, setEmail] = useState(profile.email ?? "");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setNotice("");
    if (!name.trim()) { setError("Enter your name."); return; }
    if (password && password.length < 8) { setError("Use at least 8 characters for a new password."); return; }
    setSaving(true);
    try {
      const updated = await updateAdminProfile({ full_name: name, phone_number: phone, email, password: password || undefined });
      onSaved(updated);
      setPassword("");
      setNotice("Your profile has been saved. Confirm an email change from your inbox if prompted.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save your profile."); }
    finally { setSaving(false); }
  }

  return <section className="panel account-editor-panel">
    <div className="panel-heading"><div><h2>Personal information</h2><p>Changes are saved to your account.</p></div><span className="account-profile-avatar">{name.slice(0, 1).toUpperCase() || "A"}</span></div>
    <form className="account-editor-form" onSubmit={(event) => void submit(event)}>
      <div className="account-editor-fields">
        <label>Full name<input autoComplete="name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Phone number<input type="tel" autoComplete="tel" maxLength={32} placeholder="Add a contact number" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
        <label>Email address<input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>New password <small>Leave blank to keep it unchanged</small><input type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      </div>
      {notice && <p className="account-form-message success" role="status">{notice}</p>}
      {error && <p className="account-form-message error" role="alert">{error}</p>}
      <footer className="account-editor-footer"><span>Password changes apply immediately. Email changes may require verification.</span><button className="primary-button" type="submit" disabled={saving}>{saving ? "Saving..." : "Save changes"}</button></footer>
    </form>
  </section>;
}
