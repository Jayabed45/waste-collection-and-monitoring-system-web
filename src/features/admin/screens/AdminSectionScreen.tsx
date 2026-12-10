"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import AdminNavigation from "@/features/admin/components/AdminNavigation";
import AdminNotificationBell from "@/features/admin/components/AdminNotificationBell";
import AdminToast from "@/features/admin/components/AdminToast";
import AnimatedNumber from "@/features/admin/components/AnimatedNumber";
import AdminMap, { toMapPosition, type AdminMapMarker, type MapMultiPolygon, type MapPosition } from "@/features/admin/components/AdminMap";
import ActivityLineChart from "@/features/admin/components/ActivityLineChart";
import { useAdminLiveUpdates } from "@/features/admin/hooks/useAdminLiveUpdates";
import { LineIcon } from "@/components/ui/LineIcon";
import {
  approveAdminAccount,
  deleteAdminRecord,
  getAdminCollectionOverview,
  getAdminEditorOptions,
  getAdminPendingAccounts,
  getAdminProfile,
  getAdminReportData,
  getAdminResidences,
  getAdminSectionRows,
  inviteCollector,
  removeCollectorAccess,
  saveAdminRecord,
  setCollectorAccess,
  type AdminEditorOptions,
  type AdminProfile,
  type AdminReportData,
  type AdminSectionRow,
} from "@/lib/supabase-rest";

type Field = {
  name: string;
  label: string;
  type?: "text" | "email" | "number" | "date" | "time" | "select" | "textarea";
  required?: boolean;
  placeholder?: string;
  optionsKey?: keyof AdminEditorOptions;
  options?: Array<{ value: string; label: string }>;
  multiple?: boolean;
  help?: string;
};

const sections: Record<string, { title: string; description: string; columns: string[]; fields?: Field[]; createLabel?: string }> = {
  collections: { title: "Collections", description: "Today’s progress, active truck telemetry, and recent stop outcomes.", columns: ["collected_at", "residence_address", "collector_name", "status", "remarks"] },
  residents: { title: "Residents", description: "Pending account approvals and registered pickup locations.", columns: ["full_name", "phone_number", "status", "created_at"] },
  collectors: { title: "Collectors", description: "Invite and manage collector accounts.", columns: ["full_name", "phone_number", "status", "must_change_password", "created_at"], createLabel: "Add collector" },
  trucks: { title: "Trucks", description: "Register vehicles and keep fleet availability up to date.", columns: ["truck_number", "plate_number", "capacity_kg", "status"], createLabel: "Register truck", fields: [
    { name: "truck_number", label: "Truck number", required: true }, { name: "plate_number", label: "Plate number", required: true }, { name: "capacity_kg", label: "Capacity (kg)", type: "number", required: true }, { name: "status", label: "Availability", type: "select", options: [{ value: "available", label: "Available" }, { value: "maintenance", label: "Maintenance" }, { value: "retired", label: "Retired" }] },
  ] },
  areas: { title: "Barangays & service areas", description: "Organize service areas used by routes and resident pickups.", columns: ["name", "city", "province", "locality", "description", "is_active"], createLabel: "Add service area", fields: [
    { name: "name", label: "Barangay / area name", required: true }, { name: "city", label: "City", required: true }, { name: "province", label: "Province / region" }, { name: "locality", label: "Locality" }, { name: "description", label: "Description", type: "textarea" }, { name: "center_latitude", label: "Map center latitude", type: "number", help: "Optional map pin latitude (−90 to 90)." }, { name: "center_longitude", label: "Map center longitude", type: "number", help: "Optional map pin longitude (−180 to 180)." }, { name: "boundary", label: "Boundary GeoJSON (optional)", type: "textarea", help: 'Optional MultiPolygon geometry, e.g. {"type":"MultiPolygon","coordinates":[[[[121,14],[121.01,14],[121.01,14.01],[121,14.01],[121,14]]]]}.' }, { name: "is_active", label: "Status", type: "select", options: [{ value: "true", label: "Active" }, { value: "false", label: "Inactive" }] },
  ] },
  routes: { title: "Routes", description: "Draw and register collection routes on the map.", columns: ["route_name", "area_id", "is_active"], createLabel: "Create route", fields: [
    { name: "route_name", label: "Route name", required: true }, { name: "area_id", label: "Service area", type: "select", required: true, optionsKey: "areas" }, { name: "is_active", label: "Status", type: "select", options: [{ value: "true", label: "Active" }, { value: "false", label: "Inactive" }] },
  ] },
  schedules: { title: "Schedules", description: "Set collection dates, time windows, and routes.", columns: ["collection_date", "start_time", "end_time", "status", "route_id"], createLabel: "Add schedule", fields: [
    { name: "route_id", label: "Route", type: "select", required: true, optionsKey: "routes" }, { name: "collection_date", label: "Collection date", type: "date", required: true }, { name: "start_time", label: "Start time", type: "time", required: true }, { name: "end_time", label: "End time", type: "time", required: true }, { name: "status", label: "Status", type: "select", options: [{ value: "scheduled", label: "Scheduled" }, { value: "cancelled", label: "Cancelled" }, { value: "completed", label: "Completed" }] },
  ] },
  assignments: { title: "Assignments", description: "Dispatch collectors and trucks to scheduled routes.", columns: ["collector_name", "truck_number", "route_name", "collection_date", "start_time", "trip_status", "assigned_at"], createLabel: "Assign route", fields: [
    { name: "collector_id", label: "Collector", type: "select", required: true, optionsKey: "collectors" }, { name: "truck_id", label: "Available truck", type: "select", required: true, optionsKey: "trucks" }, { name: "schedule_ids", label: "Upcoming route schedules", type: "select", required: true, optionsKey: "schedules", multiple: true, help: "Select one or more upcoming schedules. A collector and truck cannot be assigned to the same schedule twice." },
  ] },
  reports: { title: "Collection reports", description: "Review submitted trip outcomes and collection schedules.", columns: ["collected_at", "residence_address", "status", "remarks"] },
};

