import React, { useEffect, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Field, FieldLabel } from '@/components/ui/Controls';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { GoldButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import { GOAL_ICONS, TintIcon } from '@/components/ui/TintIcon';
import { parseAmountToMinor } from '@/domain/money';
import type { ISODate } from '@/domain/types';
import { success } from '@/lib/haptics';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { SPACING } from '@/theme/spacing';

function minorToInput(minor: number): string {
  if (!minor) return '';
  const tl = minor / 100;
  return Number.isInteger(tl) ? String(tl) : tl.toFixed(2).replace('.', ',');
}

export function GoalSheet() {
  const c = useColors();
  const visible = useUi((s) => s.sheet) === 'goal';
  const editingGoalId = useUi((s) => s.editingGoalId);
  const editingGoal = useAurum((s) => s.goals.find((g) => g.id === editingGoalId));
  const close = useUi((s) => s.close);
  const showToast = useUi((s) => s.showToast);
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [saved, setSaved] = useState('');
  const [icon, setIcon] = useState('Plane');
  const [targetOn, setTargetOn] = useState<ISODate | undefined>(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    if (editingGoal) {
      setTitle(editingGoal.title);
      setTarget(minorToInput(editingGoal.targetMinor));
      setSaved(minorToInput(editingGoal.savedMinor));
      setIcon(editingGoal.icon);
      setTargetOn(editingGoal.targetOn);
    } else {
      setTitle('');
      setTarget('');
      setSaved('');
      setIcon('Plane');
      setTargetOn(undefined);
    }
    setError('');
  }, [visible, editingGoal]);

  const submit = () => {
    const targetMinor = parseAmountToMinor(target);
    if (!title.trim()) return setError('Hedefe bir ad ver.');
    if (targetMinor <= 0) return setError('Hedef tutarı gir.');
    if (editingGoal) {
      aurumStore.getState().updateGoal(editingGoal.id, {
        title: title.trim(),
        icon,
        targetMinor,
        savedMinor: parseAmountToMinor(saved),
        targetOn,
      });
    } else {
      aurumStore.getState().addGoal({
        title: title.trim(),
        icon,
        targetMinor,
        savedMinor: parseAmountToMinor(saved),
        targetOn,
      });
    }
    Keyboard.dismiss();
    success();
    showToast(editingGoal ? 'Hedef güncellendi' : 'Hedef oluşturuldu');
    close();
  };

  const footer = (
    <>
      {error ? (
        <AText weight="semibold" style={{ fontSize: 13, color: c.neg }}>
          {error}
        </AText>
      ) : null}
      <GoldButton label={editingGoal ? 'Değişiklikleri kaydet' : 'Hedefi oluştur'} onPress={submit} />
    </>
  );

  return (
    <Sheet visible={visible} title={editingGoal ? 'Hedefi düzenle' : 'Yeni hedef'} onClose={close} footer={footer}>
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
      <DatePickerField
        label="Hedef tarihi (opsiyonel)"
        value={targetOn}
        onChange={setTargetOn}
        allowClear
        emptyLabel="Süresiz"
        presetMode="future"
      />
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
