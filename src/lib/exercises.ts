export type ExerciseId = "squat" | "pushup";

export type Thresholds = {
  /** Угол больше этого — верхнее положение. */
  upAngle: number;
  /** Угол меньше этого — нижнее положение (достаточная глубина). */
  downAngle: number;
  /** На сколько градусов надо уйти от верха и вернуться, чтобы попытка считалась неполным повтором. */
  shallowMargin: number;
  /** Сколько мс угол должен держаться за порогом: защита от дрожания точек. */
  confirmMs: number;
  /** Повтор быстрее этого не засчитывается: защита от двойного счёта. */
  minRepMs: number;
  /** Сглаживание угла: больше — плавнее, но с запаздыванием. */
  smoothMs: number;
  /** Минимальная видимость точек (0–1). */
  minVisibility: number;
  /** Если точек не видно дольше, текущая попытка сбрасывается. */
  maxGapMs: number;
};

export type Exercise = {
  id: ExerciseId;
  name: string;
  joint: string;
  hint: string;
  shallowText: string;
  /** Индексы точек MediaPipe: [левая сторона, правая сторона], угол считается в средней точке. */
  joints: [[number, number, number], [number, number, number]];
  /** Допустимый наклон корпуса от вертикали: отсекает, например, взмахи руками стоя. */
  tilt: [number, number];
  defaults: Thresholds;
};

// СТАРТОВЫЕ значения, взяты на глаз и НЕ измерены. Их нужно подобрать по своим видео в /lab.
const common = {
  shallowMargin: 25,
  confirmMs: 80,
  minRepMs: 600,
  smoothMs: 80,
  minVisibility: 0.5,
  maxGapMs: 700,
};

export const EXERCISES: Record<ExerciseId, Exercise> = {
  squat: {
    id: "squat",
    name: "Приседания",
    joint: "бедро–колено–лодыжка",
    hint: "Встань боком к камере, чтобы было видно тело от плеч до стоп.",
    shallowText: "Присядь глубже: повтор не засчитан",
    joints: [[23, 25, 27], [24, 26, 28]],
    tilt: [0, 70],
    defaults: { upAngle: 155, downAngle: 100, ...common },
  },
  pushup: {
    id: "pushup",
    name: "Отжимания",
    joint: "плечо–локоть–запястье",
    hint: "Поставь телефон сбоку на уровне пола, чтобы тело было в кадре целиком.",
    shallowText: "Опустись ниже: повтор не засчитан",
    joints: [[11, 13, 15], [12, 14, 16]],
    tilt: [45, 90],
    defaults: { upAngle: 150, downAngle: 100, ...common },
  },
};