const statuses = ["pending", "active", "inactive", "suspended"];

function humanize(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function philippinesDay(value: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(value);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function formatValue(key: string, value: AdminSectionRow[string]) {
  if (value === null || value === "") return "—";
  if (typeof value === "boolean") return value ? "Active" : "Inactive";
  if (Array.isArray(value)) return value.join(", ") || "—";
  if (typeof value === "object") return JSON.stringify(value);
  if (key.endsWith("_at")) return new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }).format(new Date(value));
  if (key === "collection_date") return new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" }).format(new Date(`${value}T00:00:00+08:00`));
  if (["start_time", "end_time"].includes(key)) return String(value).slice(0, 5);
  return String(value);
}

function parseGeometry(value: unknown): { type?: string; coordinates?: unknown } | null {
  let parsed = value;
  if (typeof parsed === "string") {
    try { parsed = JSON.parse(parsed); } catch { return null; }
  }
  return parsed && typeof parsed === "object" ? parsed as { type?: string; coordinates?: unknown } : null;
}

function parseMultiPolygons(value: unknown): MapMultiPolygon[] {
  const geometry = parseGeometry(value);
  if (!geometry || !Array.isArray(geometry.coordinates)) return [];
  if (geometry.type === "MultiPolygon") return [geometry.coordinates as MapMultiPolygon];
  if (geometry.type === "Polygon") return [[geometry.coordinates as MapMultiPolygon[number]]];
  return [];
}

function parseLineString(value: unknown): MapPosition[] {
  const geometry = parseGeometry(value);
  if (geometry?.type !== "LineString" || !Array.isArray(geometry.coordinates)) return [];
  return geometry.coordinates.flatMap((point) => Array.isArray(point) && point.length >= 2 ? [toMapPosition(point[0], point[1])].filter((value): value is MapPosition => value !== null) : []);
}

function boundaryGeometry(points: MapPosition[]) {
  const ring = points.length > 2 && (points[0][0] !== points[points.length - 1][0] || points[0][1] !== points[points.length - 1][1]) ? [...points, points[0]] : points;
  return JSON.stringify({ type: "MultiPolygon", coordinates: ring.length >= 4 ? [[ring]] : [] });
}

function routeGeometry(points: MapPosition[]) {
  return JSON.stringify({ type: "LineString", coordinates: points });
}

function serviceAreaPosition(area: AdminSectionRow): MapPosition | null {
  const savedPin = toMapPosition(area.center_longitude, area.center_latitude);
  if (savedPin) return savedPin;
  const ring = parseMultiPolygons(area.boundary)[0]?.[0]?.[0];
  if (!ring?.length) return null;
  const longitude = ring.reduce((sum, point) => sum + point[0], 0) / ring.length;
  const latitude = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
  return toMapPosition(longitude, latitude);
}

function rowValue(row: AdminSectionRow, name: string, options: AdminEditorOptions | null) {
  const value = row[name];
  const lookup: Partial<Record<string, keyof AdminEditorOptions>> = { area_id: "areas", route_id: "routes", schedule_id: "schedules", collector_id: "collectors", truck_id: "trucks" };
  const source = lookup[name];
  if (source && options) return options[source].find((item) => item.id === String(value))?.label ?? String(value ?? "—");
  return formatValue(name, value);
}

function fieldValue(row: AdminSectionRow | null, field: Field) {
  if (row) {
    const value = field.name === "schedule_ids" ? row.schedule_id : row[field.name];
    if ((field.name === "route_path" || field.name === "boundary") && typeof value === "object") return value ? JSON.stringify(value, null, 2) : "";
    if (Array.isArray(value)) return value.join(", ");
    if (typeof value === "boolean") return String(value);
    if (value !== null && value !== undefined) return String(value);
  }
  if (field.name === "status") return "available";
  if (field.name === "is_active") return "true";
  return "";
}

function editorChoices(key: keyof AdminEditorOptions, options: AdminEditorOptions | null, selectedId: string) {
  const choices = options?.[key] ?? [];
  const today = philippinesDay(new Date());
  return choices.filter((choice) => {
    if (selectedId.split(",").includes(choice.id)) return true;
    if (key === "areas" || key === "routes") return choice.status === "active";
    if (key === "collectors") return choice.status === "active";
    if (key === "trucks") return choice.status === "available";
    if (key === "schedules") return choice.status === "scheduled" && choice.label.slice(0, 10) >= today;
    return true;
  });
}

