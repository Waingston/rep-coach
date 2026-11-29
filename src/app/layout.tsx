import type { Metadata } from "next";
import { Golos_Text, Sofia_Sans_Extra_Condensed } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const golos = Golos_Text({ subsets: ["latin", "cyrillic"], variable: "--font-golos" });
const sofia = Sofia_Sans_Extra_Condensed({ subsets: ["latin", "cyrillic"], weight: "800", variable: "--font-sofia" });

export const metadata: Metadata = {
  title: "Повтор: счётчик приседаний и отжиманий",
  description: "Включи камеру: приложение само считает приседания и отжимания и следит за техникой.",
};

const feedback = process.env.NEXT_PUBLIC_FEEDBACK_URL;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${golos.variable} ${sofia.variable}`}>
      <body className="min-h-dvh">
        <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4">
          <Link href="/" className="font-display text-3xl">ПОВТОР</Link>
          <nav className="flex flex-wrap gap-x-5 text-sm font-medium">
            <Link href="/workout" className="py-2">Тренировка</Link>
            <Link href="/lab" className="py-2">Замеры</Link>
            {feedback && <a href={feedback} target="_blank" rel="noreferrer" className="py-2 underline">Оставить отзыв</a>}
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-5 pb-16 pt-4">{children}</main>
      </body>
    </html>
  );
}
