"use client";
import { EXERCISES, type ExerciseId, type Thresholds } from "@/lib/exercises";
import { thresholds } from "@/lib/storage";

const FIELDS: { key: keyof Thresholds; label: string; min: number; max: number; step: number }[] = [
  { key: "upAngle", label: "Верхний порог, °", min: 120, max: 178, step: 1 },
  { key: "downAngle", label: "Нижний порог, °", min: 50, max: 130, step: 1 },
  { key: "shallowMargin", label: "Запас неполного повтора, °", min: 5, max: 60, step: 1 },
  { key: "confirmMs", label: "Подтверждение, мс", min: 0, max: 400, step: 10 },
  { key: "minRepMs", label: "Минимум на повтор, мс", min: 0, max: 2000, step: 50 },
  { key: "smoothMs", label: "Сглаживание, мс", min: 0, max: 400, step: 10 },
  { key: "minVisibility", label: "Мин. видимость", min: 0, max: 1, step: 0.05 },
  { key: "maxGapMs", label: "Макс. потеря точек, мс", min: 100, max: 2000, step: 50 },
];

export default function ThresholdSliders({ exercise }: { exercise: ExerciseId }) {
  const all = thresholds.use();
  const th = all[exercise];
  return (
    <div>
      <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <label key={f.key} className="block text-sm">
            <span className="flex justify-between">
              {f.label} <b className="tabular-nums">{th[f.key]}</b>
            </span>
            <input
              type="range"
              className="w-full accent-ink"
              min={f.min}
              max={f.max}
              step={f.step}
              value={th[f.key]}
              onChange={(e) =>
                thresholds.set({ ...all, [exercise]: { ...th, [f.key]: Number(e.target.value) } })
              }
            />
          </label>
        ))}
      </div>
      <button
        className="mt-3 text-sm underline"
        onClick={() => thresholds.set({ ...all, [exercise]: EXERCISES[exercise].defaults })}
      >
        Вернуть стартовые значения
      </button>
    </div>
  );
}