export default function AdminSectionPage({ section }: { section: string }) {
  const router = useRouter();
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [rows, setRows] = useState<AdminSectionRow[]>([]);
  const [residences, setResidences] = useState<AdminSectionRow[]>([]);
  const [serviceAreas, setServiceAreas] = useState<AdminSectionRow[]>([]);
  const [pendingAccounts, setPendingAccounts] = useState<AdminSectionRow[]>([]);
  const [options, setOptions] = useState<AdminEditorOptions | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<AdminSectionRow | null | undefined>(undefined);
  const [values, setValues] = useState<Record<string, string>>({});
  const [mapMode, setMapMode] = useState<"pin" | "boundary" | "route">("pin");
  const [mapDraft, setMapDraft] = useState<MapPosition[]>([]);
  const [busy, setBusy] = useState(false);
  const [range, setRange] = useState("today");
  const [reportTab, setReportTab] = useState("completed");
  const [reportData, setReportData] = useState<AdminReportData | null>(null);
  const [collectorName, setCollectorName] = useState("");
  const [collectorEmail, setCollectorEmail] = useState("");
  const [collectorPassword, setCollectorPassword] = useState("");
  const config = sections[section];

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const admin = await getAdminProfile();
      if (!admin) { router.replace("/admin/login"); return; }
      setProfile(admin);
      if (!config) throw new Error("That administrator section is not available.");
      if (section === "collections") {
        const overview = await getAdminCollectionOverview();
        setRows(overview.collectionLogs);
      } else if (section === "reports") {
        setReportData(await getAdminReportData());
      } else if (section === "residents") {
        const [accounts, homes, pending, areas] = await Promise.all([getAdminSectionRows(section), getAdminResidences(), getAdminPendingAccounts(), getAdminSectionRows("areas")]);
        setRows(accounts);
        setResidences(homes);
        setPendingAccounts(pending);
        setServiceAreas(areas);
      } else if (section === "assignments") {
        const [assignments, homes, areas] = await Promise.all([getAdminSectionRows(section), getAdminResidences(), getAdminSectionRows("areas")]);
        setRows(assignments);
        setResidences(homes);
        setServiceAreas(areas);
      } else if (section === "routes") {
        const [routes, areas] = await Promise.all([getAdminSectionRows(section), getAdminSectionRows("areas")]);
        setRows(routes);
        setServiceAreas(areas);
      } else {
        setRows(await getAdminSectionRows(section));
      }
      if (["routes", "schedules", "assignments"].includes(section)) setOptions(await getAdminEditorOptions());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load this section.");
    } finally {
      setLoading(false);
    }
  }, [router, section, config]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const live = useAdminLiveUpdates(load, section === "reports");

  const reportRows = reportData ? reportData[reportTab === "completed" ? "completedTrips" : reportTab === "missed" ? "missedLogs" : "pendingSchedules"] : [];
  const reportColumns = reportTab === "completed"
    ? ["started_at", "collector_name", "truck_number", "route_name", "area_name", "collected_count", "missed_count", "skipped_count"]
    : reportTab === "missed"
      ? ["collected_at", "residence_address", "status", "collector_name", "route_name", "area_name", "remarks"]
      : ["collection_date", "start_time", "end_time", "route_name", "area_name", "collector_name"];
  const reportDateColumn = reportTab === "completed" ? "started_at" : reportTab === "missed" ? "collected_at" : "collection_date";
  const reportBaseRows = section === "reports" ? reportRows : rows;
  const visibleRows = useMemo(() => {
    let result = reportBaseRows;
    if (section === "reports") {
      const today = philippinesDay(new Date());
      const [year, month, dayNumber] = today.split("-").map(Number);
      const start = range === "all" ? "0000-01-01" : new Date(Date.UTC(year, month - 1, dayNumber - (range === "today" ? 0 : 6))).toISOString().slice(0, 10);
      result = result.filter((row) => {
        const value = row[reportDateColumn];
        const day = value ? (reportDateColumn === "collection_date" ? String(value).slice(0, 10) : philippinesDay(new Date(String(value)))) : "";
        return range === "all" || (day >= start && day <= today);
      });
    }
    const needle = search.trim().toLowerCase();
    if (!needle) return result;
    return result.filter((row) => Object.values(row).some((value) => String(value ?? "").toLowerCase().includes(needle)));
  }, [reportBaseRows, search, section, range, reportDateColumn]);

  async function openEditor(row: AdminSectionRow | null = null) {
    setError(""); setNotice(""); setBusy(true);
    try {
      const available = await getAdminEditorOptions();
      setOptions(available);
      const fields = config?.fields ?? [];
      setValues(Object.fromEntries(fields.map((field) => [field.name, fieldValue(row, field)])));
      setMapMode("pin");
      setMapDraft([]);
      setEditing(row);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load form options.");
    } finally { setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    setBusy(true); setError(""); setNotice("");
    try {
      if (section === "collectors" && editing === null) {
        const result = await inviteCollector({ fullName: collectorName, email: collectorEmail, password: collectorPassword || undefined });
        const delivery = result.emailSent ? "Credentials sent by email." : `Email was not sent${result.emailError ? `: ${result.emailError}` : "."}`;
        setEditing(undefined); setCollectorName(""); setCollectorEmail(""); setCollectorPassword("");
        setNotice(`Collector account created for ${result.email}. Temporary password: ${result.temporaryPassword}. ${delivery}`);
      } else {
        if (section === "areas" && mapMode === "boundary" && mapDraft.length < 3) throw new Error("Place at least three boundary points on the map, or switch back to pin placement.");
        if (section === "routes" && mapMode === "route" && mapDraft.length === 1) throw new Error("Place at least two route points on the map, or clear the unfinished route path.");
        if (section === "assignments" && !(values.schedule_ids ?? "").split(",").filter(Boolean).length) throw new Error("Select at least one upcoming route schedule.");
        if (section === "assignments" && !editing && (values.schedule_ids ?? "").split(",").filter(Boolean).length > 1 && !window.confirm("This will assign the selected collector and truck to every selected schedule. Continue?")) return;
        await saveAdminRecord(section, editing?.id ? String(editing.id) : null, values, profile.id);
        setEditing(undefined);
        setNotice(`${config?.title ?? "Record"} ${editing ? "updated" : "created"}.`);
      }
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this record.");
    } finally { setBusy(false); }
  }

  async function deleteRow(row: AdminSectionRow) {
    const id = String(row.id ?? "");
    if (!id || !window.confirm(`Delete this ${config?.title.toLowerCase() ?? "record"}? This action cannot be undone.`)) return;
    setBusy(true); setError(""); setNotice("");
    try { await deleteAdminRecord(section, id); setNotice("Record deleted."); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not delete this record."); }
    finally { setBusy(false); }
  }

  async function changeCollectorStatus(row: AdminSectionRow, status: string) {
    setBusy(true); setError(""); setNotice("");
    try { await setCollectorAccess(String(row.id), status); setNotice(`Collector access set to ${status}.`); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update collector access."); }
    finally { setBusy(false); }
  }

  async function demoteCollector(row: AdminSectionRow) {
    if (!window.confirm("Remove this collector from the collector roster? Their account will be changed to an inactive resident account.")) return;
    setBusy(true); setError(""); setNotice("");
    try { await removeCollectorAccess(String(row.id)); setNotice("Collector removed from the roster."); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not remove this collector."); }
    finally { setBusy(false); }
  }

  async function approve(row: AdminSectionRow) {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await approveAdminAccount(String(row.id), "resident");
      setNotice(result.emailSent ? "Resident account approved; approval email sent." : "Resident account approved. Email was not sent.");
      if (result.emailError) setNotice((current) => `${current} Email delivery failed: ${result.emailError}`);
      if (result.notificationCreated !== true) setNotice((current) => `${current} In-app notification was not confirmed: ${result.notificationError || "Deploy the updated manage-users Edge Function."}`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not approve this account."); }
    finally { setBusy(false); }
  }

  function addMapPoint(position: MapPosition) {
    if (section === "areas" && mapMode === "pin") {
      setValues((current) => ({ ...current, center_longitude: position[0].toFixed(6), center_latitude: position[1].toFixed(6) }));
      return;
    }
    const next = [...mapDraft, position];
    setMapDraft(next);
    if (section === "areas" && mapMode === "boundary" && next.length >= 3) setValues((current) => ({ ...current, boundary: boundaryGeometry(next) }));
    if (section === "routes" && mapMode === "route" && next.length >= 2) setValues((current) => ({ ...current, route_path: routeGeometry(next) }));
  }

  function undoMapPoint() {
    const next = mapDraft.slice(0, -1);
    setMapDraft(next);
    if (section === "areas" && mapMode === "boundary") setValues((current) => ({ ...current, boundary: next.length >= 3 ? boundaryGeometry(next) : "" }));
    if (section === "routes" && mapMode === "route") setValues((current) => ({ ...current, route_path: next.length >= 2 ? routeGeometry(next) : "" }));
  }

  const heading = config?.title ?? "Workspace";
  const description = config?.description ?? "Review system information.";
  const canEdit = Boolean(config?.fields);
  const displayColumns = section === "reports" ? reportColumns : config?.columns ?? [];

  return <main className="dashboard-page admin-shell">
    {(error || notice) && <AdminToast key={`${error ? "error" : "notice"}:${error || notice}`} message={error || notice} kind={error ? "error" : /failed|could not|unavailable|not sent/i.test(notice) ? "warning" : "success"} onDismiss={() => { setError(""); setNotice(""); }} />}
    <AdminNavigation profile={profile} pathname={`/admin/${section}`} />
    <section className="dashboard-main">
      <header className="dashboard-topbar"><span className="breadcrumbs">Workspace <span>/</span> {heading}</span><div className="topbar-right"><span className="live-indicator"><i /> System online</span><AdminNotificationBell /><span className="avatar avatar-small">{profile?.full_name?.slice(0, 1).toUpperCase() || "A"}</span></div></header>
      <div className="dashboard-content">
        <div className="dashboard-heading-row"><div><div className="auth-eyebrow">ADMINISTRATION</div><h1>{heading}</h1><p>{description}</p></div><div className="heading-actions"><button className="secondary-button" onClick={() => void load()} disabled={loading || busy}><LineIcon name="refresh" size={16} /> <span>Refresh data</span></button>{(section === "collectors" || canEdit) && <button className="primary-button" onClick={() => section === "collectors" ? (setEditing(null), setNotice(""), setError("")) : void openEditor()} disabled={busy}>+ {config?.createLabel}</button>}</div></div>
        <>
          {section === "collections" && <CollectionSummary loading={loading} />}
          {section === "reports" && <div className="report-controls"><div className="report-tabs" role="tablist" aria-label="Report type">{([{ key: "completed", label: "Completed" }, { key: "missed", label: "Missed / Skipped" }, { key: "pending", label: "Pending" }] as const).map((item) => <button key={item.key} type="button" role="tab" aria-selected={reportTab === item.key} className={`report-tab${reportTab === item.key ? " active" : ""}`} onClick={() => setReportTab(item.key)}>{item.label} ({reportData?.[item.key === "completed" ? "completedTrips" : item.key === "missed" ? "missedLogs" : "pendingSchedules"].length ?? 0})</button>)}</div><label>Period <select value={range} onChange={(event) => setRange(event.target.value)}><option value="today">Today (PHT)</option><option value="seven-days">Last 7 days</option><option value="all">All records</option></select></label><button className="secondary-button" onClick={() => window.print()}>Print / Save as PDF</button></div>}
          {section === "reports" && <ActivityLineChart rows={reportRows} dateColumn={reportDateColumn} range={range} live={live} title={`${humanize(reportTab)} activity`} />}
          {section === "residents" && <section className="panel pending-approvals-panel"><div className="panel-heading"><div><h2>Pending resident approvals</h2><p>Review resident registration requests.</p></div><span className="panel-badge">{pendingAccounts.length} pending</span></div>{pendingAccounts.length ? <div className="pending-account-list">{pendingAccounts.map((account) => <article className="pending-account-row" key={String(account.id)}><div className="pending-account-details"><strong>{account.full_name || "Unnamed user"}</strong><span>{account.phone_number || "No phone number"} · Resident registration</span></div><div className="pending-account-actions"><button className="secondary-button" onClick={() => void approve(account)} disabled={busy}>Approve resident</button></div></article>)}</div> : <div className="telemetry-empty">There are no resident accounts waiting for approval.</div>}</section>}
          {(section === "areas" || section === "routes") && <GeographyPanel section={section} rows={rows} areas={serviceAreas} />}
          <section className="panel data-panel">
            <div className="panel-heading"><div><h2>{section === "residents" ? "Resident accounts" : section === "reports" ? `${humanize(reportTab)} collection report` : section === "collections" ? "Recent stop outcomes" : heading}</h2><p>{loading ? "Loading current records…" : `${visibleRows.length} of ${reportBaseRows.length} records shown`}</p></div><input className="table-search" aria-label={`Search ${heading.toLowerCase()}`} placeholder="Search records" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
            {loading ? <div className="table-loading"><span className="spinner spinner-dark" /> Loading records…</div> : visibleRows.length ? <div className="table-scroll"><table><thead><tr>{displayColumns.map((column) => <th key={column}>{humanize(column)}</th>)}{(canEdit || section === "collectors") && <th>Actions</th>}</tr></thead><tbody>{visibleRows.map((row, index) => <tr key={String(row.id ?? index)}>{displayColumns.map((column) => <td key={column}>{rowValue(row, column, options)}</td>)}{(canEdit || section === "collectors") && <td className="row-actions">
              {canEdit && <><button className="text-button" onClick={() => void openEditor(row)} disabled={busy}>Edit</button>{section !== "schedules" || row.status !== "scheduled" ? <button className="text-button danger-button" onClick={() => void deleteRow(row)} disabled={busy}>Delete</button> : <span className="action-hint">Cancel before deleting</span>}</>}
              {section === "collectors" && <><select aria-label={`Set access for ${String(row.full_name ?? "collector")}`} value={String(row.status ?? "pending")} disabled={busy} onChange={(event) => void changeCollectorStatus(row, event.target.value)}>{statuses.map((status) => <option key={status} value={status}>{humanize(status)}</option>)}</select><button className="text-button danger-button" onClick={() => void demoteCollector(row)} disabled={busy}>Remove</button></>}
            </td>}</tr>)}</tbody></table></div> : <div className="empty-state"><span className="empty-icon"><LineIcon name="empty" size={20} /></span><strong>{reportBaseRows.length ? "No matching records" : "No records to show"}</strong><span>{reportBaseRows.length ? "Try another search term." : "Records will appear here when they are available in the database."}</span></div>}
          </section>
          {section === "residents" && <ResidentsPanel homes={residences} areas={serviceAreas} />}
        </>
      </div>
    </section>

    {editing !== undefined && <div className="admin-modal-backdrop"><section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="editor-title"><div className="admin-modal-heading"><div><div className="auth-eyebrow">ADMINISTRATION</div><h2 id="editor-title">{section === "collectors" ? "Add collector" : `${editing ? "Edit" : "Create"} ${config?.title.toLowerCase()}`}</h2></div><button className="modal-close" type="button" onClick={() => setEditing(undefined)} aria-label="Close">×</button></div>
      {section === "collectors" ? <form className="admin-editor-form" onSubmit={(event) => void submit(event)}><label>Full name<input required value={collectorName} onChange={(event) => setCollectorName(event.target.value)} autoComplete="name" /></label><label>Email address<input required type="email" value={collectorEmail} onChange={(event) => setCollectorEmail(event.target.value)} autoComplete="email" /></label><label>Temporary password (optional)<input type="password" minLength={8} value={collectorPassword} onChange={(event) => setCollectorPassword(event.target.value)} autoComplete="new-password" /><small>Leave blank to let the account service generate a temporary password.</small></label>{error && <p className="form-message" role="alert">{error}</p>}<div className="modal-actions"><button className="secondary-button" type="button" onClick={() => setEditing(undefined)}>Cancel</button><button className="primary-button" type="submit" disabled={busy}>{busy ? "Creating…" : "Create collector"}</button></div></form> : <form className="admin-editor-form" onSubmit={(event) => void submit(event)}>{(section === "areas" || section === "routes") && <RecordMapEditor section={section} values={values} mode={mapMode} draft={mapDraft} setMode={setMapMode} setDraft={setMapDraft} onUndo={undoMapPoint} onPoint={addMapPoint} />}{section === "assignments" && <p style={{ margin: 0 }}>Select a scheduled route, then choose its collector and truck. Nothing is assigned until you confirm.</p>}{(section === "assignments" ? [...(config?.fields ?? [])].sort((a, b) => ["schedule_ids", "collector_id", "truck_id"].indexOf(a.name) - ["schedule_ids", "collector_id", "truck_id"].indexOf(b.name)) : (config?.fields ?? [])).filter((field) => !(section === "routes" && field.name === "route_path")).map((field) => field.multiple && !editing ? <fieldset key={field.name} style={{ minWidth: 0, margin: 0, padding: 12, border: "1px solid #d1d5db" }}><legend>1. Select scheduled routes</legend>{editorChoices(field.optionsKey ?? "schedules", options, values[field.name] ?? "").map((option) => <label key={option.id} style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 10, padding: "12px", marginBottom: 8, border: "1px solid #d1d5db", borderRadius: 6, background: (values[field.name] ?? "").split(",").includes(option.id) ? "#eaf5ed" : "transparent", cursor: "pointer" }}><input type="checkbox" style={{ width: 18, height: 18, minHeight: 0, flexShrink: 0 }} checked={(values[field.name] ?? "").split(",").includes(option.id)} onChange={(event) => { const checked = event.target.checked; setValues((current) => { const selected = new Set((current[field.name] ?? "").split(",").filter(Boolean)); if (checked) selected.add(option.id); else selected.delete(option.id); return { ...current, [field.name]: Array.from(selected).join(",") }; }); }} /><span>{option.label}{option.status ? ` (${option.status})` : ""}</span></label>)}{editorChoices(field.optionsKey ?? "schedules", options, values[field.name] ?? "").length === 0 && <small>No eligible upcoming schedules available.</small>}<small>{(values[field.name] ?? "").split(",").filter(Boolean).length} selected. {field.help}</small></fieldset> : <label key={field.name}>{section === "assignments" ? field.name === "collector_id" ? "2. Choose collector" : field.name === "truck_id" ? "3. Choose available truck" : "1. Select scheduled route" : field.label}{field.type === "textarea" ? <textarea required={field.required} rows={field.name === "route_path" ? 4 : 3} value={values[field.name] ?? ""} placeholder={field.placeholder} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))} /> : field.type === "select" ? <select required={field.required && (!field.multiple || !!editing)} multiple={field.multiple && !editing} value={field.multiple && !editing ? (values[field.name] ?? "").split(",").filter(Boolean) : values[field.name] ?? ""} onChange={(event) => setValues((current) => ({ ...current, [field.name]: field.multiple && !editing ? Array.from(event.target.selectedOptions, (option) => option.value).filter(Boolean).join(",") : event.target.value }))}><option value="" disabled>Choose {field.label.toLowerCase()}</option>{field.options ? field.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>) : editorChoices(field.optionsKey ?? "areas", options, values[field.name] ?? "").map((option) => <option key={option.id} value={option.id}>{option.label}{option.status && option.status !== "active" && option.status !== "available" ? ` (${option.status})` : ""}</option>)}</select> : <input required={field.required} type={field.type ?? "text"} min={field.type === "number" ? "0" : undefined} step={field.type === "number" ? "any" : undefined} value={values[field.name] ?? ""} placeholder={field.placeholder} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))} />}{field.optionsKey && editorChoices(field.optionsKey, options, values[field.name] ?? "").length === 0 && <small>No eligible {field.label.toLowerCase()} available. Check the corresponding administration section.</small>}{field.help && <small>{field.help}</small>}</label>)}{section === "assignments" && (values.schedule_ids ?? "").split(",").filter(Boolean).length > 0 && <details><summary style={{ cursor: "pointer", padding: "10px 0" }}>Preview selected routes on map</summary><AssignmentMapEditor values={values} options={options} residences={residences} areas={serviceAreas} /></details>}{section === "assignments" && <small>{!values.schedule_ids ? "Select at least one schedule to continue." : !values.collector_id ? "Choose a collector to continue." : !values.truck_id ? "Choose a truck to continue." : "Ready to assign the selected collector and truck."}</small>}{error && <p className="form-message" role="alert">{error}</p>}<div className="modal-actions"><button className="secondary-button" type="button" onClick={() => setEditing(undefined)}>Cancel</button><button className="primary-button" type="submit" disabled={busy || (section === "assignments" && (!values.schedule_ids || !values.collector_id || !values.truck_id))}>{busy ? "Saving…" : editing ? "Save changes" : section === "assignments" ? "Confirm assignment" : "Create"}</button></div></form>}
    </section></div>}
  </main>;
}

