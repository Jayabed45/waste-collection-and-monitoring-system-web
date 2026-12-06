"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LineIcon } from "@/components/ui/LineIcon";
import AdminToast from "@/features/admin/components/AdminToast";
import {
  getAdminNotifications,
  getAdminProfile,
  markAdminNotificationRead,
  subscribeAdminNotifications,
  type AdminNotification,
} from "@/lib/supabase-rest";

function notificationPath(type: string) {
  if (type === "account_registration_request") return "/admin/residents";
  if (type.startsWith("admin_") || type === "admin_stop_outcome") return "/admin/collections";
  return "/admin";
}

function formatNotificationTime(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Just now";
  return new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }).format(date);
}

export default function AdminNotificationBell() {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const seenIds = useRef<Set<string> | null>(null);
  const [items, setItems] = useState<AdminNotification[]>([]);
  const [registrationToast, setRegistrationToast] = useState<{ id: string; message: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const unreadCount = items.filter((item) => !item.is_read).length;

  const reload = useCallback(async () => {
    try {
      const next = await getAdminNotifications();
      if (seenIds.current) {
        const newRequest = next.find((item) => item.type === "account_registration_request" && !seenIds.current?.has(item.id));
        if (newRequest) setRegistrationToast({ id: newRequest.id, message: newRequest.message });
      }
      seenIds.current = new Set(next.map((item) => item.id));
      setItems(next);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    let dispose: (() => void) | undefined;
    const refresh = () => { if (document.visibilityState === "visible") void reload(); };
    void (async () => {
      try {
        const profile = await getAdminProfile();
        if (!profile) { router.replace("/admin/login"); return; }
        await reload();
        dispose = await subscribeAdminNotifications(profile.id, () => { if (mounted) void reload(); }, (status) => {
          if (mounted) setLive(status === "SUBSCRIBED");
        });
      } catch (cause) {
        if (mounted) {
          setError(cause instanceof Error ? cause.message : "Live notifications are unavailable.");
          setLoading(false);
        }
      }
    })();
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      dispose?.();
    };
  }, [reload, router]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function markRead(item: AdminNotification) {
    if (!item.is_read) {
      setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, is_read: true } : entry));
      try { await markAdminNotificationRead(item.id); }
      catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not mark notification as read.");
        void reload();
      }
    }
    setOpen(false);
    router.push(notificationPath(item.type));
  }

  async function markAllRead() {
    setBusy(true);
    const unread = items.filter((item) => !item.is_read);
    try {
      await Promise.all(unread.map((item) => markAdminNotificationRead(item.id)));
      setItems((current) => current.map((item) => ({ ...item, is_read: true })));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not mark all notifications as read.");
      void reload();
    } finally { setBusy(false); }
  }

  return <div className="admin-notifications" ref={root}>
    {registrationToast && <AdminToast key={registrationToast.id} message={registrationToast.message} kind="success" onDismiss={() => setRegistrationToast(null)} />}
    <button className="notification-bell" type="button" aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      <LineIcon name="bell" size={18} />
      {unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? "99+" : unreadCount}</span>}
    </button>
    {open && <section className="notification-popover" role="dialog" aria-label="Administrator notifications">
      <header className="notification-popover-header"><div><strong>Notifications</strong><small><i className={live ? "connected" : ""} />{live ? "Live updates on" : "Connecting to live updates…"}</small></div><button type="button" className="notification-refresh" onClick={() => void reload()} aria-label="Refresh notifications"><LineIcon name="refresh" size={15} /></button></header>
      <div className="notification-toolbar"><span>{items.length} {items.length === 1 ? "update" : "updates"}</span>{unreadCount > 0 && <button type="button" onClick={() => void markAllRead()} disabled={busy}>{busy ? "Saving…" : "Mark all read"}</button>}</div>
      {error && <p className="notification-error" role="alert">{error}</p>}
      <div className="notification-list" aria-live="polite">
        {loading && items.length === 0 ? <div className="notification-empty">Loading notifications…</div> : items.length === 0 ? <div className="notification-empty"><strong>You’re all caught up</strong><span>New resident requests and collection activity will appear here.</span></div> : items.map((item) => <button type="button" className={`notification-item${item.is_read ? "" : " unread"}`} key={item.id} onClick={() => void markRead(item)}><span className="notification-item-heading">{!item.is_read && <i />}{item.title}</span><span className="notification-item-message">{item.message}</span><time dateTime={item.created_at}>{formatNotificationTime(item.created_at)}</time></button>)}
      </div>
    </section>}
  </div>;
}
