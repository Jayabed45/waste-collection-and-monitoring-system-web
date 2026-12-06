"use client";

import { useEffect, useMemo, useState } from "react";
import type { AdminSectionRow } from "@/lib/supabase-rest";

function dayKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function hourKey(date: Date) {
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", hourCycle: "h23" }).format(date);
  return `${dayKey(date)}T${hour}`;
}

export default function ActivityLineChart({ rows, dateColumn, range, live, title = "Collection activity" }: {
  rows: AdminSectionRow[];
  dateColumn: string;
  range: string;
  live: boolean;
  title?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);
  const series = useMemo(() => {
    const now = new Date();
    const hourly = range === "today";
    const count = hourly ? 24 : range === "seven-days" ? 7 : 30;
    const keys = Array.from({ length: count }, (_, index) => {
      const interval = hourly ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
      const date = new Date(now.getTime() - (count - 1 - index) * interval);
      return hourly ? hourKey(date) : dayKey(date);
    });
    const values = new Map(keys.map((key) => [key, 0]));
    for (const row of rows) {
      const raw = row[dateColumn];
      if (!raw) continue;
      const date = new Date(String(raw));
      if (!Number.isFinite(date.getTime())) continue;
      const key = hourly ? hourKey(date) : dayKey(date);
      if (values.has(key)) values.set(key, (values.get(key) ?? 0) + 1);
    }
    return keys.map((key, index) => ({ key, value: values.get(key) ?? 0, label: hourly ? `${key.slice(-2)}:00` : new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", timeZone: "Asia/Manila" }).format(new Date(`${key}T12:00:00+08:00`)), index }));
  }, [rows, dateColumn, range]);
  const max = Math.max(1, ...series.map((point) => point.value));
  const points = series.map((point, index) => `${24 + (index * 552) / Math.max(1, series.length - 1)},${130 - (point.value / max) * 105}`).join(" ");
  const total = series.reduce((sum, point) => sum + point.value, 0);
  const last = series.at(-1)?.value ?? 0;
  return <section className="panel activity-chart-panel" aria-label={title}>
    <div className="activity-chart-heading"><div><span className="auth-eyebrow">LIVE OPERATIONS</span><h2>{title}</h2><p>{range === "today" ? "Hourly collection activity · Philippines time" : range === "seven-days" ? "Daily activity over the last 7 days" : "Daily activity over the last 30 days"}</p></div><span className={`activity-live-status${live ? " connected" : ""}`}><i />{live ? "Live" : "Syncing"}</span></div>
    <div className="activity-chart-summary"><strong>{mounted ? total.toLocaleString("en-PH") : "—"}</strong><span>records in period</span><small>{mounted ? `${last} in latest interval` : "Loading activity"}</small></div>
    <div className="activity-chart-wrap">{mounted ? <svg viewBox="0 0 600 160" preserveAspectRatio="none" role="img" aria-label={`${total} collection records in selected period`}>
      {[25, 60, 95, 130].map((y) => <line key={y} x1="24" x2="576" y1={y} y2={y} className="activity-chart-grid" />)}
      <polyline points={points} fill="none" className="activity-chart-line" />
      {series.map((point, index) => <circle key={point.key} cx={24 + (index * 552) / Math.max(1, series.length - 1)} cy={130 - (point.value / max) * 105} r={series.length <= 7 ? 3 : 1.8} className="activity-chart-point"><title>{point.label}: {point.value}</title></circle>)}
    </svg> : <div className="activity-chart-placeholder" aria-hidden="true" />}</div>
    <div className="activity-chart-axis">{mounted ? <><span>{series[0]?.label}</span><span>{series[Math.floor(series.length / 2)]?.label}</span><span>{series.at(-1)?.label}</span></> : <><span>—</span><span>—</span><span>—</span></>}</div>
  </section>;
}
