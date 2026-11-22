import Text from "@/components/ui/Text";
import { useThemeContext } from "@/context/ThemeContext";
import getColor from "@/lib/ui/getColor";
import kgToLbs from "@/lib/units/kgToLbs";
import {
  Canvas,
  Circle,
  DashPathEffect,
  Group,
  Path,
  Skia,
} from "@shopify/react-native-skia";
import { format } from "date-fns";
import { ru } from "date-fns/locale";
import { useMemo, useState } from "react";
import { LayoutChangeEvent, StyleSheet, View } from "react-native";

const HEIGHT = 140;
const VERTICAL_PADDING = 1;
const STROKE_WIDTH = 2;
const DOT_RADIUS = 3.5;
const DOT_BORDER_WIDTH = 1;
const Y_LABEL_COUNT = 3;
const X_LABEL_COUNT = 4;
const LABELS_HEIGHT = 16;
const Y_LABELS_WIDTH = 40;
const WEIGHT_COLOR = "#8979FF";

type Props = {
  entries: { weight: number; recordedAt: number }[];
  isMetric: boolean;
};

const round1 = (value: number) => Math.round(value * 10) / 10;
const toDisplay = (kg: number, isMetric: boolean) =>
  round1(isMetric ? kg : kgToLbs(kg));

export default function WeightHistoryChart({ entries, isMetric }: Props) {
  const { theme } = useThemeContext();
  const [measured, setMeasured] = useState(0);

  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const next = Math.ceil(nativeEvent.layout.width);
    if (next && next !== measured) setMeasured(next);
  };

  const unit = isMetric ? "кг" : "lb";

  const chartWidth = Math.max(measured - Y_LABELS_WIDTH, 0);

  const layout = useMemo(() => {
    if (entries.length < 2 || !chartWidth) return null;

    const values = entries.map((e) => toDisplay(e.weight, isMetric));
    const min = Math.min(...values) - VERTICAL_PADDING;
    const max = Math.max(...values) + VERTICAL_PADDING;
    const range = max - min || 1;

    const stepX = chartWidth / (entries.length - 1);
    const points = values.map((value, i) => ({
      x: i * stepX,
      y: HEIGHT - ((value - min) / range) * HEIGHT,
    }));

    const line = Skia.Path.Make();
    points.forEach((p, i) => {
      if (i === 0) line.moveTo(p.x, p.y);
      else line.lineTo(p.x, p.y);
    });

    const yLabels = Array.from({ length: Y_LABEL_COUNT }, (_, i) =>
      round1(max - (range * i) / (Y_LABEL_COUNT - 1))
    );

    const xLabelStep = Math.max(
      Math.floor((entries.length - 1) / (X_LABEL_COUNT - 1)),
      1
    );
    const xLabels = entries
      .map((entry, i) => ({ entry, i }))
      .filter(({ i }) => i % xLabelStep === 0 || i === entries.length - 1)
      .map(({ entry, i }) => ({
        x: points[i].x,
        label: format(entry.recordedAt, "d MMM", { locale: ru }),
      }));

    return { line, points, yLabels, xLabels };
  }, [entries, chartWidth, isMetric]);

  const gridColor = getColor("foreground", 0.08, theme);
  const labelColor = getColor("mutedForeground", undefined, theme);
  const dotBorderColor = getColor("base", undefined, theme);

  const last = entries[entries.length - 1];

  return (
    <View style={styles.container} onLayout={onLayout}>
      <Text size="16" family="outfit" color={getColor("foreground", undefined, theme)}>
        История веса
      </Text>

      {entries.length < 2 ? (
        <View style={styles.empty}>
          {entries.length > 0 && (
            <Text size="14" color={getColor("foreground", undefined, theme)}>
              {`${toDisplay(last.weight, isMetric)} ${unit}, ${format(last.recordedAt, "d MMM", { locale: ru })}`}
            </Text>
          )}
          <Text size="14" color={labelColor}>
            График появится после второго взвешивания
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.row}>
            {measured > 0 && layout && (
              <View style={{ width: Y_LABELS_WIDTH, height: HEIGHT }}>
                {layout.yLabels.map((value, i) => (
                  <Text
                    key={i}
                    size="12"
                    family="outfit"
                    color={labelColor}
                    style={[
                      styles.yLabel,
                      {
                        top:
                          (HEIGHT * i) / (Y_LABEL_COUNT - 1) -
                          (i === 0 ? 0 : i === Y_LABEL_COUNT - 1 ? 14 : 7),
                      },
                    ]}
                  >
                    {value}
                  </Text>
                ))}
              </View>
            )}
            <Canvas style={{ width: chartWidth, height: HEIGHT }}>
              {layout && (
                <>
                  <Group>
                    {layout.yLabels.map((_, i) => {
                      const y = (HEIGHT * i) / (Y_LABEL_COUNT - 1);
                      const guide = Skia.Path.Make();
                      guide.moveTo(0, y);
                      guide.lineTo(chartWidth, y);
                      return (
                        <Path
                          key={`h-${i}`}
                          path={guide}
                          style="stroke"
                          strokeWidth={1}
                          color={gridColor}
                        >
                          <DashPathEffect intervals={[4, 4]} />
                        </Path>
                      );
                    })}
                  </Group>
                  <Path
                    path={layout.line}
                    style="stroke"
                    strokeWidth={STROKE_WIDTH}
                    strokeCap="round"
                    strokeJoin="round"
                    color={WEIGHT_COLOR}
                  />
                  {layout.points.map((p, i) => (
                    <Group key={`d-${i}`}>
                      <Circle
                        cx={p.x}
                        cy={p.y}
                        r={DOT_RADIUS + DOT_BORDER_WIDTH}
                        color={dotBorderColor}
                      />
                      <Circle cx={p.x} cy={p.y} r={DOT_RADIUS} color={WEIGHT_COLOR} />
                    </Group>
                  ))}
                </>
              )}
            </Canvas>
          </View>
          {measured > 0 && layout && (
            <View style={[styles.xLabels, { marginLeft: Y_LABELS_WIDTH }]}>
              {layout.xLabels.map(({ x, label }, i) => (
                <Text
                  key={i}
                  size="12"
                  family="outfit"
                  color={labelColor}
                  style={[
                    styles.xLabel,
                    {
                      left: Math.min(
                        Math.max(x - 24, 0),
                        Math.max(chartWidth - 48, 0)
                      ),
                    },
                  ]}
                >
                  {label}
                </Text>
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    gap: 12,
    marginBottom: 16,
  },
  empty: {
    gap: 4,
  },
  row: {
    flexDirection: "row",
  },
  yLabel: {
    position: "absolute",
    width: Y_LABELS_WIDTH - 8,
  },
  xLabels: {
    height: LABELS_HEIGHT,
  },
  xLabel: {
    position: "absolute",
    width: 48,
    textAlign: "center",
  },
});
