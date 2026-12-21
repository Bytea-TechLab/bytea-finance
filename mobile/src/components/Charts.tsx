// Graficos nativos em react-native-svg (zero WebView).
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import type { BreakdownItem, YearlyMonthRow } from '../types';
import { formatCents } from '../utils/money';
import { monthShortLabel } from '../utils/date';
import { useTheme } from '../context/ThemeContext';

export function DonutChart({
  items,
  totalCents,
  size = 188,
}: {
  items: BreakdownItem[];
  totalCents: number;
  size?: number;
}) {
  const { colors } = useTheme();
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;

  return (
    <View style={styles.donutContainer}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size}>
          <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={colors.surface2}
              strokeWidth={strokeWidth}
              fill="none"
            />
            {items.map((item, idx) => {
              const frac = totalCents > 0 ? item.amount_cents / totalCents : 0;
              const segLen = Math.max(2, frac * circumference - 4);
              const dashArray = `${segLen} ${circumference}`;
              const dashOffset = -offset;
              offset += frac * circumference;
              return (
                <Circle
                  key={`${item.id ?? idx}`}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  stroke={item.color || colors.accent}
                  strokeWidth={strokeWidth}
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="round"
                  fill="none"
                />
              );
            })}
          </G>
        </Svg>
        <View style={styles.donutCenter} pointerEvents="none">
          <Text style={[styles.donutTotal, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
            {formatCents(totalCents)}
          </Text>
          <Text style={[styles.donutLabel, { color: colors.muted }]}>Total gasto</Text>
        </View>
      </View>

      <View style={styles.legendWrap}>
        {items.slice(0, 6).map((item, idx) => (
          <View key={`${item.id ?? idx}`} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: item.color || colors.accent }]} />
            <Text style={[styles.legendText, { color: colors.muted }]}>
              {item.name} ({item.percent.toFixed(0)}%)
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function HorizontalBarList({ items }: { items: BreakdownItem[] }) {
  const { colors } = useTheme();
  const max = Math.max(1, ...items.map((i) => i.amount_cents));

  return (
    <View style={{ gap: 12 }}>
      {items.map((item, idx) => {
        const widthPct = Math.max(4, Math.round((item.amount_cents / max) * 100));
        return (
          <View key={`${item.id ?? idx}`} style={{ gap: 6 }}>
            <View style={styles.barHeader}>
              <View style={styles.barTitleRow}>
                <View style={[styles.dot, { backgroundColor: item.color || colors.accent }]} />
                <Text style={[styles.barName, { color: colors.text }]}>{item.name}</Text>
              </View>
              <Text style={[styles.barVal, { color: colors.text }]}>
                {formatCents(item.amount_cents)} ({item.percent.toFixed(0)}%)
              </Text>
            </View>
            <View style={[styles.barTrack, { backgroundColor: colors.surface2 }]}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${widthPct}%`,
                    backgroundColor: idx === 0 ? colors.ink : idx === 1 ? colors.accent : item.color || colors.accent,
                  },
                ]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function CumulativeLineChart({
  current,
  previous,
  height = 160,
}: {
  current: Array<number | null>;
  previous: Array<number | null>;
  height?: number;
}) {
  const { colors } = useTheme();
  const width = 300;
  const pad = 12;
  const vals = [...current, ...previous].filter((v): v is number => v !== null);
  const maxVal = Math.max(100, ...vals);
  const len = Math.max(current.length, previous.length, 2);

  const buildPath = (series: Array<number | null>): string => {
    let d = '';
    series.forEach((v, i) => {
      if (v === null) return;
      const x = pad + (i / (len - 1)) * (width - pad * 2);
      const y = height - pad - (v / maxVal) * (height - pad * 2);
      d += d === '' ? `M ${x} ${y}` : ` L ${x} ${y}`;
    });
    return d;
  };

  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke={colors.border} strokeWidth={1} />
        <Line x1={pad} y1={height / 2} x2={width - pad} y2={height / 2} stroke={colors.border} strokeDasharray="4 4" strokeWidth={1} />
        <Path d={buildPath(previous)} stroke={colors.mutedSoft} strokeWidth={2} strokeDasharray="5 4" fill="none" />
        <Path d={buildPath(current)} stroke={colors.accent} strokeWidth={3} fill="none" />
      </Svg>
    </View>
  );
}

export function YearlyBarChart({ months, height = 160 }: { months: YearlyMonthRow[]; height?: number }) {
  const { colors } = useTheme();
  const width = 320;
  const padBottom = 22;
  const padTop = 10;
  const chartH = height - padBottom - padTop;
  const maxVal = Math.max(
    100,
    ...months.flatMap((m) => [m.income_cents, m.expense_cents])
  );
  const slotW = width / 12;

  return (
    <View style={{ width: '100%' }}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Line x1={0} y1={height - padBottom} x2={width} y2={height - padBottom} stroke={colors.border} strokeWidth={1} />
        {months.map((m, idx) => {
          const baseX = idx * slotW + 4;
          const incH = (m.income_cents / maxVal) * chartH;
          const expH = (m.expense_cents / maxVal) * chartH;
          return (
            <G key={m.month}>
              <Rect
                x={baseX}
                y={height - padBottom - incH}
                width={slotW * 0.34}
                height={Math.max(0, incH)}
                rx={3}
                fill={colors.ok}
              />
              <Rect
                x={baseX + slotW * 0.38}
                y={height - padBottom - expH}
                width={slotW * 0.34}
                height={Math.max(0, expH)}
                rx={3}
                fill={colors.coral}
              />
            </G>
          );
        })}
      </Svg>
      <View style={styles.monthAxisRow}>
        {months.map((m) => (
          <Text key={m.month} style={[styles.monthAxisLabel, { color: colors.muted }]}>
            {monthShortLabel(m.month_number).slice(0, 1)}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  donutContainer: { alignItems: 'center', gap: 14 },
  donutCenter: { position: 'absolute', alignItems: 'center', paddingHorizontal: 24 },
  donutTotal: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  donutLabel: { fontSize: 12, marginTop: 2 },
  legendWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { fontSize: 12 },
  dot: { width: 9, height: 9, borderRadius: 999 },
  barHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  barTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barName: { fontSize: 14, fontWeight: '500' },
  barVal: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  barTrack: { height: 10, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
  monthAxisRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6, marginTop: 2 },
  monthAxisLabel: { fontSize: 11, width: 20, textAlign: 'center' },
});
