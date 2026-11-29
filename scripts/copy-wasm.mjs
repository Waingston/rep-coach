// Копирует файлы MediaPipe из node_modules в public, чтобы браузер брал их с нашего сайта.
import { cpSync, mkdirSync } from "node:fs";
mkdirSync("public/mediapipe", { recursive: true });
cpSync("node_modules/@mediapipe/tasks-vision/wasm", "public/mediapipe", { recursive: true });