function AssignmentMapEditor({ values, options, residences, areas }: { values: Record<string, string>; options: AdminEditorOptions | null; residences: AdminSectionRow[]; areas: AdminSectionRow[] }) {
  const selectedIds = new Set((values.schedule_ids ?? "").split(",").filter(Boolean));
  const routeIds = new Set((options?.schedules ?? []).filter((schedule) => selectedIds.has(schedule.id) && schedule.routeId).map((schedule) => schedule.routeId as string));
  const selectedRoutes = (options?.routes ?? []).filter((route) => routeIds.has(route.id));
  const areaIds = new Set(selectedRoutes.flatMap((route) => route.areaId ? [route.areaId] : []));
  const barangays = new Set(selectedRoutes.flatMap((route) => (route.barangays ?? []).map((name) => name.trim().toLowerCase())));
  const stops = residences.flatMap((home) => {
    const position = toMapPosition(home.longitude, home.latitude);
    if (!position) return [];
    const areaMatches = home.area_id && areaIds.has(String(home.area_id));
    const barangay = String(home.barangay ?? "").trim().toLowerCase();
    return areaMatches || (barangay && barangays.has(barangay)) ? [{ home, position }] : [];
  });
  const markers: AdminMapMarker[] = stops.map(({ home, position }) => ({ id: String(home.id), position, kind: "pickup", title: `${home.resident_name || "Resident"} · ${home.address || "Pickup location"}` }));
  for (const area of areas.filter((item) => item.id && areaIds.has(String(item.id)))) {
    const position = toMapPosition(area.center_longitude, area.center_latitude);
    if (position) markers.push({ id: `area-${String(area.id)}`, position, kind: "area", title: `${area.name || "Service area"}${area.city ? ` · ${area.city}` : ""}` });
  }
  const route: MapPosition[] = [];
  const remaining = stops.map((stop) => stop.position);
  if (remaining.length) {
    route.push(remaining.shift() as MapPosition);
    while (remaining.length) {
      const current = route[route.length - 1];
      let nearestIndex = 0, nearestDistance = Number.POSITIVE_INFINITY;
      remaining.forEach((point, index) => {
        const distance = (point[0] - current[0]) ** 2 + (point[1] - current[1]) ** 2;
        if (distance < nearestDistance) { nearestDistance = distance; nearestIndex = index; }
      });
      route.push(remaining.splice(nearestIndex, 1)[0]);
    }
  }
  return <section className="admin-map-editor assignment-map-preview"><div className="panel-heading"><div><h2>Route and pickup preview</h2><p>Select schedules above to see registered pickup points in their service areas.</p></div><span className="panel-badge">{stops.length} stops</span></div><AdminMap label="Selected assignment route and pickup locations" height={260} markers={markers} route={route} /></section>;
}

