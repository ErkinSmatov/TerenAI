// Чистый модуль без react-native: сборка времени измерения из выбора
// пользователя (день назад + часы/минуты локального времени). Фаза 79, D-04.

export type MeasurementTimeChoice = {
  dayOffset: number;
  hour: number;
  minute: number;
};

// Сколько дней назад доступно в колесе выбора.
export const MEASUREMENT_DAY_OPTIONS = 30;

function buildRaw(choice: MeasurementTimeChoice, now: number): number {
  const date = new Date(now);
  date.setDate(date.getDate() - choice.dayOffset);
  date.setHours(choice.hour, choice.minute, 0, 0);
  return date.getTime();
}

// Будущее запрещено: время позже now обрезается до now.
export function buildRecordedAt(
  choice: MeasurementTimeChoice,
  now: number
): number {
  return Math.min(buildRaw(choice, now), now);
}

export function isFutureMeasurement(
  choice: MeasurementTimeChoice,
  now: number
): boolean {
  return buildRaw(choice, now) > now;
}
