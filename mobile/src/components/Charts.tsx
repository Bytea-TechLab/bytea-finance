// Graficos nativos em react-native-svg com curvas suaves, gradientes e alta legibilidade (zero WebView).
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { BreakdownItem, YearlyMonthRow } from '../types';
import { formatCents } from '../utils/money';
import { monthShortLabel } from '../utils/date';
import { useTheme } from '../context/ThemeContext';

function compactBrl(cents: number): string {
  const val = cents / 100;
  if (Math.abs(val) >= 1000) {
    return `R$ ${(val / 1000).toFixed(1).replace('.', ',')}k`;
  }
  return `R$ ${Math.round(val)}`;
}

export function DonutChart({
  items,
  totalCents,
  size = 196,
}: {
  items: BreakdownItem[];
  totalCents: number;
  size?: number;
}) {
  const { colors } = useTheme();
  const strokeWidth = 24;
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
              const segLen = Math.max(3, frac * circumference - 5);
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
          <View key={`${item.id ?? idx}`} style={[styles.legendChip, { backgroundColor: colors.surface2 }]}>
            <View style={[styles.dot, { backgroundColor: item.color || colors.accent }]} />
            <Text style={[styles.legendText, { color: colors.text }]}>
              {item.name}
            </Text>
            <Text style={[styles.legendPct, { color: colors.muted }]}>
              {item.percent.toFixed(0)}%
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
        const widthPct = Math.max(5, Math.round((item.amount_cents / max) * 100));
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
                    backgroundColor: idx === 0 ? colors.accent : item.color || colors.accent,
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

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const midX = (p0.x + p1.x) / 2;
    d += ` C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export function CumulativeLineChart({
  current,
  previous,
  height = 172,
}: {
  current: Array<number | null>;
  previous: Array<number | null>;
  height?: number;
}) {
  const { colors } = useTheme();
  const width = 310;
  const padX = 12;
  const padY = 14;
  const vals = [...current, ...previous].filter((v): v is number => v !== null);
  const maxVal = Math.max(100, ...vals);
  const len = Math.max(current.length, previous.length, 2);

  const toPoints = (series: Array<number | null>) =>
    series
      .map((v, i) => {
        if (v === null) return null;
        return {
          x: padX + (i / (len - 1)) * (width - padX * 2),
          y: height - padY - (v / maxVal) * (height - padY * 2),
        };
      })
      .filter((p): p is { x: number; y: number } => p !== null);

  const currPts = toPoints(current);
  const prevPts = toPoints(previous);
  const currPath = buildSmoothPath(currPts);
  const prevPath = buildSmoothPath(prevPts);
  const areaPath =
    currPts.length >= 2
      ? `${currPath} L ${currPts[currPts.length - 1].x} ${height - padY} L ${currPts[0].x} ${height - padY} Z`
      : '';
  const lastPt = currPts.length > 0 ? currPts[currPts.length - 1] : null;

  return (
    <View style={{ width: '100%', gap: 4 }}>
      <View style={styles.axisMetaRow}>
        <Text style={[styles.axisHint, { color: colors.muted }]}>Topo: {compactBrl(maxVal)}</Text>
        <Text style={[styles.axisHint, { color: colors.muted }]}>Mês atual vs anterior</Text>
      </View>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="byteaAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.accent} stopOpacity="0.34" />
            <Stop offset="1" stopColor={colors.accent} stopOpacity="0.0" />
          </LinearGradient>
        </Defs>
        <Line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke={colors.border} strokeWidth={1} />
        <Line x1={padX} y1={height / 2} x2={width - padX} y2={height / 2} stroke={colors.border} strokeDasharray="4 4" strokeWidth={1} />
        <Line x1={padX} y1={padY} x2={width - padX} y2={padY} stroke={colors.border} strokeDasharray="4 4" strokeWidth={1} />
        {prevPath ? <Path d={prevPath} stroke={colors.mutedSoft} strokeWidth={2} strokeDasharray="5 4" fill="none" /> : null}
        {areaPath ? <Path d={areaPath} fill="url(#byteaAreaGrad)" /> : null}
        {currPath ? <Path d={currPath} stroke={colors.accent} strokeWidth={3} strokeLinecap="round" fill="none" /> : null}
        {lastPt ? (
          <G>
            <Circle cx={lastPt.x} cy={lastPt.y} r={7} fill={colors.accent} opacity={0.22} />
            <Circle cx={lastPt.x} cy={lastPt.y} r={4} fill={colors.accent} stroke="#ffffff" strokeWidth={1.8} />
          </G>
        ) : null}
      </Svg>
    </View>
  );
}

export function YearlyBarChart({ months, height = 172 }: { months: YearlyMonthRow[]; height?: number }) {
  const { colors } = useTheme();
  const width = 320;
  const padBottom = 22;
  const padTop = 12;
  const chartH = height - padBottom - padTop;
  const maxVal = Math.max(
    100,
    ...months.flatMap((m) => [m.income_cents, m.expense_cents])
  );
  const slotW = width / 12;

  return (
    <View style={{ width: '100%', gap: 4 }}>
      <View style={styles.axisMetaRow}>
        <Text style={[styles.axisHint, { color: colors.muted }]}>Pico: {compactBrl(maxVal)}</Text>
        <View style={styles.miniLegend}>
          <View style={[styles.dot, { backgroundColor: colors.ok }]} />
          <Text style={[styles.axisHint, { color: colors.muted }]}>Receitas</Text>
          <View style={[styles.dot, { backgroundColor: colors.coral, marginLeft: 6 }]} />
          <Text style={[styles.axisHint, { color: colors.muted }]}>Despesas</Text>
        </View>
      </View>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="incBarGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.ok} stopOpacity="1" />
            <Stop offset="1" stopColor={colors.ok} stopOpacity="0.65" />
          </LinearGradient>
          <LinearGradient id="expBarGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.coral} stopOpacity="1" />
            <Stop offset="1" stopColor={colors.coral} stopOpacity="0.65" />
          </LinearGradient>
        </Defs>
        <Line x1={0} y1={height - padBottom} x2={width} y2={height - padBottom} stroke={colors.border} strokeWidth={1} />
        <Line x1={0} y1={padTop + chartH / 2} x2={width} y2={padTop + chartH / 2} stroke={colors.border} strokeDasharray="4 4" strokeWidth={1} />
        {months.map((m, idx) => {
          const baseX = idx * slotW + 3;
          const incH = (m.income_cents / maxVal) * chartH;
          const expH = (m.expense_cents / maxVal) * chartH;
          return (
            <G key={m.month}>
              <Rect
                x={baseX}
                y={height - padBottom - incH}
                width={slotW * 0.36}
                height={Math.max(0, incH)}
                rx={4}
                fill="url(#incBarGrad)"
              />
              <Rect
                x={baseX + slotW * 0.4}
                y={height - padBottom - expH}
                width={slotW * 0.36}
                height={Math.max(0, expH)}
                rx={4}
                fill="url(#expBarGrad)"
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
  donutTotal: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  donutLabel: { fontSize: 12, marginTop: 2 },
  legendWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  legendChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  legendText: { fontSize: 12, fontWeight: '600' },
  legendPct: { fontSize: 11, fontVariant: ['tabular-nums'] },
  dot: { width: 9, height: 9, borderRadius: 999 },
  barHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  barTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barName: { fontSize: 14, fontWeight: '500' },
  barVal: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  barTrack: { height: 10, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999 },
  axisMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  axisHint: { fontSize: 11, fontWeight: '500' },
  miniLegend: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  monthAxisRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6, marginTop: 2 },
  monthAxisLabel: { fontSize: 11, width: 20, textAlign: 'center', fontWeight: '600' },
});