function RecordMapEditor({ section, values, mode, draft, setMode, setDraft, onUndo, onPoint }: {
  section: "areas" | "routes";
  values: Record<string, string>;
  mode: "pin" | "boundary" | "route";
  draft: MapPosition[];
  setMode: (mode: "pin" | "boundary" | "route") => void;
  setDraft: (points: MapPosition[]) => void;
  onUndo: () => void;
  onPoint: (position: MapPosition) => void;
}) {
  const centerPosition = toMapPosition(values.center_longitude, values.center_latitude);
  const line = parseLineString(values.route_path);
  const markers: AdminMapMarker[] = [];
  if (section === "areas" && centerPosition) markers.push({ id: "area-center", position: centerPosition, kind: "area", title: "Service area pin" });
  const routePoints = section === "routes" ? (mode === "route" ? draft : line) : [];
  routePoints.forEach((position, index) => markers.push({ id: `route-stop-${index}`, position, kind: "pickup", title: `Route stop ${index + 1}` }));
  const outlines = section === "areas" && mode !== "boundary" ? parseMultiPolygons(values.boundary) : [];
  const visibleDraft = mode === "boundary" || mode === "route" ? draft : [];
  return <div className="admin-map-editor">
    <div className="admin-map-editor-toolbar">
      {section === "areas" ? <>
        <button className="map-mode-button" type="button" aria-pressed={mode === "pin"} onClick={() => setMode("pin")}>Place service pin</button>
        <button className="map-mode-button" type="button" aria-pressed={mode === "boundary"} onClick={() => { setDraft([]); setMode("boundary"); }}>Draw service boundary</button>
      </> : <>
        <button className="map-mode-button" type="button" aria-pressed={mode === "route"} onClick={() => { setDraft(line); setMode("route"); }}>Draw / edit route path</button>
        {mode === "route" && <button className="map-mode-button" type="button" aria-pressed={false} onClick={() => { setDraft([]); setMode("pin"); }}>View saved path</button>}
      </>}
      {(mode === "boundary" || mode === "route") && <button className="map-mode-button" type="button" onClick={onUndo} disabled={!draft.length}>Undo last point{draft.length ? ` (${draft.length})` : ""}</button>}
    </div>
    <p>{section === "areas" ? mode === "pin" ? "Double-click the map to place or move the service area pin." : "Double-click at least three boundary corners in order. The shaded polygon is saved with this area." : mode === "route" ? "Double-click along the route to add path points. The route line is saved as GeoJSON." : "Saved route geometry is shown below. Choose Draw / edit route path to update it on the map."}</p>
    <AdminMap
      label={section === "areas" ? "Place service area pin or draw its boundary" : "Preview or draw collection route path"}
      height={270}
      markers={markers}
      route={section === "routes" && mode !== "route" ? line : []}
      outlines={outlines}
      draft={visibleDraft}
      center={centerPosition ?? undefined}
      selectable={section === "areas" ? mode === "pin" || mode === "boundary" : mode === "route"}
      onPoint={onPoint}
    />
  </div>;
}

