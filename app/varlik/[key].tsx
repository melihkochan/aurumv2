import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, ChevronDown, ChevronUp, Pencil, Plus, Trash2, TrendingUp } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Divider } from '@/components/TxRow';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow } from '@/components/ui/Controls';
import { LiveDot } from '@/components/ui/LiveDot';
import { Money } from '@/components/ui/Money';
import { DetailPageHeader, HeaderActionPill } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard, GoldButton, SecondaryButton } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import {
  buildAssetDetail,
  filterAndSortAssetLots,
  type AssetLotFilter,
  type AssetLotSort,
} from '@/domain/assetDetail';
import { dayLabelTR, formatDateTR, todayISO } from '@/domain/dates';
import { ASSETS, ASSET_ORDER } from '@/domain/market';
import { formatMoney, formatPercent, formatQuantity } from '@/domain/money';
import type { AssetKey } from '@/domain/types';
import { tap } from '@/lib/haptics';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

function isValidAssetKey(val: unknown): val is AssetKey {
  return typeof val === 'string' && (ASSET_ORDER as string[]).includes(val);
}

function formatEntryTime(createdAt: string): string | null {
  const dt = new Date(createdAt);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

export default function AssetDetailScreen() {
  const c = useColors();
  const router = useRouter();
  const { key } = useLocalSearchParams<{ key?: string }>();
  const today = todayISO();

  const lots = useAurum((s) => s.lots);
  const accounts = useAurum((s) => s.accounts);
  const prices = useAurum((s) => s.prices);
  const priceSource = useAurum((s) => s.priceSource ?? 'sample');
  const hidden = useAurum((s) => s.profile.hideBalances);
  const openAdd = useUi((s) => s.openAdd);
  const openEditLot = useUi((s) => s.openEditLot);
  const showToast = useUi((s) => s.showToast);

  const [filter, setFilter] = useState<AssetLotFilter>('all');
  const [sort, setSort] = useState<AssetLotSort>('newest');
  const [expandedLotId, setExpandedLotId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const assetKey = isValidAssetKey(key) ? key : null;
  const meta = assetKey ? ASSETS[assetKey] : null;
  const isFx = meta?.group === 'currency';
  const livePriceMinor = assetKey ? (prices[assetKey] ?? 0) : 0;

  const accountNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of accounts) map.set(a.id, a.name);
    return map;
  }, [accounts]);

  const summary = useMemo(() => {
    if (!assetKey) return null;
    return buildAssetDetail(assetKey, lots, livePriceMinor);
  }, [assetKey, lots, livePriceMinor]);

  const filteredLots = useMemo(() => {
    if (!summary) return [];
    return filterAndSortAssetLots(summary.lots, filter, sort);
  }, [summary, filter, sort]);

  if (!assetKey || !meta || !summary) {
    return (
      <Screen tabs={false} header={<DetailPageHeader title="Varlık detayı" />}>
        <EmptyCard title="Varlık bulunamadı" text="İstediğin altın veya döviz kaydı geçerli değil.">
          <GoldButton label="Varlıklara dön" onPress={() => router.back()} />
        </EmptyCard>
      </Screen>
    );
  }

  const headerSubtitle =
    summary.quantity > 0
      ? `${formatQuantity(summary.quantity)} ${meta.unit} · ${summary.lots.length} işlem`
      : `${summary.lots.length} geçmiş işlem`;

  const showRangeStrip = summary.totalBuyCount >= 2 || summary.realizedPnlMinor !== 0;

  return (
    <Screen
      tabs={false}
      header={
        <DetailPageHeader
          title={meta.name}
          subtitle={headerSubtitle}
          right={
            <HeaderActionPill
              label="Grafik"
              icon={<TrendingUp size={13} color={c.gold} strokeWidth={2.1} />}
              onPress={() => router.push({ pathname: '/piyasa', params: { asset: assetKey } })}
              accessibilityLabel={`${meta.name} fiyat grafiğini aç`}
            />
          }
        />
      }
    >
      {/* Birleşik Pozisyon Özeti */}
      <Panel padding={SPACING.base} gap={SPACING.md}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <LiveDot active={priceSource === 'live'} size={6} />
              <AText weight="medium" muted style={{ fontSize: 12 }}>
                {summary.quantity > 0 ? 'Güncel değer' : 'Kapanmış pozisyon'}
              </AText>
            </View>
            <Money minor={summary.marketValueMinor} size={32} weight="bold" />
            <AText weight="medium" muted tabular style={{ fontSize: 12 }}>
              {summary.quantity > 0
                ? `${formatQuantity(summary.quantity)} ${meta.unit} × ${formatMoney(livePriceMinor, { decimals: isFx })} ${priceSource === 'live' ? 'canlı kur' : 'güncel kur'}`
                : `Aktif pozisyon yok · Güncel kur: ${formatMoney(livePriceMinor, { decimals: isFx })}`}
            </AText>
          </View>
          {summary.quantity > 0 ? (
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: RADIUS.pill,
                backgroundColor: summary.unrealizedPnlMinor >= 0 ? c.posSoft : c.negSoft,
              }}
            >
              <AText
                weight="bold"
                tabular
                style={{ fontSize: 12, color: summary.unrealizedPnlMinor >= 0 ? c.pos : c.neg }}
              >
                {hidden ? '••••' : formatPercent(summary.unrealizedPnlPct)}
              </AText>
            </View>
          ) : null}
        </View>

        <View style={{ height: 1, backgroundColor: c.border }} />

        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1, gap: 3, paddingRight: SPACING.sm }}>
            <AText weight="medium" muted style={{ fontSize: 11.5 }}>
              Ort. maliyet
            </AText>
            <Money minor={summary.avgCostMinor} size={14} weight="semibold" decimals={isFx} />
          </View>
          <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
          <View style={{ flex: 1, gap: 3, paddingHorizontal: SPACING.md }}>
            <AText weight="medium" muted style={{ fontSize: 11.5 }}>
              Toplam maliyet
            </AText>
            <Money minor={summary.costBasisMinor} size={14} weight="semibold" decimals={false} />
          </View>
          <View style={{ width: 1, backgroundColor: c.border, marginVertical: 2 }} />
          <View style={{ flex: 1, gap: 3, paddingLeft: SPACING.md }}>
            <AText weight="medium" muted style={{ fontSize: 11.5 }}>
              Kâr / Zarar
            </AText>
            <Money minor={summary.unrealizedPnlMinor} size={14} weight="semibold" tone="auto" signed decimals={false} />
          </View>
        </View>

        {showRangeStrip ? (
          <>
            <View style={{ height: 1, backgroundColor: c.border }} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
              {summary.totalBuyCount >= 2 && summary.minBuyUnitPriceMinor !== null && summary.maxBuyUnitPriceMinor !== null ? (
                <AText weight="medium" muted tabular style={{ fontSize: 11.5 }}>
                  Alış aralığı:{' '}
                  {hidden
                    ? '••••'
                    : `${formatMoney(summary.minBuyUnitPriceMinor, { decimals: isFx })} – ${formatMoney(summary.maxBuyUnitPriceMinor, { decimals: isFx })}`}
                </AText>
              ) : null}
              {summary.realizedPnlMinor !== 0 ? (
                <AText
                  weight="semibold"
                  tabular
                  style={{ fontSize: 11.5, color: summary.realizedPnlMinor >= 0 ? c.pos : c.neg }}
                >
                  Gerçekleşen K/Z:{' '}
                  {hidden ? '••••' : formatMoney(summary.realizedPnlMinor, { decimals: false, signed: true })}
                </AText>
              ) : null}
            </View>
          </>
        ) : null}

        <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
          <View style={{ flex: 1 }}>
            <GoldButton
              label="Alış ekle"
              small
              icon={<Plus size={14} color={c.onGold} />}
              onPress={() => {
                tap();
                openAdd('asset', { assetKey, side: 'buy' });
              }}
            />
          </View>
          {summary.quantity > 0 ? (
            <View style={{ flex: 1 }}>
              <SecondaryButton
                label="Satış ekle"
                small
                icon={<ArrowUpRight size={14} color={c.text} />}
                onPress={() => {
                  tap();
                  openAdd('asset', { assetKey, side: 'sell' });
                }}
              />
            </View>
          ) : null}
        </View>
      </Panel>

      {/* Lot Bazlı Döküm */}
      <View style={{ gap: SPACING.sm }}>
        <SectionTitle title={`Alış & satış kayıtları (${filteredLots.length})`} />

        {summary.totalBuyCount > 0 && summary.totalSellCount > 0 ? (
          <ChipRow scroll>
            <Chip label={`Tümü (${summary.lots.length})`} active={filter === 'all'} onPress={() => setFilter('all')} />
            <Chip label={`Alış (${summary.totalBuyCount})`} active={filter === 'buy'} onPress={() => setFilter('buy')} />
            <Chip label={`Satış (${summary.totalSellCount})`} active={filter === 'sell'} onPress={() => setFilter('sell')} />
          </ChipRow>
        ) : null}

        {summary.lots.length > 1 ? (
          <ChipRow scroll>
            <Chip label="En yeni" active={sort === 'newest'} onPress={() => setSort('newest')} />
            <Chip label="En eski" active={sort === 'oldest'} onPress={() => setSort('oldest')} />
            <Chip label="En ucuz" active={sort === 'price_asc'} onPress={() => setSort('price_asc')} />
            <Chip label="En pahalı" active={sort === 'price_desc'} onPress={() => setSort('price_desc')} />
          </ChipRow>
        ) : null}

        {filteredLots.length === 0 ? (
          <EmptyCard
            title={summary.lots.length === 0 ? `Henüz ${meta.name} kaydı yok` : 'Bu filtrede kayıt yok'}
            text={
              summary.lots.length === 0
                ? 'İlk alışını gir; tarihini, alış fiyatını ve bugünkü getirisini ayrı ayrı takip et.'
                : 'Diğer işlemleri görmek için Tümü filtresini seçebilirsin.'
            }
          >
            {summary.lots.length === 0 ? (
              <GoldButton
                label="İlk alışı ekle"
                icon={<Plus size={16} color={c.onGold} />}
                onPress={() => openAdd('asset', { assetKey, side: 'buy' })}
              />
            ) : undefined}
          </EmptyCard>
        ) : (
          <Panel padding={4}>
            {filteredLots.map((detail, idx) => {
              const { lot } = detail;
              const isBuy = lot.side === 'buy';
              const isExpanded = expandedLotId === lot.id;
              const fundingName = lot.fundingAccountId ? accountNameById.get(lot.fundingAccountId) : undefined;
              const recDateLabel = dayLabelTR(lot.occurredOn, today);
              const isRecent = recDateLabel === 'Bugün' || recDateLabel === 'Dün' || recDateLabel === 'Yarın';
              const fullDateText = isRecent ? `${formatDateTR(lot.occurredOn)} · ${recDateLabel}` : formatDateTR(lot.occurredOn);
              const entryTime = formatEntryTime(lot.createdAt);
              const pnlPositive = detail.pnlMinor >= 0;

              return (
                <View key={lot.id} style={{ paddingHorizontal: SPACING.md }}>
                  {idx > 0 ? <Divider inset={0} /> : null}
                  <Pressable
                    onPress={() => {
                      tap();
                      setConfirmDeleteId(null);
                      setExpandedLotId(isExpanded ? null : lot.id);
                    }}
                    style={({ pressed }) => ({
                      paddingVertical: 13,
                      gap: 6,
                      opacity: pressed ? 0.78 : 1,
                    })}
                  >
                    {/* Satır 1: İşlem tipi + Tam Tarih + Toplam Tutar */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 8,
                            paddingVertical: 2.5,
                            borderRadius: RADIUS.pill,
                            backgroundColor: isBuy ? c.goldSoft : c.posSoft,
                          }}
                        >
                          {isBuy ? (
                            <ArrowDownLeft size={11} color={c.gold} strokeWidth={2.2} />
                          ) : (
                            <ArrowUpRight size={11} color={c.pos} strokeWidth={2.2} />
                          )}
                          <AText weight="bold" style={{ fontSize: 11, color: isBuy ? c.gold : c.pos }}>
                            {isBuy ? 'Alış' : 'Satış'}
                          </AText>
                        </View>
                        <AText weight="semibold" style={{ fontSize: 13.5, flex: 1 }} numberOfLines={1}>
                          {fullDateText}
                        </AText>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Money minor={detail.totalMinor} weight="bold" size={14.5} decimals={isFx} />
                        {isExpanded ? (
                          <ChevronUp size={14} color={c.muted} />
                        ) : (
                          <ChevronDown size={14} color={c.muted} />
                        )}
                      </View>
                    </View>

                    {/* Satır 2: Miktar x Birim Fiyat + Lot Bazlı Kâr/Zarar */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <AText weight="medium" muted tabular style={{ fontSize: 12.5, flex: 1 }}>
                        {formatQuantity(lot.quantity)} {meta.unit} ×{' '}
                        {formatMoney(lot.unitPriceMinor, { decimals: isFx, hidden })}
                      </AText>
                      <AText
                        weight="semibold"
                        tabular
                        style={{ fontSize: 12, color: pnlPositive ? c.pos : c.neg }}
                      >
                        {hidden
                          ? '••••'
                          : isBuy
                            ? `${formatMoney(detail.pnlMinor, { decimals: false, signed: true })} (${formatPercent(detail.pnlPercent)})`
                            : `K/Z: ${formatMoney(detail.pnlMinor, { decimals: false, signed: true })}`}
                      </AText>
                    </View>

                    {/* Satır 3 (Opsiyonel): Not ve İlişkili Hesap */}
                    {lot.note || fundingName ? (
                      <AText weight="medium" muted style={{ fontSize: 11.5 }} numberOfLines={1}>
                        {[lot.note, fundingName].filter(Boolean).join(' · ')}
                      </AText>
                    ) : null}
                  </Pressable>

                  {/* Genişletilmiş Lot Detayı */}
                  {isExpanded ? (
                    <View
                      style={{
                        marginBottom: 12,
                        padding: 12,
                        borderRadius: RADIUS.md,
                        backgroundColor: c.surface2,
                        borderWidth: 1,
                        borderColor: c.border,
                        gap: 8,
                      }}
                    >
                      {isBuy ? (
                        <>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <AText weight="medium" muted style={{ fontSize: 12 }}>
                              Bugünkü değer
                            </AText>
                            <Money minor={detail.currentValueMinor} weight="bold" size={13} decimals={false} />
                          </View>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <AText weight="medium" muted style={{ fontSize: 12 }}>
                              Birim fiyat farkı
                            </AText>
                            <AText
                              weight="semibold"
                              tabular
                              style={{ fontSize: 12.5, color: detail.unitDiffMinor >= 0 ? c.pos : c.neg }}
                            >
                              {hidden
                                ? '••••'
                                : `${formatMoney(detail.unitDiffMinor, { decimals: isFx, signed: true })} / ${meta.unit}`}
                            </AText>
                          </View>
                        </>
                      ) : (
                        <>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <AText weight="medium" muted style={{ fontSize: 12 }}>
                              Satış anı ort. maliyet
                            </AText>
                            <Money
                              minor={detail.avgCostAtSaleMinor ?? 0}
                              weight="semibold"
                              size={13}
                              decimals={isFx}
                            />
                          </View>
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <AText weight="medium" muted style={{ fontSize: 12 }}>
                              Gerçekleşen K/Z
                            </AText>
                            <Money
                              minor={detail.realizedPnlMinor ?? 0}
                              weight="bold"
                              size={13}
                              tone="auto"
                              signed
                              decimals={false}
                            />
                          </View>
                        </>
                      )}

                      {entryTime ? (
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <AText weight="medium" muted style={{ fontSize: 12 }}>
                            Kayıt zamanı
                          </AText>
                          <AText weight="medium" muted tabular style={{ fontSize: 12 }}>
                            {formatDateTR(lot.occurredOn)} · {entryTime}
                          </AText>
                        </View>
                      ) : null}

                      <View style={{ height: 1, backgroundColor: c.border }} />

                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <SecondaryButton
                            label="Düzenle"
                            small
                            icon={<Pencil size={13} color={c.text} />}
                            onPress={() => {
                              tap();
                              openEditLot(lot.id);
                            }}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          {confirmDeleteId === lot.id ? (
                            <View style={{ flexDirection: 'row', gap: 6 }}>
                              <View style={{ flex: 1 }}>
                                <SecondaryButton label="Vazgeç" small onPress={() => setConfirmDeleteId(null)} />
                              </View>
                              <View style={{ flex: 1 }}>
                                <GoldButton
                                  label="Sil"
                                  variant="danger"
                                  small
                                  icon={<Trash2 size={13} color={c.neg} />}
                                  onPress={() => {
                                    aurumStore.getState().deleteLot(lot.id);
                                    setConfirmDeleteId(null);
                                    setExpandedLotId(null);
                                    showToast('Lot silindi', 'info');
                                  }}
                                />
                              </View>
                            </View>
                          ) : (
                            <GoldButton
                              label="Lotu sil"
                              variant="danger"
                              small
                              icon={<Trash2 size={14} color={c.neg} />}
                              onPress={() => setConfirmDeleteId(lot.id)}
                            />
                          )}
                        </View>
                      </View>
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
