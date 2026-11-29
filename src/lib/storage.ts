"use client";
import { useSyncExternalStore } from "react";
import { EXERCISES, type ExerciseId, type Thresholds } from "./exercises.ts";

/** Одна тренировка. Хранятся только числа, видео не сохраняется. */
export type Session = {
  date: string;
  exercise: ExerciseId;
  reps: number;
  shallow: number;
  avgDepth: number | null;
  durationSec: number;
};

/** Один замер точности на тестовом видео. */
export type Trial = {
  date: string;
  file: string;
  exercise: ExerciseId;
  set: "tune" | "test";
  actual: number;
  counted: number;
  missed: number;
  extra: number;
  fps: number;
  thresholds: Thresholds;
};

/** Значение в localStorage, за которым следит React. */
function makeStore<T>(key: string, initial: T) {
  let cache: T | undefined;
  const listeners = new Set<() => void>();
  const get = (): T => {
    if (cache === undefined) {
      try {
        const s = localStorage.getItem(key);
        cache = s ? (JSON.parse(s) as T) : initial;
      } catch {
        cache = initial;
      }
    }
    return cache;
  };
  const set = (v: T) => {
    cache = v;
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {
      // Приватный режим или нет места: значение останется до закрытия вкладки.
    }
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };
  return { get, set, use: () => useSyncExternalStore(subscribe, get, () => initial) };
}

export const sessions = makeStore<Session[]>("rep-sessions", []);
export const trials = makeStore<Trial[]>("rep-trials", []);
export const thresholds = makeStore<Record<ExerciseId, Thresholds>>("rep-thresholds", {
  squat: EXERCISES.squat.defaults,
  pushup: EXERCISES.pushup.defaults,
});

export function downloadCsv(name: string, rows: (string | number | null)[][]) {
  const cell = (v: string | number | null) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const text = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
