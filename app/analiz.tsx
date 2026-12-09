import { BarChart3, ChevronDown, ChevronUp, FileDown, PieChart } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import { ChartContainer } from '@/components/charts/ChartContainer';
import { AText } from '@/components/ui/AText';
import { Segmented } from '@/components/ui/Controls';
import { Money } from '@/components/ui/Money';
import { DetailPageHeader, HeaderActionPill } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard, ProgressBar } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { TintIcon } from '@/components/ui/TintIcon';
import { TR_MONTHS } from '@/domain/dates';
import { cashflowHistory, categoryBreakdown, subcategoryBreakdown } from '@/domain/engine';
import { ASSETS } from '@/domain/market';
import { formatMoney } from '@/domain/money';
import { useAurum } from '@/store/useAurum';
import { useDerived } from '@/store/useDerived';
import { useUi } from '@/store/useUi';
import { tintFor, useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

export default function AnalizScreen() {
  const c = useColors();
  const transactions = useAurum((s) => s.transactions);
  const categories = useAurum((s) => s.categories);
  const lots = useAurum((s) => s.lots);
  const debts = useAurum((s) => s.debts);
  const hidden = useAurum((s) => s.profile.hideBalances);
  const openReportExport = useUi((s) => s.openReportExport);
  const d = useDerived();

  const [period, setPeriod] = useState<'3' | '6' | '12'>('6');
  const [expandedCatId, setExpandedCatId] = useState<string | null>(null);
  const monthsCount = Number(period);
  const history = useMemo(
    () => cashflowHistory(transactions, d.month, monthsCount, lots, debts),
    [transactions, lots, debts, d.month, monthsCount],
  );
  const [selectedIdx, setSelectedIdx] = useState<number>(5);
  const safeIdx = history.length > 0 ? Math.min(selectedIdx, history.length - 1) : 0;

  const maxBar = useMemo(
    () => Math.max(1, ...history.map((p) => Math.max(p.incomeMinor, p.expenseMinor))),
    [history],
  );
  const shares = useMemo(
    () => categoryBreakdown(transactions, categories, d.month, 'expense', lots, debts),
    [transactions, categories, lots, d.month],
  );

  const savingsRate =
    d.cf.incomeMinor > 0
      ? Math.max(-100, Math.round(((d.cf.incomeMinor - d.cf.expenseMinor) / d.cf.incomeMinor) * 100))
      : 0;

  const { cashMinor, goldMinor, fxMinor } = useMemo(() => {
    let gold = 0;
    let fx = 0;
    for (const h of d.valued) {
      if (ASSETS[h.assetKey].group === 'gold') gold += h.marketValueMinor;
      else fx += h.marketValueMinor;
    }
    return { cashMinor: Math.max(0, d.nw.liquidMinor), goldMinor: gold, fxMinor: fx };
  }, [d.nw.liquidMinor, d.valued]);
  const allocTotal = Math.max(1, cashMinor + goldMinor + fxMinor);

  const chartHeight = 136;
  const activePt = history[safeIdx] ?? history[history.length - 1];
  const activeMonthName = activePt ? TR_MONTHS[Number(activePt.month.slice(5, 7)) - 1] ?? activePt.month : '';

  return (
    <Screen
      tabs={false}
      header={
        <DetailPageHeader
          title="Analiz"
          subtitle="Nakit akışı, varlık dağılımı ve rapor"
          right={
            <HeaderActionPill
              label="PDF Rapor"
              icon={<FileDown size={14} color={c.gold} strokeWidth={2.1} />}
              onPress={openReportExport}
              accessibilityLabel="PDF Rapor Dışa Aktar"
            />
          }
        />
      }
    >
      <Segmented
        options={[
          { key: '3', label: '3 Ay' },
          { key: '6', label: '6 Ay' },
          { key: '12', label: '12 Ay' },
        ]}
        value={period}
        onChange={(next) => {
          setPeriod(next);
          setSelectedIdx(Number(next) - 1);
        }}
      />

      {/* KPI Şeridi */}
      <Panel padding={SPACING.base}>
        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1, gap: 4, paddingRight: SPACING.md }}>
            <AText weight="medium" muted style={{ fontSize: 12 }}>
              Tasarruf oranı
            </AText>
            <AText weight="bold" tabular style={{ fontSize: 28, letterSpacing: -0.6, color: savingsRate >= 0 ? c.pos : c.neg }}>
              %{savingsRate}
            </AText>
            <AText weight="medium" muted style={{ fontSize: 11.5 }}>
              Kalan: {formatMoney(d.cf.netMinor, { decimals: false, signed: true, hidden })}
            </AText>
          </View>
          <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
          <View style={{ flex: 1, gap: 4, paddingLeft: SPACING.base }}>
            <AText weight="medium" muted style={{ fontSize: 12 }}>
              Bu ay toplam gider
            </AText>
            <Money minor={d.cf.expenseMinor} size={22} weight="bold" tone="neg" decimals={false} />
            <AText weight="medium" muted style={{ fontSize: 11.5 }}>
              {shares.length} aktif kategori
            </AText>
          </View>
        </View>
      </Panel>

      {/* Etkileşimli Gelir / Gider Grafiği */}
      <ChartContainer
        title={`Son ${monthsCount} ay`}
        icon={<BarChart3 size={16} color={c.gold} />}
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.pos }} />
              <AText weight="medium" muted style={{ fontSize: 11 }}>
                Gelir
              </AText>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.neg }} />
              <AText weight="medium" muted style={{ fontSize: 11 }}>
                Gider
              </AText>
            </View>
          </View>
        }
      >
        {activePt ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: RADIUS.sm,
              backgroundColor: c.surface2,
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            <AText weight="semibold" style={{ fontSize: 12, color: c.gold }}>
              {activeMonthName}
            </AText>
            <AText weight="medium" muted tabular style={{ fontSize: 11.5 }}>
              +{formatMoney(activePt.incomeMinor, { decimals: false, hidden })} · −
              {formatMoney(activePt.expenseMinor, { decimals: false, hidden })}
            </AText>
            <Money
              minor={activePt.incomeMinor - activePt.expenseMinor}
              size={12.5}
              weight="bold"
              tone="auto"
              signed
              decimals={false}
            />
          </View>
        ) : null}

        <View style={{ position: 'relative', paddingTop: 4 }}>
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 4, height: chartHeight }}>
            <Svg width="100%" height={chartHeight}>
              {[0.25, 0.5, 0.75].map((ratio) => (
                <Line
                  key={ratio}
                  x1="0"
                  y1={Math.round(chartHeight * ratio)}
                  x2="100%"
                  y2={Math.round(chartHeight * ratio)}
                  stroke={c.border}
                  strokeWidth={1}
                  strokeDasharray="3 4"
                />
              ))}
            </Svg>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            {history.map((pt, idx) => {
              const mIdx = Number(pt.month.slice(5, 7)) - 1;
              const label = (TR_MONTHS[mIdx] ?? pt.month).slice(0, 3);
              const incH = Math.max(4, Math.round((pt.incomeMinor / maxBar) * chartHeight));
              const expH = Math.max(4, Math.round((pt.expenseMinor / maxBar) * chartHeight));
              const selected = idx === selectedIdx;
              return (
                <Pressable
                  key={pt.month}
                  onPress={() => setSelectedIdx(idx)}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    gap: 8,
                    paddingVertical: 4,
                    borderRadius: RADIUS.sm,
                    backgroundColor: selected ? c.goldSoft : 'transparent',
                  }}
                >
                  <Svg width={28} height={chartHeight}>
                    <Rect x={2} y={chartHeight - incH} width={10} height={incH} rx={3} fill={pt.incomeMinor > 0 ? c.pos : c.surface3} />
                    <Rect x={16} y={chartHeight - expH} width={10} height={expH} rx={3} fill={pt.expenseMinor > 0 ? c.neg : c.surface3} />
                  </Svg>
                  <AText weight={selected ? 'bold' : 'medium'} style={{ fontSize: 11, color: selected ? c.gold : c.muted }}>
                    {label}
                  </AText>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ChartContainer>

      {/* Varlık Dağılımı */}
      <ChartContainer title="Varlık dağılımı" icon={<PieChart size={16} color={c.gold} />}>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: c.surface3, flexDirection: 'row', overflow: 'hidden' }}>
          {cashMinor > 0 ? <View style={{ width: `${(cashMinor / allocTotal) * 100}%`, backgroundColor: c.pos }} /> : null}
          {goldMinor > 0 ? <View style={{ width: `${(goldMinor / allocTotal) * 100}%`, backgroundColor: c.gold }} /> : null}
          {fxMinor > 0 ? <View style={{ width: `${(fxMinor / allocTotal) * 100}%`, backgroundColor: c.fx }} /> : null}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          {[
            { label: 'Nakit', val: cashMinor, color: c.pos },
            { label: 'Altın', val: goldMinor, color: c.gold },
            { label: 'Döviz', val: fxMinor, color: c.fx },
          ].map((item) => (
            <View key={item.label} style={{ flex: 1, gap: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: item.color }} />
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  {item.label} (%{Math.round((item.val / allocTotal) * 100)})
                </AText>
              </View>
              <Money minor={item.val} size={13.5} weight="semibold" decimals={false} />
            </View>
          ))}
        </View>
      </ChartContainer>

      {/* Kategori Dağılımı */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Bu ay harcama kategorileri" />
        {shares.length === 0 ? (
          <EmptyCard
            title="Bu ay gider yok"
            text="Harcamalarını girdikçe hangi kategoriye ne kadar gittiğini burada göreceksin."
          />
        ) : (
          <Panel gap={SPACING.md}>
            {shares.map((s) => {
              const expanded = expandedCatId === s.categoryId;
              const subs = expanded ? subcategoryBreakdown(transactions, d.month, s.categoryId, lots, debts) : [];
              return (
                <View key={s.categoryId} style={{ gap: 7 }}>
                  <Pressable
                    onPress={() => setExpandedCatId(expanded ? null : s.categoryId)}
                    style={({ pressed }) => ({ gap: 7, opacity: pressed ? 0.78 : 1 })}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <TintIcon name={s.icon} colorKey={s.categoryId} box={32} size={14} radius={10} />
                      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <AText weight="semibold" style={{ fontSize: 13.5 }}>
                          {s.name}
                        </AText>
                        {expanded ? (
                          <ChevronUp size={14} color={c.muted} />
                        ) : (
                          <ChevronDown size={14} color={c.muted} />
                        )}
                      </View>
                      <AText weight="semibold" tabular style={{ fontSize: 13 }}>
                        %{Math.round(s.share * 100)} · {formatMoney(s.amountMinor, { decimals: false, hidden })}
                      </AText>
                    </View>
                    <ProgressBar value={s.share} color={tintFor(s.categoryId)} height={5} />
                  </Pressable>

                  {expanded && subs.length > 0 ? (
                    <View
                      style={{
                        gap: 8,
                        marginTop: 2,
                        padding: 10,
                        borderRadius: RADIUS.sm,
                        backgroundColor: c.surface2,
                      }}
                    >
                      {subs.map((sub) => (
                        <View key={sub.label} style={{ gap: 4 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <AText weight="medium" style={{ fontSize: 12.5, flex: 1 }} numberOfLines={1}>
                              {sub.label}
                              {sub.count > 1 ? ` (${sub.count}×)` : ''}
                            </AText>
                            <AText weight="semibold" tabular style={{ fontSize: 12 }}>
                              %{Math.round(sub.share * 100)} · {formatMoney(sub.amountMinor, { decimals: false, hidden })}
                            </AText>
                          </View>
                          <ProgressBar value={sub.share} color={c.gold} height={4} />
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Panel>
        )}
      </View>
    </Screen>
  );
}
