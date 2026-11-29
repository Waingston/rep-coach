import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import type { Landmark } from "./analyzer.ts";

const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

/** Загружает MediaPipe в браузере. Сначала пробует видеокарту, потом процессор. */
export async function createPose(): Promise<PoseLandmarker> {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks("/mediapipe");
  const make = (delegate: "GPU" | "CPU") =>
    PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: "VIDEO",
      numPoses: 1,
    });
  try {
    return await make("GPU");
  } catch {
    return await make("CPU");
  }
}

// Линии скелета: руки, корпус, ноги.
const LINES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24],
  [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
];

/** Рисует скелет; рабочий сустав (тройка точек) выделен. */
export function drawPose(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  lm: Landmark[] | undefined,
  active: readonly number[],
) {
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const g = canvas.getContext("2d");
  if (!g) return;
  g.clearRect(0, 0, w, h);
  if (!lm) return;
  const unit = Math.max(w, h) / 320;
  const line = (a: number, b: number, color: string, width: number) => {
    g.strokeStyle = color;
    g.lineWidth = width * unit;
    g.beginPath();
    g.moveTo(lm[a].x * w, lm[a].y * h);
    g.lineTo(lm[b].x * w, lm[b].y * h);
    g.stroke();
  };
  g.lineCap = "round";
  for (const [a, b] of LINES) line(a, b, "rgba(255,255,255,.65)", 1);
  line(active[0], active[1], "#d8ff3e", 2.5);
  line(active[1], active[2], "#d8ff3e", 2.5);
  g.fillStyle = "#d8ff3e";
  for (const i of active) {
    g.beginPath();
    g.arc(lm[i].x * w, lm[i].y * h, 3 * unit, 0, Math.PI * 2);
    g.fill();
  }
}
