import Link from "next/link";

export default function Home() {
  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-6xl leading-[.95] sm:text-8xl">Камера считает повторы за тебя</h1>
      <p className="mt-6 max-w-xl text-lg">
        Поставь телефон, включи камеру и приседай или отжимайся. Приложение считает полные повторы и подсказывает, когда не хватило глубины.
      </p>
      <Link href="/workout" className="btn mt-8">Начать тренировку</Link>
      <dl className="mt-14 grid gap-x-10 gap-y-6 border-t-2 border-ink pt-6 sm:grid-cols-3">
        <div><dt className="font-semibold">Считает</dt><dd className="mt-1 text-muted">Повтор засчитан, только если ты дошёл до нижней точки и вернулся.</dd></div>
        <div><dt className="font-semibold">Подсказывает</dt><dd className="mt-1 text-muted">Неполные повторы считаются отдельно, подсказка видна сразу.</dd></div>
        <div><dt className="font-semibold">Советует</dt><dd className="mt-1 text-muted">После подхода Gemini пишет заметку и план следующей тренировки.</dd></div>
      </dl>
      <p className="mt-10 max-w-xl text-sm text-muted">
        Видео обрабатывается в браузере, не отправляется и не сохраняется. На сервер уходят только числа. Остановись, если почувствуешь боль.
      </p>
    </div>
  );
}
