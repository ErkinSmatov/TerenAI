import { useState } from "react";
import { Pressable, View } from "react-native";
import { format, subDays } from "date-fns";
import { ru } from "date-fns/locale";
import Card from "@/components/ui/Card";
import Text from "@/components/ui/Text";
import WheelPicker from "@/components/ui/WheelPicker";
import { useThemeContext } from "@/context/ThemeContext";
import getColor from "@/lib/ui/getColor";
import type { ThemeName } from "@/lib/ui/palettes";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import {
  buildRecordedAt,
  isFutureMeasurement,
  MEASUREMENT_DAY_OPTIONS,
  type MeasurementTimeChoice,
} from "@/lib/health/measurementTime";

type Props = {
  value: MeasurementTimeChoice | null;
  onChange: (value: MeasurementTimeChoice | null) => void;
};

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0")
);

function buildDayLabels(now: number): string[] {
  return Array.from({ length: MEASUREMENT_DAY_OPTIONS }, (_, offset) => {
    if (offset === 0) return "Сегодня";
    if (offset === 1) return "Вчера";
    return format(subDays(now, offset), "d MMMM", { locale: ru });
  });
}

export default function MeasurementTimePicker({ value, onChange }: Props) {
  const { theme } = useThemeContext();
  const styles = useThemedStyles(createStyles);
  const [expanded, setExpanded] = useState(false);
  const [showFutureError, setShowFutureError] = useState(false);
  // Метки дней строятся при монтировании: колесо не должно перестраиваться.
  const [dayLabels] = useState(() => buildDayLabels(Date.now()));

  const current: MeasurementTimeChoice = value ?? {
    dayOffset: 0,
    hour: new Date().getHours(),
    minute: new Date().getMinutes(),
  };

  const summary =
    value === null
      ? "Сейчас"
      : format(buildRecordedAt(value, Date.now()), "d MMMM, HH:mm", {
          locale: ru,
        });

  const handleChange = (next: MeasurementTimeChoice) => {
    if (isFutureMeasurement(next, Date.now())) {
      setShowFutureError(true);
      onChange(null);
      return;
    }
    setShowFutureError(false);
    onChange(next);
  };

  const handleNow = () => {
    setShowFutureError(false);
    onChange(null);
  };

  return (
    <Card style={styles.card}>
      <Pressable
        style={styles.header}
        onPress={() => {
          setExpanded((prev) => !prev);
        }}
      >
        <Text size="16" weight="600">
          Время измерения
        </Text>
        <Text size="14" color={getColor("mutedForeground", undefined, theme)}>
          {summary}
        </Text>
      </Pressable>

      {expanded && (
        <>
          <View style={styles.pickers}>
            <View style={styles.dayPicker}>
              <WheelPicker
                data={dayLabels}
                initialValue={dayLabels[current.dayOffset]}
                onValueChange={(label) => {
                  const dayOffset = dayLabels.indexOf(label);
                  if (dayOffset < 0) return;
                  handleChange({ ...current, dayOffset });
                }}
              />
            </View>
            <View style={styles.timePicker}>
              <WheelPicker
                data={HOURS}
                initialValue={String(current.hour).padStart(2, "0")}
                onValueChange={(hour) => {
                  handleChange({ ...current, hour: Number(hour) });
                }}
              />
            </View>
            <View style={styles.timePicker}>
              <WheelPicker
                data={MINUTES}
                initialValue={String(current.minute).padStart(2, "0")}
                onValueChange={(minute) => {
                  handleChange({ ...current, minute: Number(minute) });
                }}
              />
            </View>
          </View>
          {showFutureError && (
            <Text size="12" color={getColor("red", undefined, theme)}>
              Время не может быть в будущем
            </Text>
          )}
          <Pressable onPress={handleNow}>
            <Text size="14" color={getColor("primary", undefined, theme)}>
              Сейчас
            </Text>
          </Pressable>
        </>
      )}
    </Card>
  );
}

const createStyles = (_theme: ThemeName) => ({
  card: {
    gap: 12,
  },
  header: {
    gap: 2,
  },
  pickers: {
    flexDirection: "row" as const,
  },
  dayPicker: {
    flex: 2,
  },
  timePicker: {
    flex: 1,
  },
});
