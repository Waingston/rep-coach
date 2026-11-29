// Серверный маршрут: ключ Gemini живёт только здесь. Принимает только числа тренировки.
const MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";
// Если модель перегружена (503) или зависла дольше 12 секунд — берём следующую из списка.
const ATTEMPTS = [MODEL, "gemini-flash-lite-latest", MODEL];

type Clean = { reps: number; shallow: number; avgDepth: number | null; durationSec: number };

function num(v: unknown, max: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n))) : 0;
}

function clean(s: unknown): Clean {
  const o = (s ?? {}) as Record<string, unknown>;
  return {
    reps: num(o.reps, 1000),
    shallow: num(o.shallow, 1000),
    avgDepth: o.avgDepth == null ? null : num(o.avgDepth, 180),
    durationSec: num(o.durationSec, 7200),
  };
}

// Простой лимит: 10 запросов за 10 минут с одного адреса. На Vercel память не общая
// для всех копий сервера, поэтому это защита от случайного спама, а не от атаки.
const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 600_000);
  if (recent.length >= 10) return true;
  if (hits.size > 5000) hits.clear();
  hits.set(ip, [...recent, now]);
  return false;
}

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(req: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return fail("Не настроен ключ GEMINI_API_KEY.", 500);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (limited(ip)) return fail("Слишком много запросов. Подожди 10 минут.", 429);

  let body: { session?: Record<string, unknown>; history?: unknown };
  try {
    body = await req.json();
  } catch {
    return fail("Неверный запрос.", 400);
  }
  const exercise = body?.session?.exercise;
  if (exercise !== "squat" && exercise !== "pushup") return fail("Неизвестное упражнение.", 400);
  const session = clean(body.session);
  if (session.reps + session.shallow === 0) return fail("В тренировке нет повторов.", 400);
  const history = (Array.isArray(body.history) ? body.history : []).slice(-5).map(clean);

  const prompt = `Ты спокойный школьный тренер. Упражнение: ${exercise === "squat" ? "приседания (угол колена)" : "отжимания (угол локтя)"}.
Подход: ${JSON.stringify(session)}
Прошлые подходы, от старых к новым: ${JSON.stringify(history)}
reps — полные засчитанные повторы. shallow — отдельные неполные попытки (не дошёл до нижней точки): они НЕ входят в reps, всего попыток reps + shallow. avgDepth — средний угол сустава в нижней точке в градусах (меньше = глубже), durationSec — время.
Пиши по-русски, на «ты», опираясь только на эти числа. Если прошлых подходов нет, не говори о прогрессе.
Не ставь диагнозов и не давай медицинских советов; если уместно, напомни остановиться при боли.
note: 2–3 предложения о результате и технике. next: план следующей тренировки, подходы × повторы, 1–2 предложения.`;

  try {
    const request = JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: { note: { type: "STRING" }, next: { type: "STRING" } },
          required: ["note", "next"],
        },
      },
    });
    const call = (model: string) =>
      fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: AbortSignal.timeout(12_000),
        body: request,
      });
    let r: Response | null = null;
    for (const model of ATTEMPTS) {
      try {
        r = await call(model);
        if (r.ok || r.status < 500) break;
        console.warn("Gemini", model, r.status);
      } catch (e) {
        console.warn("Gemini", model, e instanceof Error ? e.name : "error");
      }
    }
    if (!r) return fail("Тренер сейчас не отвечает. Попробуй через минуту.", 502);
    if (!r.ok) {
      console.error("Gemini", r.status, (await r.text()).slice(0, 500));
      return fail(r.status === 429 ? "Лимит Gemini на сейчас исчерпан. Попробуй позже." : "Тренер сейчас не отвечает. Попробуй через минуту.", 502);
    }
    const data = await r.json();
    const text: string = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
    const out = JSON.parse(text);
    if (typeof out.note !== "string" || typeof out.next !== "string") throw new Error("bad shape");
    return Response.json({ note: out.note, next: out.next });
  } catch (e) {
    console.error("Gemini error", e);
    return fail("Тренер сейчас не отвечает. Попробуй через минуту.", 502);
  }
}