function GeographyPanel({ section, rows, areas }: { section: "areas" | "routes"; rows: AdminSectionRow[]; areas: AdminSectionRow[] }) {
  if (!rows.length) return null;
  if (section === "areas") {
    const markers: AdminMapMarker[] = rows.flatMap((row) => {
      const position = serviceAreaPosition(row);
      return position
        ? [{ id: String(row.id), position, kind: "area", title: `${row.name || "Service area"}${row.city ? ` · ${row.city}` : ""}` }]
        : [];
    });
    return <section className="panel geography-panel"><div className="panel-heading"><div><h2>Service area locations</h2><p>Saved pins, or the center of each saved boundary</p></div><span className="panel-badge">{markers.length} areas</span></div><div className="dashboard-map"><AdminMap label="Service area locations" height={330} markers={markers} /></div></section>;
  }
  const routes = rows.map((row) => parseLineString(row.route_path)).filter((path) => path.length > 0);
  const markers: AdminMapMarker[] = routes.flatMap((path, routeIndex) => path.map((position, stopIndex) => ({
    id: `route-${routeIndex}-stop-${stopIndex}`, position, kind: "pickup" as const, title: `Route ${routeIndex + 1} · Stop ${stopIndex + 1}`,
  })));
  areas.forEach((area) => {
    const position = serviceAreaPosition(area);
    if (position) markers.push({ id: `area-${String(area.id)}`, position, kind: "area", title: `${area.name || "Service area"}${area.city ? ` · ${area.city}` : ""}` });
  });
  return <section className="panel geography-panel"><div className="panel-heading"><div><h2>Route map</h2><p>Saved route paths across your service area</p></div><span className="panel-badge">{routes.length} paths</span></div><div className="dashboard-map"><AdminMap label="Saved collection route paths" height={330} routes={routes} markers={markers} /></div></section>;
}

