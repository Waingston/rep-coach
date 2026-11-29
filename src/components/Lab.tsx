"use client";
import { useEffect, useRef, useState } from "react";
import { Analyzer } from "@/lib/analyzer";
import { EXERCISES, type ExerciseId } from "@/lib/exercises";
import { countError } from "@/lib/metrics";
import { createPose, drawPose } from "@/lib/pose";
import { downloadCsv, thresholds, trials, type Trial } from "@/lib/storage";
import AngleChart, { type Sample } from "./AngleChart";
import ThresholdSliders from "./ThresholdSliders";

const FPS = 20; // видео разбирается по кадрам, поэтому результат не зависит от скорости компьютера

function once(el: HTMLElement, ok: string): Promise<void> {
  return new Promise((res, rej) => {
    el.addEventListener(ok, () => res(), { once: true });
    el.addEventListener("error", () => rej(new Error("video")), { once: true });
  });
}

const pct = (v: number | null) => (v === null ? "—" : `${(v * 100).toFixed(1)}%`);

export default function Lab() {
  const [exercise, setExercise] = useState<ExerciseId>("squat");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [samples, setSamples] = useState<Sample[]>([]);
  const [counted, setCounted] = useState<number | null>(null);
  const [actual, setActual] = useState("");
  const [missed, setMissed] = useState("");
  const [extra, setExtra] = useState("");
  const [set, setSet] = useState<Trial["set"]>("tune");
  const allTh = thresholds.use();
  const list = trials.use();
  const th = allTh[exercise];
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cancelled = useRef(false);
  useEffect(() => {
    cancelled.current = false;
    return () => {
      cancelled.current = true;
    };
  }, []);

  function clearResult() {
    setCounted(null);
    setSamples([]);
    setActual("");
    setMissed("");
    setExtra("");
  }

  async function run() {
    const video = videoRef.current;
    if (!video || !file) return;
    setError("");
    setCounted(null);
    setSamples([]);
    setProgress(0);
    const url = URL.createObjectURL(file);
    let pose: Awaited<ReturnType<typeof createPose>> | null = null;
    try {
      const ready = once(video, "loadeddata");
      video.src = url;
      await ready;
      if (!Number.isFinite(video.duration)) throw new Error("duration");
      pose = await createPose(); // новый на каждый прогон, чтобы прошлое видео не влияло
      const ex = EXERCISES[exercise];
      const a = new Analyzer(ex, th);
      const out: Sample[] = [];
      const total = Math.floor(video.duration * FPS);
      for (let i = 0; i < total; i++) {
        if (cancelled.current) return;
        const t = (i * 1000) / FPS;
        // +1 мс: прыжок в текущую позицию не вызвал бы событие seeked
        const seeked = once(video, "seeked");
        video.currentTime = t / 1000 + 0.001;
        await seeked;
        const w = video.videoWidth;
        const h = video.videoHeight;
        const lm = pose.detectForVideo(video, t + 1).landmarks[0];
        const f = a.process(lm, w, h, t);
        out.push({ t, raw: f.raw, smooth: a.counter.angle, phase: a.counter.phase, event: f.event?.type ?? "" });
        if (canvasRef.current) drawPose(canvasRef.current, w, h, lm, ex.joints[f.side]);
        if (i % 5 === 0) setProgress(i / total);
      }
      setSamples(out);
      setCounted(a.counter.reps);
    } catch {
      setError("Не получилось разобрать видео. Попробуй MP4 (H.264) покороче и проверь интернет: модель загружается из сети.");
    } finally {
      pose?.close();
      URL.revokeObjectURL(url);
      setProgress(null);
    }
  }

  const n = { actual: Number(actual), missed: Number(missed), extra: Number(extra) };
  const filled = actual !== "" && missed !== "" && extra !== "" && n.actual > 0;
  // Проверка здравого смысла: реальные − пропущенные + лишние = насчитанные
  const consistent = counted !== null && n.actual - n.missed + n.extra === counted;

  function save() {
    if (!file || counted === null) return;
    const trial: Trial = { date: new Date().toISOString(), file: file.name, exercise, set, counted, fps: FPS, thresholds: th, ...n };
    trials.set([...trials.get(), trial]);
    clearResult();
    setFile(null);
  }

  function summary(s: Trial["set"], e: ExerciseId) {
    const rows = list.filter((x) => x.set === s && x.exercise === e);
    const sum = (k: "actual" | "missed" | "extra") => rows.reduce((acc, r) => acc + r[k], 0);
    return { videos: rows.length, actual: sum("actual"), missed: sum("missed"), extra: sum("extra"), err: countError(sum("actual"), sum("missed"), sum("extra")) };
  }

  function exportTrials() {
    downloadCsv("accuracy.csv", [
      ["date", "video", "exercise", "set", "actual", "counted", "missed", "extra", "error", "fps", "thresholds"],
      ...list.map((x) => [x.date, x.file, x.exercise, x.set, x.actual, x.counted, x.missed, x.extra, pct(countError(x.actual, x.missed, x.extra)), x.fps, JSON.stringify(x.thresholds)]),
    ]);
  }

  const busy = progress !== null;
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <section className="min-w-0">
        <div className="flex gap-2" role="group" aria-label="Упражнение">
          {Object.values(EXERCISES).map((e) => (
            <button key={e.id} disabled={busy} aria-pressed={exercise === e.id} className="chip" onClick={() => { setExercise(e.id); clearResult(); }}>
              {e.name}
            </button>
          ))}
        </div>
        <label className="mt-4 block">
          <span className="block text-sm text-muted">Видео с подходом (остаётся на твоём устройстве)</span>
          <input type="file" accept="video/*" disabled={busy} className="mt-1 w-full border border-line bg-white p-2" onChange={(e) => { setFile(e.target.files?.[0] ?? null); clearResult(); }} />
        </label>
        <button className="btn mt-4" disabled={!file || busy} onClick={run}>
          {busy ? `Считаю… ${Math.round((progress ?? 0) * 100)}%` : "Посчитать повторы"}
        </button>
        {error && <p role="alert" className="mt-4 border-l-4 border-bad bg-white p-3">{error}</p>}
        <div className={file ? "relative mt-4 bg-ink" : "hidden"}>
          <video ref={videoRef} muted playsInline className="mx-auto max-h-96 w-full object-contain" />
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
        </div>
        {counted !== null && (
          <div className="mt-5">
            <p className="text-lg">Насчитано: <b className="font-display text-5xl">{counted}</b></p>
            <div className="mt-3"><AngleChart samples={samples} th={th} /></div>
            <div className="mt-4 grid grid-cols-3 gap-3 text-sm [&>label]:min-w-0">
              {([["Реально", actual, setActual], ["Пропущено", missed, setMissed], ["Лишних", extra, setExtra]] as const).map(([label, v, fn]) => (
                <label key={label}>{label}
                  <input type="number" min={0} value={v} onChange={(e) => fn(e.target.value)} className="mt-1 w-full border border-line bg-white p-2" />
                </label>
              ))}
            </div>
            {filled && !consistent && <p className="mt-2 text-sm text-bad">Не сходится: реально − пропущено + лишних должно быть {counted}.</p>}
            <label className="mt-3 block text-sm">Это видео для
              <select value={set} onChange={(e) => setSet(e.target.value as Trial["set"])} className="ml-2 border border-line bg-white p-2">
                <option value="tune">подбора порогов</option>
                <option value="test">проверки точности</option>
              </select>
            </label>
            <div className="mt-4 flex flex-wrap gap-3">
              <button className="btn" disabled={!filled || !consistent} onClick={save}>Сохранить замер</button>
              <button className="btn-line" onClick={() => downloadCsv("angles.csv", [["t_ms", "raw", "smooth", "phase", "event"], ...samples.map((s) => [s.t, s.raw, s.smooth, s.phase, s.event])])}>Скачать углы CSV</button>
            </div>
          </div>
        )}
      </section>

      <section className="min-w-0">
        <h2 className="text-xl font-semibold">Пороги: {EXERCISES[exercise].name.toLowerCase()}</h2>
        <p className="mb-4 mt-1 text-sm text-muted">Стартовые значения взяты на глаз. Угол: {EXERCISES[exercise].joint}. После изменения посчитай видео заново.</p>
        <fieldset disabled={busy} onChange={() => { setCounted(null); setSamples([]); }}><ThresholdSliders exercise={exercise} /></fieldset>
        <h2 className="mt-10 text-xl font-semibold">Точность</h2>
        <div className="overflow-x-auto">
          <table className="mt-3 w-full text-sm tabular-nums">
            <thead><tr className="border-b border-line text-left"><th className="py-2">Набор</th><th>Видео</th><th>Реально</th><th>Пропущ.</th><th>Лишних</th><th>Ошибка</th></tr></thead>
            <tbody>
              {(["tune", "test"] as const).flatMap((s) => Object.values(EXERCISES).map((e) => {
                const r = summary(s, e.id);
                return (
                  <tr key={s + e.id} className="border-b border-line">
                    <td className="py-2">{s === "tune" ? "подбор" : "проверка"}, {e.name.toLowerCase()}</td>
                    <td>{r.videos}</td><td>{r.actual}</td><td>{r.missed}</td><td>{r.extra}</td><td><b>{pct(r.err)}</b></td>
                  </tr>
                );
              }))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-sm text-muted">Для KPI бери только строки «проверка»: на видео подбора точность завышена.</p>
        {list.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-3">
            <button className="btn-line" onClick={exportTrials}>Скачать замеры CSV</button>
            <button className="btn-line" onClick={() => trials.set(list.slice(0, -1))}>Удалить последний</button>
          </div>
        )}
      </section>
    </div>
  );
}
