"use client";

import { useEffect, useState } from "react";

export default function AnimatedNumber({ value, loading = false }: { value: number | undefined; loading?: boolean }) {
  const [display, setDisplay] = useState<number | null>(null);

  useEffect(() => {
    if (loading || value === undefined || !Number.isFinite(value)) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const start = performance.now();
    const duration = 620;
    let frame = 0;
    const animate = (now: number) => {
      if (reducedMotion) {
        setDisplay(value);
        return;
      }
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - progress) ** 3;
      setDisplay(Math.round(value * eased));
      if (progress < 1) frame = window.requestAnimationFrame(animate);
    };
    frame = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frame);
  }, [loading, value]);

  return <>{loading || value === undefined ? "—" : (display ?? 0).toLocaleString("en-PH")}</>;
}
