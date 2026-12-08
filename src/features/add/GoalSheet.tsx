import React, { useEffect, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Field, FieldLabel } from '@/components/ui/Controls';
import { GoldButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import { GOAL_ICONS, TintIcon } from '@/components/ui/TintIcon';
import { addMonthsKey, daysInMonth, monthKey, todayISO, toISO } from '@/domain/dates';
import { parseAmountToMinor } from '@/domain/money';
import { success } from '@/lib/haptics';
import { aurumStore } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { SPACING } from '@/theme/spacing';

const MONTH_OPTIONS = [0, 3, 6, 12, 24] as const;

function dateInMonths(n: number): string | undefined {
  if (n === 0) return undefined;
  const key = addMonthsKey(monthKey(todayISO()), n);
  const [y, m] = key.split('-').map(Number);
  return toISO(y ?? 1970, m ?? 1, Math.min(15, daysInMonth(y ?? 1970, m ?? 1)));
}

export function GoalSheet() {
  const c = useColors();
  const visible = useUi((s) => s.sheet) === 'goal';
  const close = useUi((s) => s.close);
  const showToast = useUi((s) => s.showToast);
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [saved, setSaved] = useState('');
  const [icon, setIcon] = useState('Plane');
  const [months, setMonths] = useState<(typeof MONTH_OPTIONS)[number]>(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setTitle('');
    setTarget('');
    setSaved('');
    setIcon('Plane');
    setMonths(0);
    setError('');
  }, [visible]);

  const submit = () => {
    const targetMinor = parseAmountToMinor(target);
    if (!title.trim()) return setError('Hedefe bir ad ver.');
    if (targetMinor <= 0) return setError('Hedef tutarı gir.');
    aurumStore.getState().addGoal({
      title: title.trim(),
      icon,
      targetMinor,
      savedMinor: parseAmountToMinor(saved),
      targetOn: dateInMonths(months),
    });
    Keyboard.dismiss();
    success();
    showToast('Hedef oluşturuldu');
    close();
  };

  const footer = (
    <>
      {error ? (
        <AText weight="semibold" style={{ fontSize: 13, color: c.neg }}>
          {error}
        </AText>
      ) : null}
      <GoldButton label="Hedefi oluştur" onPress={submit} />
    </>
  );

  return (
    <Sheet visible={visible} title="Yeni hedef" onClose={close} footer={footer}>
      <Field label="Hedef adı" value={title} onChangeText={setTitle} placeholder="ör. Tatil, Yeni telefon" />
      <View style={{ flexDirection: 'row', gap: SPACING.md }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Hedef tutar"
            suffix="₺"
            value={target}
            onChangeText={(t) => setTarget(t.replace(/[^0-9.,]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="30.000"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Şu ana kadar"
            suffix="₺"
            value={saved}
            onChangeText={(t) => setSaved(t.replace(/[^0-9.,]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="0"
          />
        </View>
      </View>
      <View style={{ gap: SPACING.sm }}>
        <FieldLabel>Hedef süresi</FieldLabel>
        <ChipRow>
          {MONTH_OPTIONS.map((m) => (
            <Chip
              key={m}
              label={m === 0 ? 'Süresiz' : m === 12 ? '1 yıl' : m === 24 ? '2 yıl' : `${m} ay`}
              active={months === m}
              onPress={() => setMonths(m)}
            />
          ))}
        </ChipRow>
      </View>
      <View style={{ gap: SPACING.sm }}>
        <FieldLabel>Simge</FieldLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {GOAL_ICONS.map((name) => (
            <Pressable key={name} onPress={() => setIcon(name)} style={{ opacity: icon === name ? 1 : 0.45 }}>
              <TintIcon name={name} color={icon === name ? c.gold : c.muted} box={42} />
            </Pressable>
          ))}
        </View>
      </View>
    </Sheet>
  );
}
