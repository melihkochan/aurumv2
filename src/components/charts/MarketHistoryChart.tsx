import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { AText } from '@/components/ui/AText';
import type { MarketHistoryPoint, MarketRange } from '@/domain/marketHistory';
import { formatMoney } from '@/domain/money';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';

interface MarketHistoryChartProps {
  points: MarketHistoryPoint[];
  range: MarketRange;
  decimals: boolean;
  avgCostMinor?: number;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

function formatAxisLabel(ts: number, range: MarketRange): string {
  const dt = new Date(ts);
  if (range === '24H') {
    return dt.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  }
  if (range === '1W') {
    return dt.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  }
  if (range === '1Y') {
    return dt.toLocaleDateString('tr-TR', { month: 'short', year: '2-digit' });
  }
  return dt.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
}

function formatInspectTimestamp(ts: number, range: MarketRange): string {
  const dt = new Date(ts);
  if (range === '24H' || range === '1W') {
    const dayPart = dt.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
    const timePart = dt.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    return `${dayPart} · ${timePart}`;
  }
  return dt.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function MarketHistoryChart({
  points,
  range,
  decimals,
  avgCostMinor,
  loading = false,
  error = null,
  onRetry,
}: MarketHistoryChartProps) {
  const c = useColors();
  const [width, setWidth] = useState(330);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  useEffect(() => {
    setSelectedIdx(null);
  }, [points, range]);

  const chartHeight = 184;
  const padX = 8;
  const padTop = 18;
  const padBottom = 14;
  const innerH = chartHeight - padTop - padBottom;
  const innerW = Math.max(120, width - padX * 2);

  const isUp = useMemo(() => {
    if (points.length < 2) return true;
    return points[points.length - 1]!.closeMinor >= points[0]!.closeMinor;
  }, [points]);

  const trendColor = isUp ? c.pos : c.neg;

  const { coords, minVal, maxVal, avgCostY } = useMemo(() => {
    if (points.length === 0) {
      return { coords: [], minVal: 0, maxVal: 0, avgCostY: null as number | null };
    }
    const vals = points.map((p) => p.closeMinor);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(1, max - min);
    const flat = max === min;

    const mapped = points.map((pt, i) => {
      const x =
        points.length === 1
          ? padX + innerW / 2
          : padX + (i / (points.length - 1)) * innerW;
      const norm = flat ? 0.5 : (pt.closeMinor - min) / span;
      const y = padTop + (1 - norm) * innerH;
      return { x, y, pt };
    });

    let costY: number | null = null;
    if (
      typeof avgCostMinor === 'number' &&
      Number.isFinite(avgCostMinor) &&
      avgCostMinor > 0 &&
      avgCostMinor >= min &&
      avgCostMinor <= max &&
      !flat
    ) {
      const normCost = (avgCostMinor - min) / span;
      costY = padTop + (1 - normCost) * innerH;
    }

    return { coords: mapped, minVal: min, maxVal: max, avgCostY: costY };
  }, [points, innerW, innerH, avgCostMinor]);

  const { linePath, areaPath } = useMemo(() => {
    if (coords.length === 0) return { linePath: '', areaPath: '' };
    if (coords.length === 1) {
      const p = coords[0]!;
      return {
        linePath: `M ${padX} ${p.y.toFixed(1)} L ${(width - padX).toFixed(1)} ${p.y.toFixed(1)}`,
        areaPath: `M ${padX} ${p.y.toFixed(1)} L ${(width - padX).toFixed(1)} ${p.y.toFixed(1)} L ${(width - padX).toFixed(1)} ${chartHeight} L ${padX} ${chartHeight} Z`,
      };
    }

    const line = coords
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const first = coords[0]!;
    const last = coords[coords.length - 1]!;
    const area = `${line} L ${last.x.toFixed(1)} ${chartHeight} L ${first.x.toFixed(1)} ${chartHeight} Z`;
    return { linePath: line, areaPath: area };
  }, [coords, width]);

  const hitBandIndices = useMemo(() => {
    const n = points.length;
    if (n <= 0) return [];
    const maxBands = 28;
    if (n <= maxBands) return Array.from({ length: n }, (_, i) => i);
    const out: number[] = [];
    for (let b = 0; b < maxBands; b++) {
      out.push(Math.round((b / (maxBands - 1)) * (n - 1)));
    }
    return out;
  }, [points.length]);

  if (loading && points.length === 0) {
    return (
      <View
        style={{
          height: chartHeight + 48,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
        }}
      >
        <ActivityIndicator size="small" color={c.gold} />
        <AText weight="medium" muted style={{ fontSize: 12 }}>
          Grafik verileri yükleniyor...
        </AText>
      </View>
    );
  }

  if (error && points.length === 0) {
    return (
      <View
        style={{
          height: chartHeight + 48,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          paddingHorizontal: 16,
        }}
      >
        <AText weight="medium" muted style={{ fontSize: 12.5, textAlign: 'center' }}>
          {error}
        </AText>
        {onRetry ? (
          <Pressable
            onPress={onRetry}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 7,
              borderRadius: RADIUS.pill,
              backgroundColor: c.goldSoft,
              borderWidth: 1,
              borderColor: c.goldBorder,
            }}
          >
            <AText weight="semibold" style={{ fontSize: 12, color: c.gold }}>
              Tekrar Dene
            </AText>
          </Pressable>
        ) : null}
      </View>
    );
  }

