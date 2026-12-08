import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronRight, Plus, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { MarketHistoryChart } from '@/components/charts/MarketHistoryChart';
import { AText } from '@/components/ui/AText';
import { Segmented } from '@/components/ui/Controls';
import { LiveDot } from '@/components/ui/LiveDot';
import { Money } from '@/components/ui/Money';
import { DetailPageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { GoldButton, IconButton, SecondaryButton } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { ASSETS, ASSET_ORDER } from '@/domain/market';
import {
  MARKET_RANGES,
  type MarketHistorySeries,
  type MarketRange,
} from '@/domain/marketHistory';
import { formatMoney, formatPercent, formatQuantity } from '@/domain/money';
import type { AssetKey } from '@/domain/types';
import { useMarketSync } from '@/lib/marketClient';
import { fetchMarketHistory } from '@/lib/marketHistoryClient';
import { useAurum } from '@/store/useAurum';
import { useDerived } from '@/store/useDerived';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

function isValidAssetKey(val: unknown): val is AssetKey {
  return typeof val === 'string' && (ASSET_ORDER as string[]).includes(val);
}

export default function PiyasaScreen() {
  const c = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ asset?: string }>();

  const [assetKey, setAssetKey] = useState<AssetKey>(() =>
    isValidAssetKey(params.asset) ? params.asset : 'gramGold',
  );
  const [range, setRange] = useState<MarketRange>('24H');
  const [series, setSeries] = useState<MarketHistorySeries | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isValidAssetKey(params.asset)) {
      setAssetKey(params.asset);
    }
  }, [params.asset]);

  const prices = useAurum((s) => s.prices);
  const lots = useAurum((s) => s.lots);
  const priceBuying = useAurum((s) => s.priceBuying ?? {});
  const priceChanges = useAurum((s) => s.priceChanges ?? {});
  const priceSource = useAurum((s) => s.priceSource ?? 'sample');
  const pricesUpdatedAt = useAurum((s) => s.pricesUpdatedAt);
  const hidden = useAurum((s) => s.profile.hideBalances);
  const marketLoading = useMarketSync((s) => s.loading);
  const refreshSpot = useMarketSync((s) => s.refresh);
  const openAdd = useUi((s) => s.openAdd);
  const d = useDerived();

  const meta = ASSETS[assetKey];
  const isFx = meta.group === 'currency';
  const currentPriceMinor = prices[assetKey] ?? 0;
  const buyingMinor = priceBuying[assetKey];

  const loadHistory = useCallback(
    async (force: boolean = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchMarketHistory(assetKey, range, currentPriceMinor, force);
        setSeries(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Geçmiş grafik verisi alınamadı.');
      } finally {
        setLoading(false);
      }
    },
    [assetKey, range, currentPriceMinor],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchMarketHistory(assetKey, range, currentPriceMinor, false)
      .then((res) => {
        if (!cancelled) {
          setSeries(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Geçmiş grafik verisi alınamadı.');
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [assetKey, range, currentPriceMinor]);

  const handleRefreshAll = async () => {
    await refreshSpot(true);
    await loadHistory(true);
  };

  const holding = useMemo(
    () => d.valued.find((h) => h.assetKey === assetKey),
    [d.valued, assetKey],
  );
  const assetLotCount = useMemo(
    () => lots.filter((l) => l.assetKey === assetKey).length,
    [lots, assetKey],
  );

  const rangeMeta = MARKET_RANGES.find((r) => r.key === range) ?? MARKET_RANGES[0]!;
  const stats = series?.stats;
  const periodChangePct = stats ? stats.changePct : (priceChanges[assetKey] ?? 0);
  const periodChangeMinor = stats ? stats.changeMinor : 0;
  const isUp = periodChangePct >= 0;

  const spreadPct =
    buyingMinor && buyingMinor > 0 && currentPriceMinor > buyingMinor
      ? ((currentPriceMinor - buyingMinor) / currentPriceMinor) * 100
      : null;

  return (
    <Screen
      tabs={false}
      header={
        <DetailPageHeader
          title="Piyasa"
          subtitle="Saatlik, günlük ve yıllık kur seyri"
          right={
            <IconButton
              accessibilityLabel="Piyasa verilerini yenile"
              tone="gold"
              onPress={() => void handleRefreshAll()}
            >
              <RefreshCw size={16} color={c.gold} />
            </IconButton>
          }
        />
      }
    >
      {/* Varlık Seçici */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: SPACING.sm, paddingRight: SPACING.sm }}
      >
        {ASSET_ORDER.map((k) => {
          const active = k === assetKey;
          return (
            <Pressable
              key={k}
              onPress={() => setAssetKey(k)}
              style={({ pressed }) => ({
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: RADIUS.pill,
                borderWidth: 1,
                backgroundColor: active ? c.goldSoft : c.surface2,
                borderColor: active ? c.goldBorder : c.border,
                opacity: pressed ? 0.82 : 1,
              })}
            >
              <AText
                weight={active ? 'semibold' : 'medium'}
                style={{ fontSize: 13, color: active ? c.gold : c.text }}
              >
                {ASSETS[k].short}
              </AText>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Ana Fiyat & Grafik Kartı */}
      <Panel padding={SPACING.base} gap={SPACING.md}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ gap: 2, flex: 1 }}>
            <AText weight="bold" style={{ fontSize: 17 }}>
              {meta.name}
            </AText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <LiveDot active={priceSource === 'live'} size={6} />
              <AText weight="medium" muted style={{ fontSize: 12 }}>
                {meta.detail} · {priceSource === 'live' ? 'Canlı kur' : 'Örnek kur'}
              </AText>
            </View>
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: RADIUS.pill,
              backgroundColor: isUp ? c.posSoft : c.negSoft,
            }}
          >
            {isUp ? (
              <TrendingUp size={13} color={c.pos} strokeWidth={2.2} />
            ) : (
              <TrendingDown size={13} color={c.neg} strokeWidth={2.2} />
            )}
            <AText weight="bold" tabular style={{ fontSize: 12, color: isUp ? c.pos : c.neg }}>
              {`${isUp ? '+' : ''}${periodChangePct.toFixed(2).replace('.', ',')}%`}
            </AText>
          </View>
        </View>

        <View style={{ gap: 4 }}>
          <AText weight="bold" tabular style={{ fontSize: 34, letterSpacing: -0.8 }}>
            {formatMoney(currentPriceMinor, { decimals: isFx })}
          </AText>
          <AText weight="medium" tabular style={{ fontSize: 12, color: isUp ? c.pos : c.neg }}>
            {stats
              ? `${rangeMeta.title}: ${formatMoney(periodChangeMinor, { decimals: isFx, signed: true })}`
              : rangeMeta.title}
          </AText>
        </View>

        {/* Alış / Satış / Makas Şeridi */}
        {buyingMinor ? (
          <View
            style={{
              flexDirection: 'row',
              backgroundColor: c.surface2,
              borderRadius: RADIUS.md,
              borderWidth: 1,
              borderColor: c.border,
              paddingVertical: 9,
              paddingHorizontal: 12,
            }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <AText weight="medium" muted style={{ fontSize: 11 }}>
                Alış
              </AText>
              <AText weight="semibold" tabular style={{ fontSize: 13 }}>
                {formatMoney(buyingMinor, { decimals: isFx })}
              </AText>
            </View>
            <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
            <View style={{ flex: 1, gap: 2, paddingLeft: 12 }}>
              <AText weight="medium" muted style={{ fontSize: 11 }}>
                Satış
              </AText>
              <AText weight="semibold" tabular style={{ fontSize: 13 }}>
                {formatMoney(currentPriceMinor, { decimals: isFx })}
              </AText>
            </View>
            {spreadPct !== null ? (
              <>
                <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
                <View style={{ flex: 1, gap: 2, paddingLeft: 12 }}>
                  <AText weight="medium" muted style={{ fontSize: 11 }}>
                    Makas
                  </AText>
                  <AText weight="semibold" tabular style={{ fontSize: 13 }}>
                    %{spreadPct.toFixed(2).replace('.', ',')}
                  </AText>
                </View>
              </>
            ) : null}
          </View>
        ) : null}

        {/* Zaman Aralığı Seçici */}
        <Segmented
          options={MARKET_RANGES.map((r) => ({ key: r.key, label: r.label }))}
          value={range}
          onChange={setRange}
        />

        {/* Etkileşimli Alan Grafiği */}
        <MarketHistoryChart
          points={series?.points ?? []}
          range={range}
          decimals={isFx}
          avgCostMinor={holding?.avgCostMinor}
          loading={loading || marketLoading}
          error={error}
          onRetry={() => void loadHistory(true)}
        />
      </Panel>

      {/* Dönem İstatistik Özeti */}
      {stats ? (
        <View style={{ gap: SPACING.sm }}>
          <SectionTitle title={`${rangeMeta.title} özeti`} />
          <Panel padding={SPACING.base} gap={SPACING.md}>
            <View style={{ flexDirection: 'row', gap: SPACING.md }}>
              <View style={{ flex: 1, gap: 3 }}>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  En Yüksek
                </AText>
                <AText weight="bold" tabular style={{ fontSize: 15 }}>
                  {formatMoney(stats.highMinor, { decimals: isFx })}
                </AText>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  En Düşük
                </AText>
                <AText weight="bold" tabular style={{ fontSize: 15 }}>
                  {formatMoney(stats.lowMinor, { decimals: isFx })}
                </AText>
              </View>
            </View>
            <View style={{ height: 1, backgroundColor: c.border }} />
            <View style={{ flexDirection: 'row', gap: SPACING.md }}>
              <View style={{ flex: 1, gap: 3 }}>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Dönem Değişimi
                </AText>
                <AText
                  weight="bold"
                  tabular
                  style={{ fontSize: 14, color: isUp ? c.pos : c.neg }}
                >
                  {`${formatMoney(stats.changeMinor, { decimals: isFx, signed: true })} (${isUp ? '+' : ''}${stats.changePct.toFixed(2).replace('.', ',')}%)`}
                </AText>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                  Veri Kaynağı
                </AText>
                <AText weight="semibold" style={{ fontSize: 12.5 }} numberOfLines={2}>
                  {series?.sourceLabel ?? '—'}
                </AText>
                {pricesUpdatedAt ? (
                  <AText weight="medium" muted style={{ fontSize: 11 }}>
                    Spot: {new Date(pricesUpdatedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
                  </AText>
                ) : null}
              </View>
            </View>
          </Panel>
        </View>
      ) : null}

      {/* Portföyümle Kıyaslama */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Portföyündeki durumun" />
        <Panel padding={SPACING.base} gap={SPACING.md}>
          {holding && holding.quantity > 0 ? (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ gap: 2 }}>
                  <AText weight="semibold" style={{ fontSize: 15 }}>
                    {formatQuantity(holding.quantity)} {meta.unit} {meta.short}
                  </AText>
                  <AText weight="medium" muted tabular style={{ fontSize: 12 }}>
                    Ort. maliyet: {formatMoney(holding.avgCostMinor, { decimals: isFx, hidden })}
                  </AText>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <Money minor={holding.marketValueMinor} size={17} weight="bold" decimals={false} />
                  <AText
                    weight="semibold"
                    tabular
                    style={{ fontSize: 12, color: holding.unrealizedPnlMinor >= 0 ? c.pos : c.neg }}
                  >
                    {hidden
                      ? '••••'
                      : `${formatMoney(holding.unrealizedPnlMinor, { decimals: false, signed: true })} (${formatPercent(holding.pnlPercent)})`}
                  </AText>
                </View>
              </View>
              <GoldButton
                label="Alış / satış ekle"
                variant="soft"
                icon={<Plus size={16} color={c.gold} />}
                onPress={() => openAdd('asset', { assetKey })}
              />
              {assetLotCount > 0 ? (
                <SecondaryButton
                  label={`Alış & satış lotlarını gör (${assetLotCount})`}
                  small
                  icon={<ChevronRight size={14} color={c.text} />}
                  onPress={() => router.push({ pathname: '/varlik/[key]', params: { key: assetKey } })}
                />
              ) : null}
            </>
          ) : (
            <View style={{ gap: SPACING.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AText weight="semibold" style={{ fontSize: 14 }}>
                    Bu varlıktan portföyünde yok
                  </AText>
                  <AText weight="medium" muted style={{ fontSize: 12 }}>
                    Alışını kaydedip maliyetini canlı grafikle karşılaştır.
                  </AText>
                </View>
                <GoldButton
                  label="Alış ekle"
                  small
                  icon={<Plus size={14} color={c.onGold} />}
                  onPress={() => openAdd('asset', { assetKey, side: 'buy' })}
                />
              </View>
              {assetLotCount > 0 ? (
                <SecondaryButton
                  label={`Alış & satış lotlarını gör (${assetLotCount})`}
                  small
                  icon={<ChevronRight size={14} color={c.text} />}
                  onPress={() => router.push({ pathname: '/varlik/[key]', params: { key: assetKey } })}
                />
              ) : null}
            </View>
          )}
        </Panel>
      </View>

      {/* Tüm Kurlar Karşılaştırma Listesi */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title="Tüm piyasa kurları" />
        <Panel padding={4}>
          {ASSET_ORDER.map((k, idx) => {
            const itemMeta = ASSETS[k];
            const itemFx = itemMeta.group === 'currency';
            const chg = priceChanges[k];
            const hasChg = typeof chg === 'number' && Number.isFinite(chg) && chg !== 0;
            const selected = k === assetKey;
            return (
              <View key={k}>
                {idx > 0 ? <View style={{ height: 1, backgroundColor: c.border, marginHorizontal: SPACING.md }} /> : null}
                <Pressable
                  onPress={() => setAssetKey(k)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingHorizontal: SPACING.md,
                    paddingVertical: 12,
                    backgroundColor: selected ? c.goldSoft : 'transparent',
                    borderRadius: selected ? RADIUS.md : 0,
                    opacity: pressed ? 0.78 : 1,
                  })}
                >
                  <View style={{ gap: 2 }}>
                    <AText weight="semibold" style={{ fontSize: 14, color: selected ? c.gold : c.text }}>
                      {itemMeta.name}
                    </AText>
                    <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                      {itemMeta.detail}
                    </AText>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ alignItems: 'flex-end', gap: 2 }}>
                      <AText weight="bold" tabular style={{ fontSize: 14.5 }}>
                        {formatMoney(prices[k] ?? 0, { decimals: itemFx })}
                      </AText>
                      {hasChg ? (
                        <AText
                          weight="semibold"
                          tabular
                          style={{ fontSize: 11, color: (chg ?? 0) > 0 ? c.pos : c.neg }}
                        >
                          {`${(chg ?? 0) > 0 ? '+' : ''}${chg.toFixed(2).replace('.', ',')}% günlük`}
                        </AText>
                      ) : null}
                    </View>
                    <ChevronRight size={15} color={selected ? c.gold : c.muted} />
                  </View>
                </Pressable>
              </View>
            );
          })}
        </Panel>
      </View>
    </Screen>
  );
}
