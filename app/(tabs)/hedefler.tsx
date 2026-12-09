import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Field } from '@/components/ui/Controls';
import { Money } from '@/components/ui/Money';
import { HeaderActionPill, MainSectionHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard, GoldButton, ProgressBar, SecondaryButton } from '@/components/ui/Parts';
import { Screen } from '@/components/ui/Screen';
import { TintIcon } from '@/components/ui/TintIcon';
import { addMonthsKey, dayLabelTR, formatDateTR, formatMonthTR, monthKey, todayISO } from '@/domain/dates';
import { goalProgress } from '@/domain/engine';
import { formatMoney, parseAmountToMinor } from '@/domain/money';
import { success, tap } from '@/lib/haptics';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

const QUICK = [50_000, 100_000, 500_000] as const;

export default function HedeflerScreen() {
  const c = useColors();
  const goals = useAurum((s) => s.goals);
  const contributions = useAurum((s) => s.goalContributions);
  const hidden = useAurum((s) => s.profile.hideBalances);
  const openGoal = useUi((s) => s.openGoal);
  const today = todayISO();
  const [openId, setOpenId] = useState<string | null>(null);
  const [customAmount, setCustomAmount] = useState('');

  const totalSaved = goals.reduce((s, g) => s + g.savedMinor, 0);
  const totalTarget = goals.reduce((s, g) => s + g.targetMinor, 0);

  return (
    <Screen
      header={
        <MainSectionHeader
          title="Hedefler"
          subtitle={goals.length ? `${goals.length} aktif birikim hedefi` : 'Birikim hedeflerini planla'}
          right={
            <HeaderActionPill
              label="Yeni hedef"
              icon={<Plus size={14} color={c.gold} strokeWidth={2.2} />}
              onPress={openGoal}
              accessibilityLabel="Yeni hedef oluştur"
            />
          }
        />
      }
    >
      {goals.length > 0 ? (
        <Panel gap={SPACING.md}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View style={{ gap: 2 }}>
              <AText weight="medium" muted style={{ fontSize: 12 }}>
                Toplam birikim
              </AText>
              <Money minor={totalSaved} size={28} weight="bold" />
            </View>
            <AText weight="medium" muted tabular style={{ fontSize: 12.5 }}>
              / {formatMoney(totalTarget, { decimals: false, hidden })}
            </AText>
          </View>
          <ProgressBar value={totalTarget > 0 ? totalSaved / totalTarget : 0} height={6} />
        </Panel>
      ) : null}

      {goals.length === 0 ? (
        <EmptyCard
          title="Henüz hedef yok"
          text="Tatil, telefon, acil durum fonu… Hedef koy; aylık ne kadar biriktirmen gerektiğini ve tahmini tamamlanma tarihini hesaplayalım."
        >
          <GoldButton label="Yeni hedef" icon={<Plus size={17} color={c.onGold} />} onPress={openGoal} />
        </EmptyCard>
      ) : (
        goals.map((g) => {
          const p = goalProgress(g, today);
          const expanded = openId === g.id;
          const remaining = Math.max(0, g.targetMinor - g.savedMinor);
          const goalHistory = contributions.filter((x) => x.goalId === g.id);
          const estMonth = p.monthsLeft ? formatMonthTR(addMonthsKey(monthKey(today), p.monthsLeft)) : null;

          const applyCustom = (sign: 1 | -1) => {
            const m = parseAmountToMinor(customAmount);
            if (m <= 0) return;
            tap();
            aurumStore.getState().contributeToGoal(g.id, sign * m, sign > 0 ? 'Özel yatırım' : 'Özel çekim');
            success();
            setCustomAmount('');
          };

          return (
            <Panel key={g.id} gap={SPACING.md}>
              <Pressable
                onPress={() => {
                  setOpenId(expanded ? null : g.id);
                  setCustomAmount('');
                }}
                style={{ gap: SPACING.md }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACING.md }}>
                  <TintIcon name={g.icon} color={p.done ? c.pos : c.gold} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AText weight="bold" style={{ fontSize: 15.5 }} numberOfLines={1}>
                      {g.title}
                    </AText>
                    <AText weight="medium" muted style={{ fontSize: 12 }}>
                      {g.targetOn ? `Hedef: ${formatDateTR(g.targetOn)}` : 'Süresiz'}
                      {!p.done ? ` · Kalan ${formatMoney(remaining, { decimals: false, hidden })}` : ' · Hedef tamamlandı'}
                    </AText>
                  </View>
                  <AText weight="bold" tabular style={{ fontSize: 14, color: p.done ? c.pos : c.gold }}>
                    %{Math.round(p.pct * 100)}
                  </AText>
                  {expanded ? <ChevronUp size={16} color={c.muted} /> : <ChevronDown size={16} color={c.muted} />}
                </View>

                <ProgressBar value={p.pct} color={p.done ? c.pos : c.gold} height={6} />

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Money minor={g.savedMinor} size={14} weight="bold" decimals={false} />
                  <AText weight="medium" muted tabular style={{ fontSize: 12.5 }}>
                    / {formatMoney(g.targetMinor, { decimals: false, hidden })}
                  </AText>
                </View>

                {p.monthlyNeededMinor ? (
                  <View
                    style={{
                      paddingVertical: 9,
                      paddingHorizontal: 12,
                      borderRadius: RADIUS.sm,
                      backgroundColor: c.goldSoft,
                      borderWidth: 1,
                      borderColor: c.goldBorder,
                    }}
                  >
                    <AText weight="medium" style={{ fontSize: 12, color: c.gold }}>
                      Ayda {formatMoney(p.monthlyNeededMinor, { decimals: false, hidden })} ile {estMonth ?? `${p.monthsLeft} ay`} içinde ulaşılır
                    </AText>
                  </View>
                ) : null}
              </Pressable>

              <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
                {QUICK.map((q) => (
                  <Pressable
                    key={q}
                    onPress={() => aurumStore.getState().contributeToGoal(g.id, q)}
                    style={({ pressed }) => ({
                      flex: 1,
                      alignItems: 'center',
                      paddingVertical: 9,
                      borderRadius: RADIUS.md,
                      backgroundColor: c.surface2,
                      borderWidth: 1,
                      borderColor: c.border,
                      opacity: pressed ? 0.78 : 1,
                    })}
                  >
                    <AText weight="semibold" tabular style={{ fontSize: 12.5 }}>
                      +{formatMoney(q, { decimals: false })}
                    </AText>
                  </Pressable>
                ))}
              </View>

              {expanded ? (
                <View style={{ gap: SPACING.md, paddingTop: 8, borderTopWidth: 1, borderTopColor: c.border }}>
                  {/* Özel Tutar Girişi */}
                  <View style={{ gap: 8 }}>
                    <Field
                      label="Özel tutar yatır / çek"
                      suffix="₺"
                      value={customAmount}
                      onChangeText={(t) => setCustomAmount(t.replace(/[^0-9.,]/g, ''))}
                      keyboardType="decimal-pad"
                      placeholder="ör. 750"
                    />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <GoldButton label="Yatır" small variant="soft" onPress={() => applyCustom(1)} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <SecondaryButton label="Çek" small onPress={() => applyCustom(-1)} />
                      </View>
                    </View>
                  </View>

                  {goalHistory.length > 0 ? (
                    <View style={{ gap: 6 }}>
                      <AText weight="semibold" muted style={{ fontSize: 12 }}>
                        Para yatırma &amp; çekme geçmişi ({goalHistory.length})
                      </AText>
                      {goalHistory.slice(0, 6).map((h) => (
                        <View
                          key={h.id}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            paddingHorizontal: 10,
                            paddingVertical: 8,
                            borderRadius: RADIUS.sm,
                            backgroundColor: c.surface2,
                          }}
                        >
                          <AText weight="medium" muted style={{ fontSize: 12 }}>
                            {dayLabelTR(h.occurredOn, today)}
                            {h.note ? ` · ${h.note}` : ''}
                          </AText>
                          <Money
                            minor={h.deltaMinor}
                            signed
                            tone="auto"
                            size={12.5}
                            weight="bold"
                            decimals={false}
                          />
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
                    <View style={{ flex: 1 }}>
                      <SecondaryButton
                        label="Düzenle"
                        small
                        icon={<Pencil size={13} color={c.text} />}
                        onPress={() => openGoal(g.id)}
                      />
                    </View>
                    <Pressable
                      onPress={() => aurumStore.getState().contributeToGoal(g.id, -100_000, 'Hedef çekimi')}
                      style={({ pressed }) => ({
                        flex: 1,
                        alignItems: 'center',
                        justifyContent: 'center',
                        paddingVertical: 9,
                        borderRadius: RADIUS.md,
                        backgroundColor: c.surface2,
                        borderWidth: 1,
                        borderColor: c.border,
                        opacity: pressed ? 0.78 : 1,
                      })}
                    >
                      <AText weight="semibold" style={{ fontSize: 12.5 }}>
                        −{formatMoney(100_000, { decimals: false })} çek
                      </AText>
                    </Pressable>
                    <View style={{ flex: 1 }}>
                      <GoldButton
                        label="Sil"
                        variant="danger"
                        small
                        icon={<Trash2 size={14} color={c.neg} />}
                        onPress={() => aurumStore.getState().deleteGoal(g.id)}
                      />
                    </View>
                  </View>
                </View>
              ) : null}
            </Panel>
          );
        })
      )}
    </Screen>
  );
}