  if (points.length === 0) return null;

  const activeIdx = selectedIdx !== null && selectedIdx < coords.length ? selectedIdx : coords.length - 1;
  const active = coords[activeIdx];
  const midIdx = Math.floor((points.length - 1) / 2);

  return (
    <View style={{ gap: 8 }}>
      {/* Seçili nokta inceleme satırı & aralık ekstremi */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 20 }}>
        <AText weight="medium" muted style={{ fontSize: 11.5 }}>
          {selectedIdx !== null && active
            ? formatInspectTimestamp(active.pt.ts, range)
            : 'Noktaya dokunarak geçmiş fiyatı incele'}
        </AText>
        {selectedIdx !== null && active ? (
          <AText weight="bold" tabular style={{ fontSize: 12.5, color: trendColor }}>
            {formatMoney(active.pt.closeMinor, { decimals })}
          </AText>
        ) : (
          <AText weight="medium" muted tabular style={{ fontSize: 11 }}>
            {formatMoney(minVal, { decimals })} – {formatMoney(maxVal, { decimals })}
          </AText>
        )}
      </View>

      <View
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 40 && Math.abs(w - width) > 2) setWidth(w);
        }}
        style={{ position: 'relative' }}
      >
        <Svg width={width} height={chartHeight}>
          <Defs>
            <LinearGradient id="aurumMarketAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor={trendColor} stopOpacity={c.dark ? 0.28 : 0.2} />
              <Stop offset="85%" stopColor={trendColor} stopOpacity={0.03} />
              <Stop offset="100%" stopColor={trendColor} stopOpacity={0} />
            </LinearGradient>
          </Defs>

          {/* Yatay kılavuz çizgileri */}
          {[padTop, padTop + innerH * 0.5, padTop + innerH].map((yPos, idx) => (
            <Line
              key={idx}
              x1={padX}
              y1={yPos}
              x2={width - padX}
              y2={yPos}
              stroke={c.border}
              strokeWidth={1}
              strokeDasharray="2 4"
            />
          ))}

          {/* Kullanıcının ortalama maliyet çizgisi */}
          {avgCostY !== null ? (
            <Line
              x1={padX}
              y1={avgCostY}
              x2={width - padX}
              y2={avgCostY}
              stroke={c.gold}
              strokeWidth={1.2}
              strokeDasharray="4 4"
            />
          ) : null}

          {areaPath ? <Path d={areaPath} fill="url(#aurumMarketAreaGrad)" /> : null}
          {linePath ? (
            <Path
              d={linePath}
              fill="none"
              stroke={trendColor}
              strokeWidth={2.2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}

          {selectedIdx !== null && active ? (
            <Line
              x1={active.x}
              y1={6}
              x2={active.x}
              y2={chartHeight}
              stroke={c.goldBorder}
              strokeWidth={1.2}
              strokeDasharray="3 3"
            />
          ) : null}

          {active ? (
            <>
              <Circle cx={active.x} cy={active.y} r={6.5} fill={trendColor} fillOpacity={0.22} />
              <Circle cx={active.x} cy={active.y} r={3.6} fill={trendColor} stroke={c.bg} strokeWidth={1.6} />
            </>
          ) : null}
        </Svg>

        {/* Ortalama maliyet etiketi */}
        {avgCostY !== null && avgCostMinor ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              right: 8,
              top: Math.max(4, Math.min(chartHeight - 20, avgCostY - 11)),
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderRadius: RADIUS.sm,
              backgroundColor: c.surface2,
              borderWidth: 1,
              borderColor: c.goldBorder,
            }}
          >
            <AText weight="semibold" tabular style={{ fontSize: 9.5, color: c.gold }}>
              Ort. maliyet {formatMoney(avgCostMinor, { decimals })}
            </AText>
          </View>
        ) : null}

        {/* Etkileşimli dokunma dilimleri */}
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
          {hitBandIndices.map((ptIdx, bandIdx) => (
            <Pressable
              key={`${bandIdx}-${ptIdx}`}
              accessibilityLabel={`${formatInspectTimestamp(points[ptIdx]!.ts, range)} fiyatı`}
              onPress={() => setSelectedIdx((cur) => (cur === ptIdx ? null : ptIdx))}
              style={{ flex: 1 }}
            />
          ))}
        </View>
      </View>

      {/* X ekseni başlangıç / orta / bitiş etiketleri */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 }}>
        <AText weight="medium" muted tabular style={{ fontSize: 10.5 }}>
          {formatAxisLabel(points[0]!.ts, range)}
        </AText>
        {points.length > 2 ? (
          <AText weight="medium" muted tabular style={{ fontSize: 10.5 }}>
            {formatAxisLabel(points[midIdx]!.ts, range)}
          </AText>
        ) : null}
        <AText weight="medium" muted tabular style={{ fontSize: 10.5 }}>
          {formatAxisLabel(points[points.length - 1]!.ts, range)}
        </AText>
      </View>
    </View>
  );
}
