"use client";

import { createClient } from "@supabase/supabase-js";

export type PortalRole = "admin" | "resident" | "collector";
const sessionKey = (role: PortalRole) => `waste-web-${role}-session`;

type AuthSession = {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user: { id: string; email?: string };
};

export type AdminProfile = {
  id: string;
  full_name: string;
  phone_number?: string | null;
  email?: string;
  role: "admin" | "resident" | "collector";
  status: "pending" | "active" | "inactive" | "suspended";
  must_change_password: boolean;
};

export type DashboardTotals = {
  today: number;
  residents: number;
  routes: number;
  active: number;
};

export type ScheduleRow = {
  id: string;
  collection_date: string;
  start_time: string;
  status: "scheduled" | "cancelled" | "completed";
  routes: { route_name: string; areas: { name: string } | null } | null;
};

export type AdminSectionRow = Record<string, string | number | boolean | string[] | null>;
export type PortalRecord = Record<string, unknown>;
export type AdminNotification = {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
};
export type PortalSnapshot = {
  profile: AdminProfile;
  residence: PortalRecord | null;
  schedules: PortalRecord[];
  assignments: PortalRecord[];
  trips: PortalRecord[];
  logs: PortalRecord[];
  truckLocations: PortalRecord[];
  announcements: PortalRecord[];
  notifications: PortalRecord[];
};

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Add the Supabase URL and publishable key to the web app's .env.local file.");
  return { url, key };
}

async function readError(response: Response) {
  const body = await response.json().catch(() => null) as { msg?: string; message?: string; error_description?: string } | null;
  return body?.msg || body?.message || body?.error_description || `Supabase request failed (${response.status}).`;
}

export async function roleSignIn(role: PortalRole, email: string, password: string): Promise<AdminProfile> {
  const { url, key } = config();
  const authResponse = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  if (!authResponse.ok) throw new Error(await readError(authResponse));

  const auth = await authResponse.json() as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    user: { id: string; email?: string };
  };

  const profileResponse = await fetch(`${url}/rest/v1/profiles?id=eq.${encodeURIComponent(auth.user.id)}&select=id,full_name,role,status,must_change_password`, {
    headers: { apikey: key, Authorization: `Bearer ${auth.access_token}` },
    cache: "no-store",
  });
  if (!profileResponse.ok) throw new Error(await readError(profileResponse));
  const profiles = await profileResponse.json() as AdminProfile[];
  const profile = profiles[0];
  if (!profile) throw new Error("Your account profile could not be found. Contact your system administrator.");
  if (profile.role !== role) throw new Error(`This account does not have ${role} access.`);
  if (profile.status === "pending") throw new Error("Your account is waiting for administrator approval.");
  if (profile.status !== "active") throw new Error("Your account is unavailable. Contact your system administrator.");

  const session: AuthSession = {
    access_token: auth.access_token,
    refresh_token: auth.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + auth.expires_in,
    user: auth.user,
  };
  localStorage.setItem(sessionKey(role), JSON.stringify(session));
  return profile;
}

export const adminSignIn = (email: string, password: string) => roleSignIn("admin", email, password);

function readStoredSession(role: PortalRole): AuthSession | null {
  const value = localStorage.getItem(sessionKey(role));
  if (!value) return null;
  try {
    return JSON.parse(value) as AuthSession;
  } catch {
    localStorage.removeItem(sessionKey(role));
    return null;
  }
}

async function activeSession(role: PortalRole): Promise<AuthSession | null> {
  const session = readStoredSession(role);
  if (!session) return null;
  if (session.expires_at - Math.floor(Date.now() / 1000) > 60) return session;

  const { url, key } = config();
  const response = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  });
  if (!response.ok) {
    localStorage.removeItem(sessionKey(role));
    return null;
  }
  const refreshed = await response.json() as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    user: { id: string; email?: string };
  };
  const next: AuthSession = {
    access_token: refreshed.access_token,
    refresh_token: refreshed.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + refreshed.expires_in,
    user: refreshed.user,
  };
  localStorage.setItem(sessionKey(role), JSON.stringify(next));
  return next;
}

export async function getRoleProfile(role: PortalRole): Promise<AdminProfile | null> {
  const session = await activeSession(role);
  if (!session) return null;
  const { url, key } = config();
  const response = await fetch(`${url}/rest/v1/profiles?id=eq.${encodeURIComponent(session.user.id)}&select=id,full_name,phone_number,role,status,must_change_password`, {
    headers: { apikey: key, Authorization: `Bearer ${session.access_token}` },
    cache: "no-store",
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) localStorage.removeItem(sessionKey(role));
    throw new Error(await readError(response));
  }
  const profiles = await response.json() as AdminProfile[];
  const profile = profiles[0];
  if (!profile || profile.role !== role || profile.status !== "active") {
    localStorage.removeItem(sessionKey(role));
    return null;
  }
  return { ...profile, email: session.user.email };
}

export const getAdminProfile = () => getRoleProfile("admin");

export async function updateAdminProfile(input: { full_name: string; phone_number: string; email: string; password?: string }) {
  const session = await activeSession("admin");
  if (!session) throw new Error("Your administrator session has expired. Sign in again.");
  const { url, key } = config();
  const profileResponse = await fetch(`${url}/rest/v1/profiles?id=eq.${encodeURIComponent(session.user.id)}`, {
    method: "PATCH",
    headers: { apikey: key, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ full_name: input.full_name.trim(), phone_number: input.phone_number.trim() || null }),
  });
  if (!profileResponse.ok) throw new Error(await readError(profileResponse));
  const email = input.email.trim();
  if (email !== (session.user.email ?? "") || input.password) {
    const authResponse = await fetch(`${url}/auth/v1/user`, {
      method: "PUT",
      headers: { apikey: key, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...(email !== (session.user.email ?? "") ? { email } : {}), ...(input.password ? { password: input.password } : {}) }),
    });
    if (!authResponse.ok) throw new Error(`Profile details were saved, but account credentials could not be updated: ${await readError(authResponse)}`);
    const updated = await authResponse.json() as { email?: string };
    if (updated.email && updated.email !== session.user.email) {
      session.user.email = updated.email;
      localStorage.setItem(sessionKey("admin"), JSON.stringify(session));
    }
  }
  return getAdminProfile();
}

