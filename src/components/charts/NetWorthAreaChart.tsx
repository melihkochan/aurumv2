import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { AText } from '@/components/ui/AText';
import { TR_MONTHS } from '@/domain/dates';
import type { MonthPoint } from '@/domain/engine';
import { formatMoney } from '@/domain/money';
import { useColors } from '@/theme/colors';

interface NetWorthAreaChartProps {
  currentNetWorthMinor: number;
  history: MonthPoint[];
  hidden?: boolean;
}

interface SeriesPoint {
  month: string;
  label: string;
  fullLabel: string;
  valueMinor: number;
  netMinor: number;
}

export function NetWorthAreaChart({
  currentNetWorthMinor,
  history,
  hidden = false,
}: NetWorthAreaChartProps) {
  const c = useColors();
  const [width, setWidth] = useState(330);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const series = useMemo<SeriesPoint[]>(() => {
    if (history.length === 0) return [];
    // Sondan geriye aylık net akış farklarıyla geçmiş net varlık eğrisini türet.
    const out: SeriesPoint[] = new Array(history.length);
    let running = currentNetWorthMinor;
    for (let i = history.length - 1; i >= 0; i--) {
      const pt = history[i]!;
      const mIdx = Number(pt.month.slice(5, 7)) - 1;
      const monthName = TR_MONTHS[mIdx] ?? pt.month;
      const netMinor = pt.incomeMinor - pt.expenseMinor;
      out[i] = {
        month: pt.month,
        label: monthName.slice(0, 3).toLocaleUpperCase('tr-TR'),
        fullLabel: monthName,
        valueMinor: running,
        netMinor,
      };
      running = running - netMinor;
    }
    return out;
  }, [currentNetWorthMinor, history]);

  const chartHeight = 132;
  const padX = 10;
  const padTop = 16;
  const padBottom = 10;
  const innerH = chartHeight - padTop - padBottom;
  const innerW = Math.max(120, width - padX * 2);

  const coords = useMemo(() => {
    if (series.length === 0) return [];
    const vals = series.map((s) => s.valueMinor);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(1, max - min);
    // Düz seri durumunda çizgiyi ortada dengeli tut
    const flat = max === min;

    return series.map((pt, i) => {
      const x =
        series.length === 1
          ? padX + innerW / 2
          : padX + (i / (series.length - 1)) * innerW;
      const norm = flat ? 0.5 : (pt.valueMinor - min) / span;
      const y = padTop + (1 - norm) * innerH;
      return { x, y, pt };
    });
  }, [series, innerW, innerH]);

  const { linePath, areaPath } = useMemo(() => {
    if (coords.length === 0) return { linePath: '', areaPath: '' };
    if (coords.length === 1) {
      const p = coords[0]!;
      return {
        linePath: `M ${padX} ${p.y} L ${width - padX} ${p.y}`,
        areaPath: `M ${padX} ${p.y} L ${width - padX} ${p.y} L ${width - padX} ${chartHeight} L ${padX} ${chartHeight} Z`,
      };
    }

    // Keskin ama dengeli fintech çizgisi (küçük yumuşak kırılımlar)
    const lineParts = coords.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    const line = lineParts.join(' ');
    const first = coords[0]!;
    const last = coords[coords.length - 1]!;
    const area = `${line} L ${last.x.toFixed(1)} ${chartHeight} L ${first.x.toFixed(1)} ${chartHeight} Z`;
    return { linePath: line, areaPath: area };
  }, [coords, width]);

  if (series.length === 0) return null;

  const activeIdx = selectedIdx !== null && selectedIdx < coords.length ? selectedIdx : coords.length - 1;
  const active = coords[activeIdx];

  return (
    <View style={{ gap: 8 }}>
      {active ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 18 }}>
          <AText weight="medium" muted style={{ fontSize: 11.5 }}>
            {selectedIdx !== null ? `${active.pt.fullLabel} sonu` : '6 aylık net seyir'}
          </AText>
          <AText
            weight="semibold"
            tabular
            style={{
              fontSize: 12,
              color:
                selectedIdx !== null
                  ? c.gold
                  : active.pt.netMinor >= 0
                    ? c.pos
                    : c.neg,
            }}
          >
            {selectedIdx !== null
              ? formatMoney(active.pt.valueMinor, { decimals: false, hidden })
              : `Bu ay ${formatMoney(active.pt.netMinor, { decimals: false, signed: true, hidden })}`}
          </AText>
        </View>
      ) : null}

      <View
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 40 && Math.abs(w - width) > 2) setWidth(w);
        }}
        style={{ position: 'relative' }}
      >
        <Svg width={width} height={chartHeight}>
          <Defs>
            <LinearGradient id="aurumAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={c.gold} stopOpacity={c.dark ? 0.24 : 0.18} />
              <Stop offset="85%" stopColor={c.gold} stopOpacity={0.02} />
              <Stop offset="100%" stopColor={c.gold} stopOpacity={0} />
            </LinearGradient>
          </Defs>

          {coords.map((pt, idx) => (
            <Line
              key={pt.pt.month}
              x1={pt.x}
              y1={6}
              x2={pt.x}
              y2={chartHeight}
              stroke={idx === activeIdx && selectedIdx !== null ? c.goldBorder : c.border}
              strokeWidth={1}
              strokeDasharray="2 4"
            />
          ))}

          {areaPath ? <Path d={areaPath} fill="url(#aurumAreaGrad)" /> : null}
          {linePath ? (
            <Path
              d={linePath}
              fill="none"
              stroke={c.gold}
              strokeWidth={1.9}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}

          {active ? (
            <>
              <Circle cx={active.x} cy={active.y} r={6} fill={c.goldSoft} />
              <Circle cx={active.x} cy={active.y} r={3.2} fill={c.gold} stroke={c.bg} strokeWidth={1.5} />
            </>
          ) : null}
        </Svg>

        {/* Etkileşimli ay seçim sütunları */}
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            flexDirection: 'row',
          }}
        >
          {series.map((pt, idx) => (
            <Pressable
              key={pt.month}
              accessibilityLabel={`${pt.fullLabel} verisi`}
              onPress={() => setSelectedIdx((cur) => (cur === idx ? null : idx))}
              style={{ flex: 1 }}
            />
          ))}
        </View>
      </View>

      {/* Ay etiketleri */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 }}>
        {series.map((pt, idx) => {
          const isSelected = selectedIdx === idx || (selectedIdx === null && idx === series.length - 1);
          return (
            <Pressable
              key={pt.month}
              onPress={() => setSelectedIdx((cur) => (cur === idx ? null : idx))}
              style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }}
            >
              <AText
                weight={isSelected ? 'bold' : 'medium'}
                style={{
                  fontSize: 10.5,
                  letterSpacing: 0.4,
                  color: isSelected ? c.gold : c.muted,
                }}
              >
                {pt.label}
              </AText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
