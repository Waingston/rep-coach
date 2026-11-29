"use client";
import { useEffect, useRef } from "react";
import type { Thresholds } from "@/lib/exercises";

export type Sample = { t: number; raw: number | null; smooth: number | null; phase: string; event: string };

/** График угла: серый — сырой, чёрный — сглаженный, пунктир — пороги, точки — засчитанные повторы. */
export default function AngleChart({ samples, th }: { samples: Sample[]; th: Thresholds }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const { width: w, height: h } = c;
    g.clearRect(0, 0, w, h);
    const y = (a: number) => h - ((a - 30) / 150) * h;
    g.font = "20px sans-serif";
    for (const a of [th.upAngle, th.downAngle]) {
      g.setLineDash([8, 8]);
      g.strokeStyle = "#8a8f86";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, y(a));
      g.lineTo(w, y(a));
      g.stroke();
      g.fillStyle = "#5b6158";
      g.fillText(`${a}°`, 6, y(a) - 6);
    }
    g.setLineDash([]);
    if (samples.length < 2) return;
    const t0 = samples[0].t;
    const span = Math.max(1, samples[samples.length - 1].t - t0);
    const x = (t: number) => ((t - t0) / span) * w;
    const draw = (key: "raw" | "smooth", color: string, width: number) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      let pen = false;
      for (const s of samples) {
        const v = s.raw === null ? null : s[key];
        if (v === null) {
          pen = false;
          continue;
        }
        if (pen) g.lineTo(x(s.t), y(v));
        else g.moveTo(x(s.t), y(v));
        pen = true;
      }
      g.stroke();
    };
    draw("raw", "#b9beb3", 2);
    draw("smooth", "#15180f", 4);
    for (const s of samples) {
      if (!s.event || s.smooth === null) continue;
      g.fillStyle = s.event === "rep" ? "#2f8f2f" : "#c8401f";
      g.beginPath();
      g.arc(x(s.t), y(s.smooth), 8, 0, Math.PI * 2);
      g.fill();
    }
  }, [samples, th]);
  return (
    <canvas
      ref={ref}
      width={1000}
      height={300}
      className="w-full border border-line bg-white"
      role="img"
      aria-label="График угла сустава по времени с порогами"
    />
  );
}
