"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { adminSignOut, type AdminProfile } from "@/lib/supabase-rest";
import { LineIcon, type IconName } from "@/components/ui/LineIcon";
import AdminProfileDialog from "@/features/admin/components/AdminProfileDialog";

const workspaceLinks = [
  { href: "/admin", label: "Dashboard", icon: "dashboard" },
  { href: "/admin/collections", label: "Collections", icon: "collections" },
  { href: "/admin/residents", label: "Residents", icon: "residents" },
  { href: "/admin/reports", label: "Reports", icon: "reports" },
];
const operationsLinks = [
  { href: "/admin/areas", label: "Areas", icon: "areas" },
  { href: "/admin/routes", label: "Routes", icon: "routes" },
  { href: "/admin/schedules", label: "Schedules", icon: "schedules" },
  { href: "/admin/assignments", label: "Assignments", icon: "assignments" },
  { href: "/admin/trucks", label: "Trucks", icon: "truck" },
  { href: "/admin/collectors", label: "Collectors", icon: "residents" },
];

export default function AdminNavigation({ profile, pathname }: { profile: AdminProfile | null; pathname: string }) {
  const router = useRouter();
  const [profileOpen, setProfileOpen] = useState(false);
  const [nameOverride, setNameOverride] = useState("");
  const displayName = nameOverride || profile?.full_name || "Administrator";
  const signOut = () => { setProfileOpen(false); adminSignOut(); router.replace("/admin/login"); };
  return <aside className="sidebar">
    <Link className="sidebar-brand" href="/admin" aria-label="Dashboard"><span className="brand-mark"><Image src="/Img/2.png" alt="" width={36} height={36} /></span><span><strong>Waste Collection</strong><small>Operations portal</small></span></Link>
    <nav aria-label="Administrator workspace">
      <div className="sidebar-section-label">WORKSPACE</div>
      <div className="sidebar-links">{workspaceLinks.map((item) => {
        const selected = item.href === "/admin" ? pathname === "/admin" : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return <Link className={`sidebar-item${selected ? " active" : ""}`} href={item.href} key={item.href} aria-current={selected ? "page" : undefined}><LineIcon name={item.icon as IconName} size={17} />{item.label}</Link>;
      })}</div>
      <div className="sidebar-section-label sidebar-section-spaced">OPERATIONS</div>
      <div className="sidebar-links">{operationsLinks.map((item) => {
        const selected = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return <Link className={`sidebar-item${selected ? " active" : ""}`} href={item.href} key={item.href} aria-current={selected ? "page" : undefined}><LineIcon name={item.icon as IconName} size={17} />{item.label}</Link>;
      })}</div>
    </nav>
    <div className="sidebar-footnote">Waste Collection<br />and Monitoring System</div>
    <div className="sidebar-account">
      <button className="profile-mini profile-trigger" type="button" aria-haspopup="dialog" aria-expanded={profileOpen} onClick={() => setProfileOpen(true)}>
        <span className="avatar">{displayName.slice(0, 1).toUpperCase() || "A"}</span><span><strong>{displayName}</strong><small>Administrator</small></span><svg className={`profile-chevron${profileOpen ? " open" : ""}`} viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      </button>
      <button className="sidebar-signout" type="button" onClick={signOut}><LineIcon name="logout" size={17} /> Sign out</button>
      {profileOpen && <AdminProfileDialog profile={profile ? { ...profile, full_name: displayName } : profile} onClose={() => setProfileOpen(false)} onSaved={(updated) => setNameOverride(updated?.full_name ?? "")} />}
    </div>
  </aside>;
}
