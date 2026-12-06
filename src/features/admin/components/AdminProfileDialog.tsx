"use client";

import { createPortal } from "react-dom";
import { useState, type FormEvent } from "react";
import { LineIcon } from "@/components/ui/LineIcon";
import { updateAdminProfile, type AdminProfile } from "@/lib/supabase-rest";

export default function AdminProfileDialog({ profile, onClose, onSaved }: {
  profile: AdminProfile | null;
  onClose: () => void;
  onSaved: (profile: AdminProfile | null) => void;
}) {
  const [name, setName] = useState(profile?.full_name ?? "");
  const [phone, setPhone] = useState(profile?.phone_number ?? "");
  const [email, setEmail] = useState(profile?.email ?? "");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(""); setError("");
    if (!name.trim()) { setError("Enter your name."); return; }
    if (password && password.length < 8) { setError("Use at least 8 characters for a new password."); return; }
    setSaving(true);
    try {
      const updated = await updateAdminProfile({ full_name: name, phone_number: phone, email, password: password || undefined });
      onSaved(updated);
      setPassword("");
      setNotice("Your profile has been saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your profile.");
    } finally { setSaving(false); }
  }

  return createPortal(<div className="admin-profile-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}>
    <section className="admin-profile-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-profile-title">
      <header className="admin-profile-heading"><div><span className="auth-eyebrow">ADMINISTRATOR ACCOUNT</span><h2 id="admin-profile-title">Your profile</h2><p>Update your details and sign-in credentials.</p></div><button type="button" className="admin-profile-close" aria-label="Close profile" onClick={onClose}><LineIcon name="close" size={17} /></button></header>
      <form onSubmit={(event) => void submit(event)}>
        <div className="admin-profile-fields">
          <label>Full name<input autoFocus required maxLength={120} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Phone number<input type="tel" maxLength={32} autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="Add a contact number" /></label>
          <label>Email address<input required type="email" maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>New password <small>Optional</small><input type="password" minLength={8} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Leave blank to keep your password" /></label>
        </div>
        <div className="admin-profile-access"><span><small>Role</small><strong>Administrator</strong></span><span><small>Account status</small><strong>{profile?.status ?? "Active"}</strong></span></div>
        {notice && <p className="profile-form-success" role="status">{notice} Email changes may need confirmation in your inbox.</p>}
        {error && <p className="profile-form-error" role="alert">{error}</p>}
        <footer className="admin-profile-actions"><button className="secondary-button" type="button" onClick={onClose}>Cancel</button><button className="primary-button" type="submit" disabled={saving}>{saving ? "Saving..." : "Save profile"}</button></footer>
      </form>
    </section>
  </div>, document.body);
}