export function getAdminNotifications() {
  return adminRequest<AdminNotification[]>("notifications?select=id,title,message,type,is_read,created_at&order=created_at.desc&limit=30");
}

export function markAdminNotificationRead(id: string) {
  return adminRequest<null>(`notifications?id=eq.${encodeURIComponent(id)}&is_read=eq.false`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ is_read: true }),
  });
}

export async function subscribeAdminActivity(onChange: () => void, onStatus?: (status: string) => void) {
  const session = await activeSession("admin");
  if (!session) throw new Error("Your administrator session has expired. Sign in again.");
  const { url, key } = config();
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  client.realtime.setAuth(session.access_token);
  const channel = client.channel(`admin-activity-${session.user.id}`);
  for (const table of ["collection_trips", "collection_logs", "truck_locations", "truck_location_history", "schedules", "assignments", "residences"] as const) {
    channel.on("postgres_changes", { event: "*", schema: "public", table }, onChange);
  }
  channel.subscribe((status) => onStatus?.(status));
  return () => { void client.removeChannel(channel).finally(() => client.realtime.disconnect()); };
}

export async function subscribeAdminNotifications(profileId: string, onChange: () => void, onStatus?: (status: string) => void) {
  const session = await activeSession("admin");
  if (!session || session.user.id !== profileId) throw new Error("Your administrator session has expired. Sign in again.");
  const { url, key } = config();
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  client.realtime.setAuth(session.access_token);
  const channel = client
    .channel(`admin-notifications-${profileId}`)
    .on("postgres_changes", {
      event: "*",
      schema: "public",
      table: "notifications",
      filter: `user_id=eq.${profileId}`,
    }, onChange)
    .subscribe((status) => onStatus?.(status));
  return () => {
    void client.removeChannel(channel).finally(() => client.realtime.disconnect());
  };
}

