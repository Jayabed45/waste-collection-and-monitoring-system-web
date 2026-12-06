"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminNavigation from "@/features/admin/components/AdminNavigation";
import AdminNotificationBell from "@/features/admin/components/AdminNotificationBell";
import AdminToast from "@/features/admin/components/AdminToast";
import AnimatedNumber from "@/features/admin/components/AnimatedNumber";
import AdminMap, { toMapPosition, type AdminMapMarker } from "@/features/admin/components/AdminMap";
import ActivityLineChart from "@/features/admin/components/ActivityLineChart";
import { useAdminLiveUpdates } from "@/features/admin/hooks/useAdminLiveUpdates";
import { LineIcon } from "@/components/ui/LineIcon";
import { getAdminProfile, getDashboardData, type AdminProfile, type AdminSectionRow, type DashboardTotals, type ScheduleRow } from "@/lib/supabase-rest";

const metricIcons = ["schedules", "collections", "active", "reports", "residents"] as const;
const metricTones = ["mint", "blue", "gold", "violet", "mint"] as const;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" }).format(new Date(`${value}T00:00:00+08:00`));
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [totals, setTotals] = useState<DashboardTotals | null>(null);
  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [progress, setProgress] = useState<{ completed: number; inProgress: number; pending: number } | null>(null);
  const [liveTrucks, setLiveTrucks] = useState<AdminSectionRow[]>([]);
  const [collectionLogs, setCollectionLogs] = useState<AdminSectionRow[]>([]);
  const [residences, setResidences] = useState<AdminSectionRow[]>([]);
  const [areas, setAreas] = useState<AdminSectionRow[]>([]);
  const [plannedRoutes, setPlannedRoutes] = useState<[number, number][][]>([]);
  const [traveledRoutes, setTraveledRoutes] = useState<[number, number][][]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const admin = await getAdminProfile();
      if (!admin) {
        router.replace("/admin/login");
        return;
      }
      setProfile(admin);
      const result = await getDashboardData();
      setTotals(result.totals);
      setSchedules(result.schedules);
      setProgress(result.todayProgress);
      setLiveTrucks(result.liveTrucks);
      setCollectionLogs(result.collectionLogs);
      setResidences(result.residences);
      setAreas(result.areas);
      setPlannedRoutes(result.plannedRoutes);
      setTraveledRoutes(result.traveledRoutes);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const live = useAdminLiveUpdates(load);

  if (loading) return <main className="dashboard-loading"><span className="spinner spinner-dark" /> Checking administrator access…</main>;

  const todayPht = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const missedSkipped = collectionLogs.filter((log) => (log.status === "missed" || log.status === "skipped") && log.collected_at && new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(String(log.collected_at))) === todayPht).length;
  const totalScheduled = progress ? progress.completed + progress.inProgress + progress.pending : undefined;
  const metrics = [
    { label: "Scheduled today", value: totalScheduled, icon: metricIcons[0], tone: metricTones[0] },
    { label: "Pending Collections", value: progress?.pending, icon: metricIcons[1], tone: metricTones[1] },
    { label: "Completed Collections", value: progress?.completed, icon: metricIcons[2], tone: metricTones[2] },
    { label: "Missed / Skipped", value: missedSkipped, icon: metricIcons[3], tone: metricTones[3] },
    { label: "Total Residents", value: totals?.residents, icon: metricIcons[4], tone: metricTones[4] },
  ];
  const mapMarkers: AdminMapMarker[] = [
    ...areas.flatMap((area) => {
      const position = toMapPosition(area.center_longitude, area.center_latitude);
      return position ? [{ id: `area-${String(area.id)}`, position, kind: "area" as const, title: `${area.name || "Service area"}${area.city ? ` · ${area.city}` : ""}` }] : [];
    }),
    ...liveTrucks.flatMap((truck) => {
      const position = toMapPosition(truck.longitude, truck.latitude);
      return position
        ? [{ id: `truck-${String(truck.truck_id)}`, position, kind: "truck" as const, title: `${truck.truck_number || "Truck"} · ${truck.collector_name || "Collector"}` }]
        : [];
    }),
    ...residences.flatMap((home) => {
      const position = toMapPosition(home.longitude, home.latitude);
      return position
        ? [{ id: `home-${String(home.id)}`, position, kind: "pickup" as const, title: `${home.resident_name || "Resident"} · ${home.address || "Pickup location"}` }]
        : [];
    }),
  ];

  return (
    <main className="dashboard-page admin-shell">
      {error && <AdminToast key={`error:${error}`} message={error} kind="error" onDismiss={() => setError("")} onRetry={() => void load()} />}
      <AdminNavigation profile={profile} pathname="/admin" />

      <section className="dashboard-main">
        <header className="dashboard-topbar">
          <span className="breadcrumbs">Workspace <span>/</span> Overview</span>
          <div className="topbar-right"><span className="live-indicator"><i /> System online</span><AdminNotificationBell /><span className="avatar avatar-small">{profile?.full_name?.slice(0, 1).toUpperCase() || "A"}</span></div>
        </header>

        <div className="dashboard-content">
          <div className="dashboard-heading-row">
            <div><div className="auth-eyebrow">OPERATIONS OVERVIEW</div><h1>Good day{profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}</h1><p>Here’s what’s happening across your collection service.</p></div>
            <button className="secondary-button" onClick={() => void load()} disabled={loading}><LineIcon name="refresh" size={16} /> <span>Refresh data</span></button>
          </div>

          <div className="metrics-grid dashboard-metrics">
            {metrics.map((metric) => <article className="metric-card" key={metric.label}>
              <div className={`metric-icon ${metric.tone}`}><LineIcon name={metric.icon} size={18} /></div>
              <div className="metric-value"><AnimatedNumber value={metric.value} loading={loading} /></div>
              <div className="metric-label">{metric.label}</div>
            </article>)}
          </div>

          <ActivityLineChart rows={collectionLogs} dateColumn="collected_at" range="all" live={live} title="Collection activity" />

          <section className="panel dashboard-status-panel">
            <div className="panel-heading"><div><h2>Collection Status (Today)</h2><p>Progress across today’s scheduled routes</p></div></div>
            {progress ? <div className="progress-content"><div className="progress-legend"><span><i className="progress-completed" /> Completed <strong>{progress.completed}</strong></span><span><i className="progress-active" /> In progress <strong>{progress.inProgress}</strong></span><span><i className="progress-pending" /> Pending <strong>{progress.pending}</strong></span></div><div className="progress-track" role="img" aria-label={`${progress.completed} completed, ${progress.inProgress} in progress, ${progress.pending} pending`}>{(() => { const total = progress.completed + progress.inProgress + progress.pending || 1; return <><span className="progress-completed" style={{ width: `${progress.completed / total * 100}%` }} /><span className="progress-active" style={{ width: `${progress.inProgress / total * 100}%` }} /><span className="progress-pending" style={{ width: `${progress.pending / total * 100}%` }} /></>; })()}</div></div> : <div className="telemetry-empty">Collection progress is unavailable.</div>}
          </section>

          <section className="panel dashboard-tracking-panel">
            <div className="panel-heading"><div><h2>Live Collection Tracking</h2><p>Blue: planned route · Green: path traveled during this trip</p></div><span className="panel-badge">{liveTrucks.length} active</span></div>
            <div className="dashboard-map"><AdminMap label="Planned routes, traveled paths, active trucks, and registered pickup locations" height={340} markers={mapMarkers} routes={plannedRoutes} traveledRoutes={traveledRoutes} /></div>
            {liveTrucks.length ? <div className="table-scroll"><table><thead><tr><th>Truck</th><th>Collector</th><th>Coordinates</th><th>Updated</th><th>Map</th></tr></thead><tbody>{liveTrucks.map((truck) => <tr key={String(truck.truck_id)}><td>{truck.truck_number} · {truck.plate_number}</td><td>{truck.collector_name}</td><td>{Number(truck.latitude).toFixed(5)}, {Number(truck.longitude).toFixed(5)}</td><td>{new Intl.DateTimeFormat("en-PH", { timeStyle: "short", timeZone: "Asia/Manila" }).format(new Date(String(truck.updated_at)))}</td><td><a className="text-button" href={`https://www.openstreetmap.org/?mlat=${truck.latitude}&mlon=${truck.longitude}#map=16/${truck.latitude}/${truck.longitude}`} target="_blank" rel="noreferrer">Open map</a></td></tr>)}</tbody></table></div> : <div className="telemetry-empty">No active trucks are reporting a location.</div>}
          </section>

          <section className="panel schedule-panel">
            <div className="panel-heading"><div><h2>Upcoming collection schedules</h2><p>Schedules from your service routes</p></div><span className="panel-badge">{schedules.length} shown</span></div>
            {schedules.length ? <div className="schedule-list">
              {schedules.map((schedule) => <article className="schedule-row" key={schedule.id}>
                <div className="schedule-date"><strong>{formatDate(schedule.collection_date)}</strong><span>{schedule.start_time.slice(0, 5)}</span></div>
                <div className="schedule-route"><strong>{schedule.routes?.route_name || "Collection route"}</strong><span>{schedule.routes?.areas?.name || "Service area"}</span></div>
                <span className={`status-pill ${schedule.status}`}>{schedule.status}</span>
              </article>)}
            </div> : <div className="empty-state"><span className="empty-icon"><LineIcon name="empty" size={20} /></span><strong>No scheduled collections yet</strong><span>New schedules will appear here when they are added to your service routes.</span></div>}
          </section>

          <div className="dashboard-footnote">Live information is loaded from the shared waste collection database.</div>
        </div>
      </section>
    </main>
  );
}
