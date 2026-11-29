"use client";
import { useEffect, useRef, useState } from "react";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { Analyzer, type Frame } from "@/lib/analyzer";
import { EXERCISES, type ExerciseId } from "@/lib/exercises";
import { createPose, drawPose } from "@/lib/pose";
import { downloadCsv, sessions, thresholds, type Session } from "@/lib/storage";
import AngleChart, { type Sample } from "./AngleChart";
import CoachNote from "./CoachNote";
import ThresholdSliders from "./ThresholdSliders";

type Stage = "setup" | "loading" | "active" | "done";
type Hud = { reps: number; shallow: number; tooFast: number; angle: number | null; phase: string; fps: number; frame: Frame };

const STATUS: Record<Frame["status"], string> = {
  ok: "",
  noBody: "Не вижу человека в кадре",
  lowVisibility: "Отойди дальше и встань боком: тело видно не полностью",
  wrongPose: "Прими исходное положение для этого упражнения",
};

function cameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError")
    return "Доступ к камере запрещён. Разреши камеру в настройках сайта (значок слева от адреса) и попробуй снова.";
  if (name === "NotFoundError") return "Камера не найдена. Подключи камеру или открой сайт с телефона.";
  if (name === "NotReadableError") return "Камера занята другой программой. Закрой её и попробуй снова.";
  return "Не получилось запустить камеру или загрузить модель. Проверь интернет и попробуй снова.";
}

