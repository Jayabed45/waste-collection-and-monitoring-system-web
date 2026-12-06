import type { ReactNode } from "react";

export type IconName =
  | "dashboard" | "collections" | "manage" | "residents" | "reports"
  | "home" | "track" | "schedules" | "history" | "profile" | "guide"
  | "tasks" | "active" | "truck" | "areas" | "routes" | "assignments"
  | "refresh" | "logout" | "recycle" | "empty" | "trash" | "bell" | "close";

const shapes: Record<IconName, ReactNode> = {
  dashboard: <><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="11" width="7" height="10" rx="1" /><rect x="3" y="14" width="8" height="7" rx="1" /></>,
  collections: <><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" /></>,
  manage: <><path d="M4 7h16M4 12h16M4 17h16" /><path d="M8 5v4M15 10v4M10 15v4" /></>,
  residents: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
  reports: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 5-6" /></>,
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v12h14V9M9 21v-7h6v7" /></>,
  track: <><path d="M3 11.5 12 4l9 7.5" /><path d="M6 10v10h12V10" /><path d="M12 13v4M10 15h4" /></>,
  schedules: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18M8 14h3M8 17h6" /></>,
  history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
  profile: <><circle cx="12" cy="8" r="4" /><path d="M5 21v-1a7 7 0 0 1 14 0v1" /></>,
  guide: <><path d="M12 22a8 8 0 0 0 8-8c0-5-8-12-8-12S4 9 4 14a8 8 0 0 0 8 8Z" /><path d="M8 15c1.5 0 2 .5 2 2M14 11c1.5 0 2 .5 2 2" /></>,
  tasks: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4.5h6M9 10h6M9 14h6M9 18h3" /></>,
  active: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
  truck: <><path d="M3 6h12v12H3zM15 10h4l3 4v4h-7z" /><circle cx="7.5" cy="19" r="2" /><circle cx="18.5" cy="19" r="2" /></>,
  areas: <><path d="M3 6 9 3l6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15M15 6v15" /></>,
  routes: <><circle cx="6" cy="19" r="2" /><circle cx="18" cy="5" r="2" /><path d="M8 19h4a4 4 0 0 0 4-4V9a4 4 0 0 1 4-4" /></>,
  assignments: <><path d="M7 7h14M7 12h14M7 17h14" /><path d="m3 7 1 1 2-2M3 12l1 1 2-2M3 17l1 1 2-2" /></>,
  refresh: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9a7 7 0 0 1 11.7-2L20 12M4 12l2.7 5a7 7 0 0 0 11.7-2" /></>,
  logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
  recycle: <><path d="m7 7 2-3h5l2 3M5 11l-2 4 3 4h5M19 11l2 4-3 4h-4" /><path d="m7 7 3 2-3 2M17 7l-3 2 3 2M11 18l1-3 2 3" /></>,
  trash: <><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" /></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
  close: <><path d="m6 6 12 12M18 6 6 18" /></>,
  empty: <><path d="M6 3h9l5 5v13H6z" /><path d="M14 3v6h6M9 14h8M9 17h6" /></>,
};

export function LineIcon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{shapes[name]}</svg>;
}