export async function getDashboardData(): Promise<{
  totals: DashboardTotals;
  schedules: ScheduleRow[];
  todayProgress: AdminCollectionOverview["todayProgress"];
  liveTrucks: AdminSectionRow[];
  areas: AdminSectionRow[];
  residences: AdminSectionRow[];
  plannedRoutes: [number, number][][];
  traveledRoutes: [number, number][][];
  collectionLogs: AdminSectionRow[];
}> {
  const session = await activeSession("admin");
  if (!session) throw new Error("Your session has expired. Sign in again.");
  const { url, key } = config();
  const today = philippinesDateISO();
  const headers = { apikey: key, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" };
  const [totalsResponse, schedulesResponse, operations] = await Promise.all([
    fetch(`${url}/rest/v1/rpc/dashboard_totals`, { method: "POST", headers, body: "{}", cache: "no-store" }),
    fetch(`${url}/rest/v1/schedules?select=id,collection_date,start_time,status,routes(route_name,areas(name))&status=eq.scheduled&collection_date=gte.${today}&order=collection_date.asc&limit=6`, { headers, cache: "no-store" }),
    getAdminCollectionOverview(),
  ]);
  if (!totalsResponse.ok) throw new Error(await readError(totalsResponse));
  if (!schedulesResponse.ok) throw new Error(await readError(schedulesResponse));
  const totalsRows = await totalsResponse.json() as DashboardTotals[];
  const schedules = await schedulesResponse.json() as ScheduleRow[];
  return {
    totals: totalsRows[0] ?? { today: 0, residents: 0, routes: 0, active: 0 },
    schedules,
    todayProgress: operations.todayProgress,
    liveTrucks: operations.liveTrucks,
    areas: operations.areas,
    residences: operations.residences,
    plannedRoutes: operations.plannedRoutes,
    traveledRoutes: operations.traveledRoutes,
    collectionLogs: operations.collectionLogs,
  };
}

const adminSectionQueries: Record<string, { table: string; query: string }> = {
  collections: { table: "collection_logs", query: "select=id,trip_id,residence_id,residence_address,status,remarks,collected_at&order=collected_at.desc&limit=1000" },
  residents: { table: "profiles", query: "select=id,full_name,phone_number,role,status,created_at&role=eq.resident&order=created_at.desc&limit=1000" },
  collectors: { table: "profiles", query: "select=id,full_name,phone_number,status,must_change_password,created_at&role=eq.collector&order=created_at.desc&limit=1000" },
  trucks: { table: "trucks", query: "select=id,truck_number,plate_number,capacity_kg,status&order=truck_number.asc&limit=1000" },
  areas: { table: "areas", query: "select=id,name,city,province,locality,description,is_active,center_latitude,center_longitude,boundary&order=name.asc&limit=1000" },
  routes: { table: "routes", query: "select=id,route_name,area_id,barangays,route_path,is_active&order=route_name.asc&limit=1000" },
  schedules: { table: "schedules", query: "select=id,collection_date,start_time,end_time,status,route_id,waste_type&order=collection_date.desc&limit=1000" },
  assignments: { table: "assignments", query: "select=id,collector_id,truck_id,schedule_id,assigned_by,assigned_at&order=assigned_at.desc&limit=1000" },
  reports: { table: "collection_logs", query: "select=id,trip_id,residence_address,status,remarks,collected_at&order=collected_at.desc&limit=1000" },
};

export async function getAdminSectionRows(section: string): Promise<AdminSectionRow[]> {
  const definition = adminSectionQueries[section];
  if (!definition) throw new Error("That administrator section is not available.");
  const profile = await getAdminProfile();
  if (!profile) throw new Error("Your administrator session has expired. Sign in again.");
  if (section === "assignments") {
    const [assignments, schedules, routes, collectors, trucks, trips] = await Promise.all([
      adminRequest<AdminSectionRow[]>("assignments?select=id,collector_id,truck_id,schedule_id,assigned_by,assigned_at&order=assigned_at.desc&limit=1000"),
      adminRequest<AdminSectionRow[]>("schedules?select=id,route_id,collection_date,start_time,status&limit=1000"),
      adminRequest<AdminSectionRow[]>("routes?select=id,route_name&limit=1000"),
      adminRequest<AdminSectionRow[]>("profiles?select=id,full_name&role=eq.collector&limit=1000"),
      adminRequest<AdminSectionRow[]>("trucks?select=id,truck_number&limit=1000"),
      adminRequest<AdminSectionRow[]>("collection_trips?select=assignment_id,status&limit=1000"),
    ]);
    const scheduleById = new Map(schedules.map((row) => [String(row.id), row]));
    const routeById = new Map(routes.map((row) => [String(row.id), row]));
    const collectorById = new Map(collectors.map((row) => [String(row.id), row]));
    const truckById = new Map(trucks.map((row) => [String(row.id), row]));
    const tripByAssignment = new Map(trips.map((row) => [String(row.assignment_id), row]));
    return assignments.flatMap((assignment) => {
      const schedule = scheduleById.get(String(assignment.schedule_id));
      const trip = tripByAssignment.get(String(assignment.id));
      if (schedule?.status === "completed" || trip?.status === "completed") return [];
      const route = schedule ? routeById.get(String(schedule.route_id)) : null;
      return [{ ...assignment,
        collector_name: collectorById.get(String(assignment.collector_id))?.full_name ?? "Collector",
        truck_number: truckById.get(String(assignment.truck_id))?.truck_number ?? "Truck",
        route_name: route?.route_name ?? "Route",
        collection_date: schedule?.collection_date ?? null,
        start_time: schedule?.start_time ?? null,
        trip_status: trip?.status ?? "Not started",
      }];
    });
  }
  const session = await activeSession("admin");
  if (!session) throw new Error("Your administrator session has expired. Sign in again.");
  const { url, key } = config();
  const rows: AdminSectionRow[] = [];
  for (let offset = 0; offset < 50000; offset += 1000) {
    const response = await fetch(`${url}/rest/v1/${definition.table}?${definition.query}`, {
      headers: { apikey: key, Authorization: `Bearer ${session.access_token}`, Range: `${offset}-${offset + 999}`, "Range-Unit": "items" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(await readError(response));
    const page = await response.json() as AdminSectionRow[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
  return rows;
}

export type AdminChoice = { id: string; label: string; status?: string; areaId?: string; routeId?: string; barangays?: string[] };
export type AdminEditorOptions = { areas: AdminChoice[]; routes: AdminChoice[]; schedules: AdminChoice[]; collectors: AdminChoice[]; trucks: AdminChoice[] };
export type AdminCollectionOverview = {
  todayProgress: { completed: number; inProgress: number; pending: number };
  schedules: AdminSectionRow[];
  liveTrucks: AdminSectionRow[];
  areas: AdminSectionRow[];
  residences: AdminSectionRow[];
  plannedRoutes: [number, number][][];
  traveledRoutes: [number, number][][];
  collectionLogs: AdminSectionRow[];
};
export type AdminReportData = { completedTrips: AdminSectionRow[]; missedLogs: AdminSectionRow[]; pendingSchedules: AdminSectionRow[] };

function philippinesDateISO() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const profile = await getAdminProfile();
  if (!profile) throw new Error("Your administrator session has expired. Sign in again.");
  const session = await activeSession("admin");
  if (!session) throw new Error("Your administrator session has expired. Sign in again.");
  const { url, key } = config();
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(await readError(response));
  if (response.status === 204) return null as T;
  const body = await response.text();
  return (body ? JSON.parse(body) : null) as T;
}

async function adminFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const profile = await getAdminProfile();
  if (!profile) throw new Error("Your administrator session has expired. Sign in again.");
  const session = await activeSession("admin");
  if (!session) throw new Error("Your administrator session has expired. Sign in again.");
  const { url, key } = config();
  const response = await fetch(`${url}/functions/v1/${name}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(await readError(response));
  return await response.json() as T;
}

export async function getAdminEditorOptions(): Promise<AdminEditorOptions> {
  const [areas, routes, schedules, collectors, trucks] = await Promise.all([
    adminRequest<AdminSectionRow[]>("areas?select=id,name,city,province,is_active&order=name.asc&limit=300"),
    adminRequest<AdminSectionRow[]>("routes?select=id,route_name,is_active,area_id,barangays&order=route_name.asc&limit=300"),
    adminRequest<AdminSectionRow[]>("schedules?select=id,route_id,collection_date,start_time,end_time,status&order=collection_date.desc&limit=300"),
    adminRequest<AdminSectionRow[]>("profiles?select=id,full_name,status&role=eq.collector&order=full_name.asc&limit=300"),
    adminRequest<AdminSectionRow[]>("trucks?select=id,truck_number,status&order=truck_number.asc&limit=300"),
  ]);
  const areaOptions = areas.map((row) => ({ id: String(row.id), label: `${row.name}${row.city ? ` · ${row.city}` : ""}`, status: row.is_active ? "active" : "inactive" }));
  const routeById = new Map(routes.map((row) => [String(row.id), String(row.route_name)]));
  return {
    areas: areaOptions,
    routes: routes.map((row) => ({ id: String(row.id), label: String(row.route_name), status: row.is_active ? "active" : "inactive", areaId: row.area_id ? String(row.area_id) : undefined, barangays: Array.isArray(row.barangays) ? row.barangays.map(String) : [] })),
    schedules: schedules.map((row) => ({ id: String(row.id), label: `${row.collection_date} · ${routeById.get(String(row.route_id)) ?? "Route"} · ${String(row.start_time).slice(0, 5)}`, status: row.status === "scheduled" && (String(row.collection_date) < philippinesDateISO() || (String(row.collection_date) === philippinesDateISO() && String(row.end_time).slice(0, 5) <= new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()))) ? "expired" : String(row.status), routeId: String(row.route_id) })),
    collectors: collectors.map((row) => ({ id: String(row.id), label: String(row.full_name || "Collector"), status: String(row.status) })),
    trucks: trucks.map((row) => ({ id: String(row.id), label: String(row.truck_number), status: String(row.status) })),
  };
}

export async function getAdminResidences(): Promise<AdminSectionRow[]> {
  const [residences, profiles, areas] = await Promise.all([
    adminRequest<AdminSectionRow[]>("residences?select=id,resident_id,area_id,address,region,city,barangay,latitude,longitude,created_at&order=created_at.desc&limit=1000"),
    adminRequest<AdminSectionRow[]>("profiles?select=id,full_name,role,status&limit=1000"),
    adminRequest<AdminSectionRow[]>("areas?select=id,name&limit=1000"),
  ]);
  const activeResidents = new Set(profiles.filter((row) => row.role === "resident" && row.status === "active").map((row) => String(row.id)));
  const residentsById = new Map(profiles.map((row) => [String(row.id), String(row.full_name || "Resident")]));
  const areasById = new Map(areas.map((row) => [String(row.id), String(row.name || "Service area")]));
  return residences.filter((row) => activeResidents.has(String(row.resident_id))).map((row) => ({
    ...row,
    resident_name: residentsById.get(String(row.resident_id)) ?? "Resident",
    area_name: row.area_id ? areasById.get(String(row.area_id)) ?? "Service area" : "Unassigned",
  }));
}

export async function getAdminPendingAccounts(): Promise<AdminSectionRow[]> {
  return adminRequest<AdminSectionRow[]>("profiles?select=id,full_name,phone_number,role,status,created_at&role=eq.resident&status=eq.pending&order=created_at.asc&limit=1000");
}

export async function getAdminCollectionOverview(): Promise<AdminCollectionOverview> {
  const today = philippinesDateISO();
  const [schedules, assignments, trips, locations, trucks, profiles, collectionLogs, areas, residences] = await Promise.all([
    adminRequest<AdminSectionRow[]>(`schedules?select=id,collection_date,start_time,end_time,status,route_id,routes(route_name,areas(name))&collection_date=eq.${today}&order=start_time.asc&limit=300`),
    adminRequest<AdminSectionRow[]>("assignments?select=id,schedule_id,collector_id,truck_id&limit=1000"),
    adminRequest<AdminSectionRow[]>("collection_trips?select=id,assignment_id,collector_id,truck_id,status,started_at,ended_at&order=started_at.desc&limit=1000"),
    adminRequest<AdminSectionRow[]>("truck_locations?select=truck_id,trip_id,latitude,longitude,updated_at&order=updated_at.desc&limit=1000"),
    adminRequest<AdminSectionRow[]>("trucks?select=id,truck_number,plate_number&limit=1000"),
    adminRequest<AdminSectionRow[]>("profiles?select=id,full_name,role,status&limit=1000"),
    adminRequest<AdminSectionRow[]>("collection_logs?select=id,trip_id,residence_address,status,remarks,collected_at&order=collected_at.desc&limit=100"),
    adminRequest<AdminSectionRow[]>("areas?select=id,name,city,center_longitude,center_latitude,boundary,is_active&is_active=eq.true&order=name.asc&limit=1000"),
    adminRequest<AdminSectionRow[]>("residences?select=id,resident_id,area_id,address,latitude,longitude&order=created_at.desc&limit=1000"),
  ]);
  const assignmentById = new Map(assignments.map((item) => [String(item.id), item]));
  const tripBySchedule = new Map<string, string>();
  const activeTripIds = new Set<string>();
  for (const trip of trips) {
    const assignment = assignmentById.get(String(trip.assignment_id));
    if (!assignment) continue;
    const scheduleId = String(assignment.schedule_id);
    if (!tripBySchedule.has(scheduleId)) tripBySchedule.set(scheduleId, String(trip.status));
    if (trip.status === "active" || trip.status === "paused") activeTripIds.add(String(trip.id));
  }
  const completedSchedules = new Set<string>();
  const inProgressSchedules = new Set<string>();
  for (const [scheduleId, status] of tripBySchedule) {
    if (status === "completed") completedSchedules.add(scheduleId);
    if (status === "active" || status === "paused") inProgressSchedules.add(scheduleId);
  }
  const todayProgress = {
    completed: schedules.filter((item) => item.status === "completed" || completedSchedules.has(String(item.id))).length,
    inProgress: schedules.filter((item) => item.status === "scheduled" && inProgressSchedules.has(String(item.id))).length,
    pending: schedules.filter((item) => item.status === "scheduled" && !completedSchedules.has(String(item.id)) && !inProgressSchedules.has(String(item.id))).length,
  };
  const truckById = new Map(trucks.map((item) => [String(item.id), item]));
  const profileById = new Map(profiles.map((item) => [String(item.id), item]));
  const tripById = new Map(trips.map((item) => [String(item.id), item]));
  const seenTrucks = new Set<string>();
  const liveTrucks = locations.flatMap((location) => {
    const truckId = String(location.truck_id);
    const tripId = String(location.trip_id);
    if (!activeTripIds.has(tripId) || seenTrucks.has(truckId)) return [];
    seenTrucks.add(truckId);
    const truck = truckById.get(truckId);
    const trip = tripById.get(tripId);
    return [{ ...location, truck_number: truck?.truck_number ?? "Truck", plate_number: truck?.plate_number ?? "", collector_name: profileById.get(String(trip?.collector_id))?.full_name ?? "Collector" }];
  });
  const tripMap = new Map(trips.map((item) => [String(item.id), item]));
  const collectionLogsWithCollector = collectionLogs.map((log) => {
    const trip = tripMap.get(String(log.trip_id));
    return { ...log, collector_name: profileById.get(String(trip?.collector_id))?.full_name ?? "Collector" };
  });
  const activeResidentIds = new Set(profiles.filter((profile) => profile.role === "resident" && profile.status === "active").map((profile) => String(profile.id)));
  const residentNames = new Map(profiles.map((profile) => [String(profile.id), String(profile.full_name || "Resident")]));
  const registeredResidences = residences
    .filter((residence) => activeResidentIds.has(String(residence.resident_id)))
    .map((residence) => ({ ...residence, resident_name: residentNames.get(String(residence.resident_id)) ?? "Resident" }));
  const activeScheduleIds = new Set(Array.from(activeTripIds).flatMap((tripId) => {
    const trip = tripById.get(tripId);
    const assignment = assignments.find((item) => String(item.id) === String(trip?.assignment_id));
    return assignment ? [String(assignment.schedule_id)] : [];
  }));
  const activeSchedules = activeScheduleIds.size
    ? await adminRequest<AdminSectionRow[]>(`schedules?select=id,route_id&id=in.(${Array.from(activeScheduleIds).join(",")})&limit=1000`)
    : [];
  const activeRouteIds = [...new Set(activeSchedules.map((schedule) => String(schedule.route_id)).filter(Boolean))];
  const activeRoutes = activeRouteIds.length
    ? await adminRequest<AdminSectionRow[]>(`routes?select=id,route_path&id=in.(${activeRouteIds.join(",")})&limit=1000`)
    : [];
  const plannedRoutes = activeRoutes
    .map((route) => parseRouteCoordinates(route.route_path))
    .filter((path) => path.length > 1);
  let history: AdminSectionRow[] = [];
  if (activeTripIds.size) {
    try {
      history = await adminRequest<AdminSectionRow[]>(`truck_location_history?select=trip_id,latitude,longitude,recorded_at&trip_id=in.(${Array.from(activeTripIds).join(",")})&order=recorded_at.desc&limit=1000`);
    } catch {
      // Keep current truck positions and planned routes visible until the history migration is applied.
    }
  }
  const traveledByTrip = new Map<string, [number, number][]>();
  for (const fix of history) {
    const longitude = Number(fix.longitude), latitude = Number(fix.latitude);
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) continue;
    const path = traveledByTrip.get(String(fix.trip_id)) ?? [];
    const next: [number, number] = [longitude, latitude];
    const previous = path[path.length - 1];
    if (!previous || previous[0] !== next[0] || previous[1] !== next[1]) path.push(next);
    traveledByTrip.set(String(fix.trip_id), path);
  }
  const traveledRoutes = [...traveledByTrip.values()].map((path) => path.reverse()).filter((path) => path.length > 1);
  return { todayProgress, schedules, liveTrucks, areas, residences: registeredResidences, plannedRoutes, traveledRoutes, collectionLogs: collectionLogsWithCollector };
}

function parseRouteCoordinates(value: unknown): [number, number][] {
  let geometry = value;
  if (typeof geometry === "string") {
    try { geometry = JSON.parse(geometry); } catch { return []; }
  }
  if (!geometry || typeof geometry !== "object" || !("type" in geometry) || !("coordinates" in geometry)) return [];
  const candidate = geometry as { type?: unknown; coordinates?: unknown };
  if (candidate.type !== "LineString" || !Array.isArray(candidate.coordinates)) return [];
  return candidate.coordinates.flatMap((coordinate): [number, number][] => {
    if (!Array.isArray(coordinate) || coordinate.length < 2) return [];
    const longitude = Number(coordinate[0]), latitude = Number(coordinate[1]);
    return Number.isFinite(longitude) && Number.isFinite(latitude) ? [[longitude, latitude]] : [];
  });
}

export async function getAdminReportData(): Promise<AdminReportData> {
  const [schedules, routes, areas, assignments, trips, trucks, profiles, residences, logs] = await Promise.all([
    adminRequest<AdminSectionRow[]>("schedules?select=id,route_id,collection_date,start_time,end_time,status&order=collection_date.desc&limit=1000"),
    adminRequest<AdminSectionRow[]>("routes?select=id,route_name,area_id&limit=1000"),
    adminRequest<AdminSectionRow[]>("areas?select=id,name&limit=1000"),
    adminRequest<AdminSectionRow[]>("assignments?select=id,schedule_id,collector_id,truck_id&limit=1000"),
    adminRequest<AdminSectionRow[]>("collection_trips?select=id,assignment_id,collector_id,truck_id,status,started_at,ended_at&order=started_at.desc&limit=1000"),
    adminRequest<AdminSectionRow[]>("trucks?select=id,truck_number&limit=1000"),
    adminRequest<AdminSectionRow[]>("profiles?select=id,full_name&limit=1000"),
    adminRequest<AdminSectionRow[]>("residences?select=id,address&limit=1000"),
    getAdminSectionRows("reports"),
  ]);
  const routeById = new Map(routes.map((row) => [String(row.id), row]));
  const areaById = new Map(areas.map((row) => [String(row.id), row]));
  const assignmentById = new Map(assignments.map((row) => [String(row.id), row]));
  const truckById = new Map(trucks.map((row) => [String(row.id), row]));
  const profileById = new Map(profiles.map((row) => [String(row.id), row]));
  const residenceById = new Map(residences.map((row) => [String(row.id), row]));
  const scheduleById = new Map(schedules.map((row) => [String(row.id), row]));
  const tripStatusBySchedule = new Map<string, string>();
  const tripById = new Map(trips.map((trip) => [String(trip.id), trip]));
  for (const trip of trips) {
    const assignmentId = String(trip.assignment_id);
    const assignment = assignmentById.get(assignmentId);
    if (!assignment) continue;
    const scheduleId = String(assignment.schedule_id);
    if (!tripStatusBySchedule.has(scheduleId)) tripStatusBySchedule.set(scheduleId, String(trip.status));
  }
  const logsByTrip = new Map<string, AdminSectionRow[]>();
  for (const log of logs) {
    const key = String(log.trip_id);
    logsByTrip.set(key, [...(logsByTrip.get(key) ?? []), log]);
  }
  const completedTrips = trips.filter((trip) => trip.status === "completed").map((trip) => {
    const assignment = assignmentById.get(String(trip.assignment_id));
    const schedule = assignment ? scheduleById.get(String(assignment.schedule_id)) : null;
    const route = schedule ? routeById.get(String(schedule.route_id)) : null;
    const area = route ? areaById.get(String(route.area_id)) : null;
    const outcomes = logsByTrip.get(String(trip.id)) ?? [];
    return {
      id: trip.id,
      started_at: trip.started_at,
      ended_at: trip.ended_at,
      collection_date: schedule?.collection_date ?? "",
      collector_name: profileById.get(String(trip.collector_id))?.full_name ?? "Collector",
      truck_number: truckById.get(String(trip.truck_id))?.truck_number ?? "Truck",
      route_name: route?.route_name ?? "Collection route",
      area_name: area?.name ?? "Service area",
      collected_count: outcomes.filter((log) => log.status === "collected").length,
      missed_count: outcomes.filter((log) => log.status === "missed").length,
      skipped_count: outcomes.filter((log) => log.status === "skipped").length,
    };
  });
  const missedLogs = logs.filter((log) => log.status === "missed" || log.status === "skipped").map((log) => {
    const trip = tripById.get(String(log.trip_id));
    const assignment = trip ? assignmentById.get(String(trip.assignment_id)) : null;
    const schedule = assignment ? scheduleById.get(String(assignment.schedule_id)) : null;
    const route = schedule ? routeById.get(String(schedule.route_id)) : null;
    const area = route ? areaById.get(String(route.area_id)) : null;
    const residence = residenceById.get(String(log.residence_id));
    return { ...log, residence_address: log.residence_address ?? residence?.address ?? "Removed resident location", collector_name: profileById.get(String(trip?.collector_id))?.full_name ?? "Collector", route_name: route?.route_name ?? "Collection route", area_name: area?.name ?? "Service area" };
  });
  const pendingSchedules = schedules.filter((schedule) => schedule.status === "scheduled" && !["active", "paused", "completed"].includes(tripStatusBySchedule.get(String(schedule.id)) ?? "")).map((schedule) => {
    const route = routeById.get(String(schedule.route_id));
    const area = route ? areaById.get(String(route.area_id)) : null;
    const assignment = assignments.find((item) => String(item.schedule_id) === String(schedule.id));
    return { ...schedule, route_name: route?.route_name ?? "Collection route", area_name: area?.name ?? "Service area", collector_name: assignment ? profileById.get(String(assignment.collector_id))?.full_name ?? "Collector" : null };
  });
  return { completedTrips, missedLogs, pendingSchedules };
}

function parseNumber(value: string, label: string) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) throw new Error(`${label} must be a valid non-negative number.`);
  return number;
}

function parseCoordinate(value: string, label: string, limit: number) {
  if (!value.trim()) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < -limit || number > limit) throw new Error(`${label} must be between ${-limit} and ${limit}.`);
  return number;
}

function parseAreaBoundary(value: string) {
  if (!value.trim()) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { throw new Error("Area boundary must be valid GeoJSON JSON."); }
  if (!parsed || typeof parsed !== "object" || (parsed as { type?: unknown }).type !== "MultiPolygon" || !Array.isArray((parsed as { coordinates?: unknown }).coordinates)) {
    throw new Error('Area boundary must be GeoJSON with type "MultiPolygon" and a coordinates array.');
  }
  return parsed;
}

function parseRoutePath(value: string) {
  if (!value.trim()) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { throw new Error("Route path must be valid GeoJSON JSON."); }
  if (!parsed || typeof parsed !== "object" || (parsed as { type?: unknown }).type !== "LineString" || !Array.isArray((parsed as { coordinates?: unknown }).coordinates)) {
    throw new Error('Route path must be a GeoJSON LineString with a "coordinates" array.');
  }
  return parsed;
}

export async function saveAdminRecord(section: string, id: string | null, values: Record<string, string>, actorId: string): Promise<void> {
  const method = id ? "PATCH" : "POST";
  const request = (table: string, payload: Record<string, unknown>) => adminRequest<unknown>(`${table}${id ? `?id=eq.${encodeURIComponent(id)}` : ""}`, { method, headers: { Prefer: "return=representation" }, body: JSON.stringify(payload) });

  if (section === "trucks") {
    const payload = { truck_number: values.truck_number.trim(), plate_number: values.plate_number.trim(), capacity_kg: parseNumber(values.capacity_kg, "Capacity"), ...(id ? { status: values.status } : {}) };
    if (!payload.truck_number || !payload.plate_number || payload.capacity_kg <= 0) throw new Error("Enter a truck number, plate number, and capacity greater than zero.");
    await request("trucks", payload); return;
  }
  if (section === "areas") {
    const latitude = parseCoordinate(values.center_latitude, "Latitude", 90);
    const longitude = parseCoordinate(values.center_longitude, "Longitude", 180);
    if (Boolean(latitude === null) !== Boolean(longitude === null)) throw new Error("Enter both map center coordinates or leave both empty.");
    const boundary = parseAreaBoundary(values.boundary);
    const payload = { name: values.name.trim(), city: values.city.trim() || null, province: values.province.trim() || null, locality: values.locality.trim() || null, description: values.description.trim() || null, is_active: values.is_active === "true", center_latitude: latitude, center_longitude: longitude, boundary, ...(id ? {} : { created_by: actorId }) };
    if (!payload.name || !payload.city) throw new Error("Enter an area name and city or municipality.");
    await request("areas", payload); return;
  }
  if (section === "routes") {
    const payload = { route_name: values.route_name.trim(), area_id: values.area_id, barangays: [], route_path: parseRoutePath(values.route_path), ...(id ? { is_active: values.is_active === "true" } : { created_by: actorId }) };
    await request("routes", payload); return;
  }
  if (section === "schedules") {
    if (!values.route_id || !values.collection_date || !values.start_time || !values.end_time) throw new Error("Choose a route, date, and start and end times.");
    if (values.end_time <= values.start_time) throw new Error("End time must be after start time.");
    const [route] = await adminRequest<Array<{ id: string; area_id: string; is_active: boolean }>>(`routes?select=id,area_id,is_active&id=eq.${encodeURIComponent(values.route_id)}&limit=1`);
    if (!route?.is_active) throw new Error("The selected route is unavailable. Refresh and choose an active route.");
    const [existingSchedules, routes] = await Promise.all([
      adminRequest<Array<{ id: string; route_id: string; status: string; collection_date: string }>>("schedules?select=id,route_id,status,collection_date&status=eq.scheduled&limit=1000"),
      adminRequest<Array<{ id: string; area_id: string }>>("routes?select=id,area_id&limit=1000"),
    ]);
    const routeAreas = new Map(routes.map((item) => [item.id, item.area_id]));
    const conflicts = existingSchedules.find((item) => item.id !== id && item.collection_date === values.collection_date && routeAreas.get(item.route_id) === route.area_id);
    if (conflicts) throw new Error("This service area already has a scheduled collection on that date. Choose another date.");
    const payload = { route_id: values.route_id, collection_date: values.collection_date, start_time: values.start_time, end_time: values.end_time, ...(id ? { status: values.status } : { waste_type: "Unspecified", created_by: actorId }) };
    const saved = await adminRequest<Array<{ id: string }>>(`schedules${id ? `?id=eq.${encodeURIComponent(id)}` : ""}`, { method, headers: { Prefer: "return=representation" }, body: JSON.stringify(payload) });
    if (!id && saved?.[0]?.id) void adminFunction("deliver-resident-notifications", { scheduleId: saved[0].id }).catch((error) => console.warn("Schedule saved, but resident notification delivery could not be started.", error));
    return;
  }
  if (section === "assignments") {
    const scheduleIds = [...new Set((values.schedule_ids ?? "").split(",").map((value) => value.trim()).filter(Boolean))];
    if (id && scheduleIds.length !== 1) throw new Error("Select exactly one schedule when editing an assignment.");
    if (!values.collector_id || !values.truck_id) throw new Error("Select an active collector and an available truck.");
    if (!scheduleIds.length) throw new Error("Select at least one upcoming route schedule.");
    const schedules = await adminRequest<Array<{ id: string; collection_date: string; start_time: string; end_time: string; status: string; route_id: string }>>(`schedules?select=id,collection_date,start_time,end_time,status,route_id&id=in.(${scheduleIds.map(encodeURIComponent).join(",")})`);
    const [collector] = await adminRequest<Array<{ status: string }>>(`profiles?select=status&id=eq.${encodeURIComponent(values.collector_id)}&role=eq.collector&limit=1`);
    const [truck] = await adminRequest<Array<{ status: string }>>(`trucks?select=status&id=eq.${encodeURIComponent(values.truck_id)}&limit=1`);
    if (schedules.length !== scheduleIds.length) throw new Error("One or more selected schedules no longer exist. Refresh and try again.");
    const today = philippinesDateISO();
    const manilaTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
    const unavailableSchedule = schedules.find((schedule) => schedule.status !== "scheduled" || schedule.collection_date < today || (schedule.collection_date === today && schedule.end_time.slice(0, 5) <= manilaTime));
    if (unavailableSchedule) throw new Error("Choose upcoming scheduled collections that have not ended.");
    if (!collector || collector.status !== "active") throw new Error("Choose an active collector.");
    if (!truck || truck.status !== "available") throw new Error("Choose an available truck.");
    const assignments = await adminRequest<Array<{ id: string; schedule_id: string; collector_id: string; truck_id: string }>>("assignments?select=id,schedule_id,collector_id,truck_id&limit=5000");
    const conflict = assignments.find((assignment) => assignment.id !== id && scheduleIds.includes(assignment.schedule_id) && (assignment.collector_id === values.collector_id || assignment.truck_id === values.truck_id));
    if (conflict) throw new Error("The selected collector or truck is already assigned to one of these schedules.");
    const payloads = scheduleIds.map((scheduleId) => ({ collector_id: values.collector_id, truck_id: values.truck_id, schedule_id: scheduleId, assigned_by: actorId }));
    const result = await adminRequest<Array<{ id: string }>>(`assignments${id ? `?id=eq.${encodeURIComponent(id)}` : ""}`, { method, headers: { Prefer: "return=representation" }, body: JSON.stringify(id ? payloads[0] : payloads) });
    if (!result?.length) throw new Error("No assignment was saved. Check administrator permissions and refresh.");
    for (const assignment of result) {
      void adminFunction("deliver-user-notifications", { assignmentId: assignment.id }).catch((error) => console.warn("Assignment saved, but notification delivery could not be started.", error));
    }
    return;
  }
  throw new Error("This section does not support editing.");
}

export async function deleteAdminRecord(section: string, id: string): Promise<void> {
  if (section === "routes") {
    const schedules = await adminRequest<Array<{ id: string }>>(`schedules?select=id&route_id=eq.${encodeURIComponent(id)}&limit=1`);
    if (schedules.length) throw new Error("This route has schedules and collection history. Deactivate it to archive it; its schedules are retained.");
  }
  if (section === "schedules") {
    const rows = await adminRequest<Array<{ status: string }>>(`schedules?select=status&id=eq.${encodeURIComponent(id)}&limit=1`);
    if (rows[0]?.status === "scheduled") throw new Error("Scheduled collections cannot be deleted. Cancel the schedule first.");
  }
  if (section === "assignments") {
    try {
      await adminRequest("rpc/admin_delete_assignment", { method: "POST", body: JSON.stringify({ target_id: id }) });
      return;
    } catch {
      await adminRequest(`assignments?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
      return;
    }
  }
  const tableBySection: Record<string, string> = { trucks: "trucks", areas: "areas", routes: "routes", schedules: "schedules" };
  const table = tableBySection[section];
  if (!table) throw new Error("This section does not support deletion.");
  await adminRequest(`${table}?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function setCollectorAccess(userId: string, status: string): Promise<void> {
  await adminRequest("rpc/set_account_access", { method: "POST", body: JSON.stringify({ target_id: userId, requested_role: "collector", requested_status: status }) });
}

export async function removeCollectorAccess(userId: string): Promise<void> {
  await adminRequest("rpc/set_account_access", { method: "POST", body: JSON.stringify({ target_id: userId, requested_role: "resident", requested_status: "inactive" }) });
}

export async function inviteCollector(input: { fullName: string; email: string; password?: string }): Promise<{ userId: string; email: string; temporaryPassword: string; emailSent: boolean; emailError?: string }> {
  return adminFunction("manage-users", { action: "create-collector", fullName: input.fullName.trim(), email: input.email.trim(), ...(input.password?.trim() ? { password: input.password.trim() } : {}) });
}

export async function approveAdminAccount(userId: string, role: "resident" | "collector" | "admin"): Promise<{ emailSent: boolean; emailError?: string; notificationCreated?: boolean; notificationError?: string }> {
  return adminFunction("manage-users", { action: "approve-account", userId, role });
}

export function adminSignOut() {
  localStorage.removeItem(sessionKey("admin"));
}

export function roleSignOut(role: PortalRole) {
  localStorage.removeItem(sessionKey(role));
}

export async function setCollectorInitialPassword(password: string): Promise<void> {
  const session = await activeSession("collector");
  if (!session) throw new Error("Your session has expired. Sign in again.");
  const { url, key } = config();
  const response = await fetch(`${url}/auth/v1/user`, {
    method: "PUT",
    headers: { apikey: key, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  if (!response.ok) throw new Error(await readError(response));
  const profile = await getRoleProfile("collector");
  if (profile?.must_change_password) throw new Error("Password updated, but the account setup is not complete in the database. Contact an administrator.");
  roleSignOut("collector");
}

export async function getPortalSnapshot(role: Exclude<PortalRole, "admin">): Promise<PortalSnapshot> {
  const profile = await getRoleProfile(role);
  const session = await activeSession(role);
  if (!profile || !session) throw new Error("Your session has expired. Sign in again.");
  const { url, key } = config();
  const headers = { apikey: key, Authorization: `Bearer ${session.access_token}` };
  const select = async (table: string, query: string) => {
    const response = await fetch(`${url}/rest/v1/${table}?${query}`, { headers, cache: "no-store" });
    if (!response.ok) throw new Error(await readError(response));
    return await response.json() as PortalRecord[];
  };

  if (role === "resident") {
    const [residences, schedules, logs, truckLocations, announcements, notifications] = await Promise.all([
      select("residences", `select=id,address,region,city,barangay,latitude,longitude,area_id&resident_id=eq.${encodeURIComponent(profile.id)}&limit=1`),
      select("schedules", "select=id,collection_date,start_time,end_time,status,route_id,routes(route_name)&order=collection_date.asc&limit=100"),
      select("collection_logs", "select=id,status,remarks,collected_at,residence_address&order=collected_at.desc&limit=25"),
      select("truck_locations", "select=truck_id,trip_id,latitude,longitude,speed,updated_at&order=updated_at.desc&limit=25"),
      select("announcements", "select=id,title,content,published_at&is_published=eq.true&order=published_at.desc&limit=5"),
      select("notifications", `select=id,title,message,is_read,created_at&user_id=eq.${encodeURIComponent(profile.id)}&order=created_at.desc&limit=10`),
    ]);
    const residence = residences[0] ?? null;
    return { profile, residence, schedules, assignments: [], trips: [], logs, truckLocations, announcements, notifications };
  }

  const [assignments, schedules, trips, logs, truckLocations, announcements] = await Promise.all([
    select("assignments", `select=id,schedule_id,truck_id,assigned_at&collector_id=eq.${encodeURIComponent(profile.id)}&order=assigned_at.desc&limit=100`),
    select("schedules", "select=id,collection_date,start_time,end_time,status,route_id,routes(route_name,areas(name))&order=collection_date.asc&limit=100"),
    select("collection_trips", `select=id,assignment_id,truck_id,status,started_at,ended_at&collector_id=eq.${encodeURIComponent(profile.id)}&order=started_at.desc&limit=100`),
    select("collection_logs", "select=id,trip_id,residence_id,status,remarks,collected_at,residence_address&order=collected_at.desc&limit=500"),
    select("truck_locations", "select=truck_id,trip_id,latitude,longitude,speed,updated_at&order=updated_at.desc&limit=50"),
    select("announcements", "select=id,title,content,published_at&is_published=eq.true&order=published_at.desc&limit=5"),
  ]);
  const tripByAssignment = new Map(trips.map((trip) => [String(trip.assignment_id), trip]));
  const scheduleById = new Map(schedules.map((schedule) => [String(schedule.id), schedule]));
  const assignmentsWithDetails = assignments.map((assignment) => ({
    ...assignment,
    schedule: scheduleById.get(String(assignment.schedule_id)) ?? null,
    trip: tripByAssignment.get(String(assignment.id)) ?? null,
  }));
  const activeTrip = trips.find((trip) => trip.status === "active" || trip.status === "paused");
  const ownTripIds = new Set(trips.map((trip) => String(trip.id)));
  return {
    profile,
    residence: null,
    schedules: schedules.filter((schedule) => assignments.some((assignment) => String(assignment.schedule_id) === String(schedule.id))),
    assignments: assignmentsWithDetails,
    trips: activeTrip ? [activeTrip, ...trips.filter((trip) => trip.id !== activeTrip.id)] : trips,
    logs: logs.filter((log) => ownTripIds.has(String(log.trip_id))),
    truckLocations,
    announcements,
    notifications: [],
  };
}