export default function Workout() {
  const [stage, setStage] = useState<Stage>("setup");
  const [exercise, setExercise] = useState<ExerciseId>("squat");
  const [debug, setDebug] = useState(false);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [error, setError] = useState("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [flash, setFlash] = useState("");
  const [chart, setChart] = useState<Sample[]>([]);
  const [result, setResult] = useState<Session | null>(null);
  const allTh = thresholds.use();
  const ex = EXERCISES[exercise];
  const th = allTh[exercise];

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const analyzer = useRef<Analyzer | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const runId = useRef(0);
  const log = useRef<Sample[]>([]);
  const startedAt = useRef(0);

  // Порог изменили во время тренировки — применяем сразу.
  useEffect(() => analyzer.current?.setThresholds(th), [th]);
  // Ушли со страницы — выключаем камеру.
  useEffect(
    () => () => {
      runId.current++;
      stopRef.current?.();
    },
    [],
  );

  async function start() {
    const id = ++runId.current;
    setError("");
    setHud(null);
    setFlash("");
    setChart([]);
    setStage("loading");
    log.current = [];
    let stream: MediaStream | null = null;
    let pose: PoseLandmarker | null = null;
    let raf = 0;
    const cleanup = () => {
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      pose?.close();
      stream = null;
      pose = null;
    };
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error("Камера работает только на localhost или https-сайте. Открой ссылку vercel.app.");
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (id !== runId.current) return cleanup();
      pose = await createPose();
      const video = videoRef.current;
      if (id !== runId.current || !video) return cleanup();
      video.srcObject = stream;
      await video.play();
      if (id !== runId.current) return cleanup();
    } catch (e) {
      cleanup();
      if (id !== runId.current) return;
      setError(e instanceof Error && !(e instanceof DOMException) && e.message.startsWith("Камера") ? e.message : cameraError(e));
      setStage("setup");
      return;
    }

    const video = videoRef.current!;
    const detector: PoseLandmarker = pose;
    const a = new Analyzer(ex, th);
    analyzer.current = a;
    stopRef.current = () => {
      cleanup();
      stopRef.current = null;
    };
    startedAt.current = performance.now();
    setStage("active");
    let lastVideoTime = -1;
    let lastHud = 0;
    let lastT = performance.now();
    let fps = 0;
    let flashUntil = 0;

    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (video.readyState < 2 || video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;
      const t = performance.now();
      const w = video.videoWidth;
      const h = video.videoHeight;
      const lm = detector.detectForVideo(video, t).landmarks[0];
      const f = a.process(lm, w, h, t);
      const c = a.counter;
      fps = fps * 0.9 + (1000 / Math.max(1, t - lastT)) * 0.1;
      lastT = t;
      if (canvasRef.current) drawPose(canvasRef.current, w, h, lm, ex.joints[f.side]);
      log.current.push({ t, raw: f.raw, smooth: c.angle, phase: c.phase, event: f.event?.type ?? "" });
      if (f.event) {
        setFlash(
          f.event.type === "rep" ? "Засчитано" : f.event.type === "shallow" ? ex.shallowText : "Слишком быстро: повтор не засчитан",
        );
        flashUntil = t + 1800;
      } else if (flashUntil && t > flashUntil) {
        setFlash("");
        flashUntil = 0;
      }
      if (f.event || t - lastHud > 120) {
        lastHud = t;
        setHud({ reps: c.reps, shallow: c.shallow, tooFast: c.tooFast, angle: c.angle, phase: c.phase, fps, frame: f });
        setChart(log.current.slice(-300));
      }
    };
    loop();
  }

  function finish() {
    runId.current++;
    stopRef.current?.();
    const c = analyzer.current?.counter;
    if (!c) return setStage("setup");
    const s: Session = {
      date: new Date().toISOString(),
      exercise,
      reps: c.reps,
      shallow: c.shallow,
      avgDepth: c.depths.length ? Math.round(c.depths.reduce((x, y) => x + y, 0) / c.depths.length) : null,
      durationSec: Math.round((performance.now() - startedAt.current) / 1000),
    };
    if (s.reps + s.shallow > 0) sessions.set([...sessions.get(), s].slice(-50));
    setResult(s);
    setStage("done");
  }

  function exportLog() {
    const t0 = log.current[0]?.t ?? 0;
    downloadCsv(`log-${exercise}.csv`, [
      ["t_ms", "raw_angle", "smooth_angle", "phase", "event"],
      ...log.current.map((s) => [Math.round(s.t - t0), s.raw?.toFixed(1) ?? null, s.smooth?.toFixed(1) ?? null, s.phase, s.event]),
    ]);
  }

  if (stage === "done" && result) {
    return (
      <div>
        <p className="font-display text-8xl leading-none">{result.reps}</p>
        <p className="mt-2 text-lg">
          {EXERCISES[result.exercise].name.toLowerCase()} · неполных: {result.shallow} · {result.durationSec} с
        </p>
        {result.avgDepth !== null && <p className="text-muted">Средний угол в нижней точке: {result.avgDepth}°</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <button className="btn" onClick={() => setStage("setup")}>Ещё подход</button>
          {debug && <button className="btn-line" onClick={exportLog}>Скачать лог CSV</button>}
        </div>
        {result.reps + result.shallow > 0 ? (
          <CoachNote session={result} />
        ) : (
          <p className="mt-6 text-muted">Повторов не было, поэтому тренировка не сохранена.</p>
        )}
      </div>
    );
  }

  return (
    <div>
      {stage === "setup" && (
        <div className="mb-5 max-w-xl">
          <div className="flex gap-2" role="group" aria-label="Упражнение">
            {Object.values(EXERCISES).map((e) => (
              <button key={e.id} aria-pressed={exercise === e.id} className="chip" onClick={() => setExercise(e.id)}>
                {e.name}
              </button>
            ))}
          </div>
          <p className="mt-4">{ex.hint}</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              Камера
              <select className="border border-line bg-white p-2" value={facing} onChange={(e) => setFacing(e.target.value as typeof facing)}>
                <option value="user">передняя</option>
                <option value="environment">задняя</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={debug} onChange={(e) => setDebug(e.target.checked)} /> Режим debug
            </label>
          </div>
          {error && <p role="alert" className="mt-4 border-l-4 border-bad bg-white p-3">{error}</p>}
          <button className="btn mt-5" onClick={start}>Включить камеру</button>
          <p className="mt-3 text-sm text-muted">Видео обрабатывается на твоём устройстве и никуда не отправляется.</p>
        </div>
      )}
      {stage === "loading" && <p className="mb-4" role="status">Включаю камеру и загружаю модель. Первый раз это может занять до минуты…</p>}

      <div className={stage === "active" ? "relative overflow-hidden bg-ink" : "hidden"}>
        <div className={facing === "user" ? "-scale-x-100" : ""}>
          <video ref={videoRef} playsInline muted className="mx-auto max-h-[70dvh] w-full object-contain" />
          <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full object-contain" />
        </div>
        <p className="font-display absolute left-4 top-2 text-8xl leading-none text-lime drop-shadow-lg">{hud?.reps ?? 0}</p>
        <p aria-live="polite" className="absolute inset-x-0 bottom-0 bg-ink/80 px-4 py-3 text-center text-lg text-white empty:hidden">
          {flash || (hud ? STATUS[hud.frame.status] : "")}
        </p>
      </div>

      {stage === "active" && (
        <div className="mt-4">
          <button className="btn" onClick={finish}>Закончить подход</button>
          {hud && <span className="ml-4 text-muted">неполных: {hud.shallow}</span>}
          {debug && hud && (
            <section className="mt-6" aria-label="Debug">
              <dl className="mb-3 flex flex-wrap gap-x-6 gap-y-1 font-mono text-sm">
                <div>угол: {hud.frame.raw?.toFixed(0) ?? "—"}° / сглаж. {hud.angle?.toFixed(0) ?? "—"}°</div>
                <div>фаза: {hud.phase}</div>
                <div>сторона: {hud.frame.side === 0 ? "левая" : "правая"}</div>
                <div>видимость: {hud.frame.visibility.toFixed(2)}</div>
                <div>наклон: {hud.frame.tilt?.toFixed(0) ?? "—"}°</div>
                <div>быстрых: {hud.tooFast}</div>
                <div>{hud.fps.toFixed(0)} к/с</div>
              </dl>
              <AngleChart samples={chart} th={th} />
              <div className="mt-4"><ThresholdSliders exercise={exercise} /></div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
