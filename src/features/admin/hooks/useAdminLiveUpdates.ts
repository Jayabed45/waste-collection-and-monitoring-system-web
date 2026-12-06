"use client";

import { useEffect, useState } from "react";
import { subscribeAdminActivity } from "@/lib/supabase-rest";

export function useAdminLiveUpdates(refresh: () => void, enabled = true) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    const timer = window.setInterval(() => { if (!document.hidden) update(); }, 15000);
    const update = () => { if (active) refresh(); };
    subscribeAdminActivity(update, (status) => { if (active) setLive(status === "SUBSCRIBED"); })
      .then((stop) => { if (active) cleanup = stop; else stop(); })
      .catch(() => { if (active) setLive(false); });
    return () => { active = false; cleanup?.(); window.clearInterval(timer); };
  }, [refresh, enabled]);
  return enabled && live;
}
