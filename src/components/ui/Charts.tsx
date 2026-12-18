/**
 * Lightweight SVG charts (no external dependency).
 * Both rely on react-native-svg (already a dependency) which the existing
 * ProgressBar component uses, so it's safe to import here.
 *
 * NOTE: SVG element props (fill/stroke/strokeWidth/...) are NOT React Native
 * view styles, so we do NOT pass them through StyleSheet.create — we use plain
 * objects and the theme tokens directly.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Line, Path, Rect, Circle, Text } from 'react-native-svg';
import { useTheme, useThemedStyles } from '@/theme';

interface BarChartProps {
  data: { label: string; value: number }[];
  goal?: number;
  height?: number;
  color?: string;
  testID?: string;
}

/** Vertical bar chart with an optional goal line. */
export const BarChart = ({ data, goal, height = 160, color, testID }: BarChartProps) => {
  const theme = useTheme();
  const barColor = color || theme.theme.colors.primary;
  const track = theme.theme.colors.borderLight;
  const goalColor = theme.theme.colors.error;
  const labelColor = theme.theme.colors.textTertiary;

  const W = Math.max(data.length * 44, 240);
  const max = Math.max(goal || 0, ...data.map((d) => d.value), 1);
  const padTop = 18;
  const padBottom = 26;
  const chartH = height - padTop - padBottom;
  const barW = 22;
  const gap = (W - data.length * barW) / (data.length + 1);

  const wrap = useThemedStyles((t) => ({
    container: { backgroundColor: t.colors.surface, borderRadius: t.borderRadius.lg, padding: t.spacing[3] },
  }));

  return (
    <View style={wrap.container} testID={testID}>
      <Svg width="100%" height={height} viewBox={`0 0 ${W} ${height}`}>
        {goal ? (
          <Line
            x1={0}
            y1={padTop + chartH - (goal / max) * chartH}
            x2={W}
            y2={padTop + chartH - (goal / max) * chartH}
            stroke={goalColor}
            strokeWidth={1.5}
            strokeDasharray="4 3"
          />
        ) : null}
        {data.map((d, i) => {
          const h = (d.value / max) * chartH;
          const x = gap + i * (barW + gap);
          const y = padTop + chartH - h;
          return (
            <React.Fragment key={i}>
              <Rect x={x} y={y} width={barW} height={h} rx={4} fill={barColor} />
              <Text x={x + barW / 2} y={height - 8} textAnchor="middle" fill={labelColor} fontSize={10}>
                {d.label}
              </Text>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
};

interface LineChartProps {
  data: { label: string; value: number }[];
  height?: number;
  color?: string;
  unit?: string;
  testID?: string;
}

/** Simple line/area chart with a dot per point. */
export const LineChart = ({ data, height = 180, color, unit = '', testID }: LineChartProps) => {
  const theme = useTheme();
  const lineColor = color || theme.theme.colors.primary;
  const labelColor = theme.theme.colors.textTertiary;

  const W = Math.max(data.length * 50, 240);
  const padTop = 18;
  const padBottom = 26;
  const chartH = height - padTop - padBottom;
  const max = Math.max(...data.map((d) => d.value), 1);
  const min = Math.min(...data.map((d) => d.value), 0);
  const range = max - min || 1;
  const stepX = W / Math.max(data.length - 1, 1);

  const points = data.map((d, i) => {
    const x = i * stepX;
    const y = padTop + chartH - ((d.value - min) / range) * chartH;
    return { x, y, d };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  const areaPath = `${linePath} L${points[points.length - 1].x},${padTop + chartH} L${points[0].x},${padTop + chartH} Z`;

  const wrap = useThemedStyles((t) => ({
    container: { backgroundColor: t.colors.surface, borderRadius: t.borderRadius.lg, padding: t.spacing[3] },
  }));

  return (
    <View style={wrap.container} testID={testID}>
      <Svg width="100%" height={height} viewBox={`0 0 ${W} ${height}`}>
        <Path d={areaPath} fill={lineColor} opacity={0.12} />
        <Path d={linePath} stroke={lineColor} strokeWidth={2.5} fill="none" />
        {points.map((p, i) => (
          <React.Fragment key={i}>
            <Circle cx={p.x} cy={p.y} r={3.5} fill={lineColor} />
            <Text x={p.x} y={height - 8} textAnchor="middle" fill={labelColor} fontSize={10}>
              {p.d.label}
            </Text>
          </React.Fragment>
        ))}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({});