function CollectionSummary({ loading }: { loading: boolean }) {
  const [overview, setOverview] = useState<Awaited<ReturnType<typeof getAdminCollectionOverview>> | null>(null);
  const mapMarkers: AdminMapMarker[] = [
    ...(overview?.areas ?? []).flatMap((area) => {
      const position = serviceAreaPosition(area);
      return position
        ? [{ id: `area-${String(area.id)}`, position, kind: "area" as const, title: `${area.name || "Service area"}${area.city ? ` · ${area.city}` : ""}` }]
        : [];
    }),
    ...(overview?.residences ?? []).flatMap((home) => {
      const position = toMapPosition(home.longitude, home.latitude);
      return position
        ? [{ id: `pickup-${String(home.id)}`, position, kind: "pickup" as const, title: `${home.resident_name || "Resident"} · ${home.address || "Registered pickup location"}` }]
        : [];
    }),
    ...(overview?.liveTrucks ?? []).flatMap((truck) => {
      const position = toMapPosition(truck.longitude, truck.latitude);
      return position
        ? [{ id: String(truck.truck_id), position, kind: "truck" as const, title: `${truck.truck_number || "Truck"} · ${truck.collector_name || "Collector"}` }]
        : [];
    }),
  ];
  useEffect(() => {
    if (loading) return;
    let active = true;
    getAdminCollectionOverview().then((data) => { if (active) setOverview(data); }).catch(() => undefined);
    return () => { active = false; };
  }, [loading]);
  const totals = overview?.todayProgress;
  const totalToday = totals ? totals.completed + totals.inProgress + totals.pending : undefined;
  return <>
    <div className="metrics-grid collection-progress">{[
      { label: "Scheduled today", value: totalToday }, { label: "Completed today", value: totals?.completed }, { label: "In progress", value: totals?.inProgress }, { label: "Pending", value: totals?.pending },
    ].map((metric) => <article className="metric-card" key={metric.label}><div className="metric-value"><AnimatedNumber value={metric.value} loading={loading || !totals} /></div><div className="metric-label">{metric.label}</div></article>)}</div>
    <section className="panel telemetry-panel"><div className="panel-heading"><div><h2>Collection operations map</h2><p>Blue: planned route · Green: path traveled during this trip</p></div><span className="panel-badge">{overview?.residences.length ?? 0} pickups · {overview?.liveTrucks.length ?? 0} trucks</span></div><div className="dashboard-map"><AdminMap label="Planned collection route, live traveled path, registered pickup locations, and active collection trucks" height={360} markers={mapMarkers} routes={overview?.plannedRoutes ?? []} traveledRoutes={overview?.traveledRoutes ?? []} /></div>{overview?.liveTrucks.length ? <div className="table-scroll"><table><thead><tr><th>Truck</th><th>Collector</th><th>Coordinates</th><th>Updated</th><th>Map</th></tr></thead><tbody>{overview.liveTrucks.map((truck) => <tr key={String(truck.truck_id)}><td>{truck.truck_number} · {truck.plate_number}</td><td>{truck.collector_name}</td><td>{Number(truck.latitude).toFixed(5)}, {Number(truck.longitude).toFixed(5)}</td><td>{formatValue("updated_at", truck.updated_at)}</td><td><a className="text-button" href={`https://www.openstreetmap.org/?mlat=${truck.latitude}&mlon=${truck.longitude}#map=16/${truck.latitude}/${truck.longitude}`} target="_blank" rel="noreferrer">Open map</a></td></tr>)}</tbody></table></div> : <div className="telemetry-empty">{loading ? "Loading collection locations…" : "No active trucks are reporting a location. Registered pickup locations remain visible on the map."}</div>}</section>
  </>;
}

