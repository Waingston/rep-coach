"use client";
import { useState } from "react";
import { sessions, type Session } from "@/lib/storage";

type Note = { note: string; next: string };

export default function CoachNote({ session }: { session: Session }) {
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [note, setNote] = useState<Note | null>(null);
  const [error, setError] = useState("");

  async function ask() {
    setState("loading");
    setError("");
    const history = sessions
      .get()
      .filter((s) => s.exercise === session.exercise && s.date !== session.date)
      .slice(-5);
    try {
      const r = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session, history }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "Тренер сейчас не отвечает. Попробуй через минуту.");
      setNote(data);
      setState("idle");
    } catch (e) {
      setError(e instanceof TypeError ? "Нет связи с сервером. Проверь интернет." : (e as Error).message);
      setState("error");
    }
  }

  return (
    <section className="mt-8 max-w-xl border-t border-line pt-6">
      <h2 className="text-xl font-semibold">Заметка тренера</h2>
      {note ? (
        <>
          <p className="mt-3 whitespace-pre-line">{note.note}</p>
          <h3 className="mt-4 font-semibold">Следующая тренировка</h3>
          <p className="mt-1 whitespace-pre-line">{note.next}</p>
        </>
      ) : (
        <>
          <p className="mt-2 text-muted">Отправятся только числа: повторы, глубина, неполные повторы и время.</p>
          {state === "error" && <p role="alert" className="mt-3 border-l-4 border-bad bg-white p-3">{error} Результат подхода сохранён.</p>}
          <button className="btn mt-4" disabled={state === "loading"} onClick={ask}>
            {state === "loading" ? "Тренер думает…" : state === "error" ? "Попробовать снова" : "Получить заметку"}
          </button>
        </>
      )}
    </section>
  );
}
