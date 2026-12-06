"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import AdminMap, { toMapPosition, type AdminMapMarker, type MapPosition } from "@/features/admin/components/AdminMap";

type PublicSnapshot = {
  areas: { id: string; name: string; latitude: number | null; longitude: number | null }[];
  routes: { id: string; name: string; path: { type: string; coordinates: MapPosition[] } | null }[];
  traveledRoutes: { coordinates: MapPosition[] }[];
  trucks: { truckNumber: string; routeName: string; latitude: number; longitude: number; updatedAt: string }[];
};

const emptySnapshot: PublicSnapshot = { areas: [], routes: [], traveledRoutes: [], trucks: [] };
const publicConnectionConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

export default function PublicCollectionMap() {
  const [snapshot, setSnapshot] = useState<PublicSnapshot>(emptySnapshot);
  const [loading, setLoading] = useState(publicConnectionConfigured);
  const [error, setError] = useState(publicConnectionConfigured ? "" : "Collection locations are unavailable until the public data connection is configured.");

  useEffect(() => {
    if (!publicConnectionConfigured) return;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return;

    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    let disposed = false;
    let loadingRequest = false;
    const load = async () => {
      if (loadingRequest) return;
      loadingRequest = true;
      try {
        const { data, error: requestError } = await client.rpc("public_collection_snapshot");
        if (disposed) return;
        if (requestError) setError("Collection locations could not be refreshed. Showing the latest available data.");
        else {
          const result = data && typeof data === "object" ? data as Partial<PublicSnapshot> : {};
          setSnapshot({
            areas: Array.isArray(result.areas) ? result.areas : [],
            routes: Array.isArray(result.routes) ? result.routes : [],
            traveledRoutes: Array.isArray(result.traveledRoutes) ? result.traveledRoutes : [],
            trucks: Array.isArray(result.trucks) ? result.trucks : [],
          });
          setError("");
        }
      } catch {
        if (!disposed) setError("Collection locations could not be refreshed. Showing the latest available data.");
      } finally {
        loadingRequest = false;
        if (!disposed) setLoading(false);
      }
    };

    void load();
    const interval = window.setInterval(() => { void load(); }, 5_000);
    return () => { disposed = true; window.clearInterval(interval); };
  }, []);

  const markers = useMemo<AdminMapMarker[]>(() => [
    ...snapshot.areas.flatMap((area) => {
      const position = toMapPosition(area.longitude, area.latitude);
      return position ? [{ id: `area-${area.id}`, position, kind: "pickup" as const, title: `${area.name} · Service area` }] : [];
    }),
    ...snapshot.trucks.flatMap((truck, index) => {
      const position = toMapPosition(truck.longitude, truck.latitude);
      return position ? [{ id: `truck-${index}`, position, kind: "truck" as const, title: `${truck.truckNumber} · ${truck.routeName} · Active collection` }] : [];
    }),
  ], [snapshot.areas, snapshot.trucks]);
  const routes = useMemo(() => snapshot.routes.flatMap((route) => {
    if (route.path?.type !== "LineString" || !Array.isArray(route.path.coordinates)) return [];
    const path = route.path.coordinates
      .map(([longitude, latitude]) => toMapPosition(longitude, latitude))
      .filter((point): point is MapPosition => point !== null);
    return path.length > 1 ? [path] : [];
  }), [snapshot.routes]);
  const traveledRoutes = useMemo(() => snapshot.traveledRoutes.flatMap((trail) => {
    if (!Array.isArray(trail.coordinates)) return [];
    const path = trail.coordinates
      .map(([longitude, latitude]) => toMapPosition(longitude, latitude))
      .filter((point): point is MapPosition => point !== null);
    return path.length > 1 ? [path] : [];
  }), [snapshot.traveledRoutes]);
  const areaPinCount = markers.filter((marker) => marker.kind === "pickup").length;
  const truckCount = markers.filter((marker) => marker.kind === "truck").length;

  return <section className="landing-map-section" aria-labelledby="landing-map-title">
    <div className="landing-services-inner">
      <div className="landing-eyebrow"><span /> COLLECTION MAP</div>
      <div className="landing-map-heading">
        <div><h2 id="landing-map-title">Collection in your community.</h2><p>Blue: planned route · Green: path traveled during an active collection.</p></div>
        <span className="landing-map-live"><i /> Refreshes every 5 seconds</span>
      </div>
      <div className="landing-map-panel">
        <AdminMap label="Public service area pins, planned routes, live truck locations, and traveled collection paths" height={430} markers={markers} routes={routes} traveledRoutes={traveledRoutes} center={[123.82, 10.72]} zoom={14} />
        <div className="landing-map-footer">
          <span><i className="landing-map-pin" /> {areaPinCount} service area {areaPinCount === 1 ? "pin" : "pins"}</span>
          <span><i className="landing-map-truck" /> {truckCount} active {truckCount === 1 ? "truck" : "trucks"}</span>
          {!loading && !error && areaPinCount === 0 && <span>No public service area pins are available yet.</span>}
          {loading && <span role="status">Loading locations…</span>}
          {error && <span className="landing-map-error" role="status">{error}</span>}
        </div>
      </div>
    </div>
  </section>;
}