function ResidentsPanel({ homes, areas }: { homes: AdminSectionRow[]; areas: AdminSectionRow[] }) {
  const mapMarkers: AdminMapMarker[] = areas.flatMap((area) => {
    const position = toMapPosition(area.center_longitude, area.center_latitude);
    return position ? [{ id: `area-${String(area.id)}`, position, kind: "area", title: `${area.name || "Service area"}${area.city ? ` · ${area.city}` : ""}` }] : [];
  });
  mapMarkers.push(...homes.flatMap((home) => {
    const position = toMapPosition(home.longitude, home.latitude);
    return position
      ? [{ id: String(home.id), position, kind: "pickup" as const, title: `${home.resident_name || "Resident"} · ${home.address || "Pickup location"}` }]
      : [];
  }));
  return <section className="panel data-panel resident-locations"><div className="panel-heading"><div><h2>Registered pickup locations</h2><p>{homes.length} residences · area pins and resident pickup points</p></div></div>{homes.length || areas.length ? <><div className="dashboard-map"><AdminMap label="Service area pins and registered resident pickup locations" height={330} markers={mapMarkers} /></div>{homes.length ? <div className="table-scroll"><table><thead><tr><th>Resident</th><th>Address</th><th>Barangay</th><th>City / Region</th><th>Service area</th><th>Map</th></tr></thead><tbody>{homes.map((home) => <tr key={String(home.id)}><td>{home.resident_name}</td><td>{home.address}</td><td>{home.barangay ?? "—"}</td><td>{[home.city, home.region].filter(Boolean).join(", ") || "—"}</td><td>{home.area_name}</td><td><a className="text-button" href={`https://www.openstreetmap.org/?mlat=${home.latitude}&mlon=${home.longitude}#map=16/${home.latitude}/${home.longitude}`} target="_blank" rel="noreferrer">Open map</a></td></tr>)}</tbody></table></div> : <div className="empty-state"><strong>No registered residences</strong><span>Service area pins are shown on the map above.</span></div>}</> : <div className="empty-state"><strong>No registered locations</strong><span>Pickup locations and service area pins will appear here when available.</span></div>}</section>;
}
