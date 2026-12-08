import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { buildMonthGrid } from '@/domain/calendar';
import {
  addDaysISO,
  addMonthsKey,
  dayLabelTR,
  daysInMonth,
  formatDateTR,
  formatMonthTR,
  monthKey,
  toISO,
  todayISO,
} from '@/domain/dates';
import type { ISODate } from '@/domain/types';
import { tap } from '@/lib/haptics';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';
import { AText } from './AText';
import { Chip, ChipRow, FieldLabel } from './Controls';

interface DatePickerFieldProps {
  label?: string;
  value?: ISODate;
  onChange: (next: ISODate | undefined) => void;
  allowClear?: boolean;
  emptyLabel?: string;
  presetMode?: 'past' | 'future';
  hint?: string;
}

const WEEKDAYS = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'] as const;
const SHORT_MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'] as const;

function shiftMonthKeepDay(baseIso: ISODate, deltaMonths: number): ISODate {
  const targetMonth = addMonthsKey(monthKey(baseIso), deltaMonths);
  const [y, m] = targetMonth.split('-').map(Number);
  const day = Number(baseIso.slice(8, 10)) || 1;
  return toISO(y ?? 1970, m ?? 1, Math.min(day, daysInMonth(y ?? 1970, m ?? 1)));
}

export function DatePickerField({
  label,
  value,
  onChange,
  allowClear = false,
  emptyLabel = 'Tarih seçilmedi',
  presetMode = 'past',
  hint,
}: DatePickerFieldProps) {
  const c = useColors();
  const today = todayISO();
  const curYear = Number(today.slice(0, 4)) || 2026;

  const [open, setOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<'days' | 'months'>('days');
  const [viewMonth, setViewMonth] = useState<string>(() => monthKey(value ?? today));

  const viewYear = Number(viewMonth.slice(0, 4)) || curYear;
  const viewMonthNum = Number(viewMonth.slice(5, 7)) || 1;

  const weeks = useMemo(() => {
    const cells = buildMonthGrid(viewMonth);
    const out: Array<Array<ISODate | null>> = [];
    for (let i = 0; i < cells.length; i += 7) {
      out.push(cells.slice(i, i + 7));
    }
    return out;
  }, [viewMonth]);

  const toggleOpen = () => {
    Keyboard.dismiss();
    tap();
    if (!open) {
      setViewMonth(monthKey(value ?? today));
      setPickerMode('days');
    }
    setOpen((prev) => !prev);
  };

  const selectDate = (iso: ISODate | undefined) => {
    tap();
    if (iso) setViewMonth(monthKey(iso));
    onChange(iso);
    setOpen(false);
  };

  const displayLabel = useMemo(() => {
    if (!value) return emptyLabel;
    const rel = dayLabelTR(value, today);
    const full = formatDateTR(value);
    if (rel === 'Bugün' || rel === 'Dün' || rel === 'Yarın') {
      return `${rel} · ${full}`;
    }
    return full;
  }, [value, today, emptyLabel]);

  const yearChoices = useMemo(
    () => [curYear - 2, curYear - 1, curYear, curYear + 1, curYear + 2],
    [curYear],
  );

  const pastPresets: Array<{ key: string; label: string; iso: ISODate }> = useMemo(
    () => [
      { key: 'today', label: 'Bugün', iso: today },
      { key: 'yesterday', label: 'Dün', iso: addDaysISO(today, -1) },
      { key: 'week', label: '1 hafta önce', iso: addDaysISO(today, -7) },
      { key: 'month', label: '1 ay önce', iso: shiftMonthKeepDay(today, -1) },
    ],
    [today],
  );

  const futurePresets: Array<{ key: string; label: string; iso?: ISODate }> = useMemo(
    () => [
      ...(allowClear ? [{ key: 'none', label: emptyLabel, iso: undefined }] : []),
      { key: 'm1', label: '1 ay', iso: shiftMonthKeepDay(today, 1) },
      { key: 'm3', label: '3 ay', iso: shiftMonthKeepDay(today, 3) },
      { key: 'm6', label: '6 ay', iso: shiftMonthKeepDay(today, 6) },
      { key: 'y1', label: '1 yıl', iso: shiftMonthKeepDay(today, 12) },
    ],
    [today, allowClear, emptyLabel],
  );

  return (
    <View style={{ gap: SPACING.sm }}>
      {label ? <FieldLabel>{label}</FieldLabel> : null}

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderRadius: RADIUS.md,
          borderWidth: 1,
          borderColor: open ? c.goldBorder : c.border,
          backgroundColor: c.surface2,
          paddingHorizontal: 6,
          minHeight: 46,
        }}
      >
        {value && !allowClear ? (
          <Pressable
            onPress={() => {
              tap();
              const next = addDaysISO(value, -1);
              setViewMonth(monthKey(next));
              onChange(next);
            }}
            accessibilityLabel="Önceki gün"
            style={{ padding: 10 }}
          >
            <ChevronLeft size={17} color={c.text} />
          </Pressable>
        ) : (
          <View style={{ width: 8 }} />
        )}

        <Pressable
          onPress={toggleOpen}
          accessibilityRole="button"
          accessibilityLabel={label ? `${label} takvim seçici` : 'Tarih takvimini aç'}
          style={({ pressed }) => ({
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: allowClear ? 'flex-start' : 'center',
            gap: 8,
            paddingVertical: 10,
            paddingHorizontal: 6,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <CalendarDays size={16} color={c.gold} strokeWidth={2} />
          <AText
            weight="semibold"
            style={{ fontSize: 13.5, color: value ? c.text : c.muted }}
            numberOfLines={1}
          >
            {displayLabel}
          </AText>
          {open ? (
            <ChevronUp size={14} color={c.gold} />
          ) : (
            <ChevronDown size={14} color={c.muted} />
          )}
        </Pressable>

        {allowClear ? (
          value ? (
            <Pressable
              onPress={() => selectDate(undefined)}
              accessibilityLabel="Tarihi temizle"
              style={{ padding: 10 }}
            >
              <X size={15} color={c.muted} />
            </Pressable>
          ) : (
            <View style={{ width: 8 }} />
          )
        ) : (
          <Pressable
            onPress={() => {
              tap();
              const next = addDaysISO(value ?? today, 1);
              setViewMonth(monthKey(next));
              onChange(next);
            }}
            accessibilityLabel="Sonraki gün"
            style={{ padding: 10 }}
          >
            <ChevronRight size={17} color={c.text} />
          </Pressable>
        )}
      </View>

      {open ? (
        <View
          style={{
            borderRadius: RADIUS.lg,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.borderStrong,
            padding: 12,
            gap: 10,
          }}
        >
          {/* Hızlı Tarih Seçenekleri */}
          <ChipRow scroll>
            {presetMode === 'future'
              ? futurePresets.map((p) => (
                  <Chip
                    key={p.key}
                    label={p.label}
                    active={p.iso === undefined ? !value : value === p.iso}
                    onPress={() => selectDate(p.iso)}
                  />
                ))
              : pastPresets.map((p) => (
                  <Chip
                    key={p.key}
                    label={p.label}
                    active={value === p.iso}
                    onPress={() => selectDate(p.iso)}
                  />
                ))}
          </ChipRow>

          {/* Ay / Yıl Başlığı */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <Pressable
              accessibilityLabel={pickerMode === 'days' ? 'Önceki ay' : 'Önceki yıl'}
              onPress={() => {
                tap();
                setViewMonth((m) => addMonthsKey(m, pickerMode === 'days' ? -1 : -12));
              }}
              style={({ pressed }) => ({
                width: 34,
                height: 34,
                borderRadius: RADIUS.sm,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.surface2,
                borderWidth: 1,
                borderColor: c.border,
                opacity: pressed ? 0.72 : 1,
              })}
            >
              <ChevronLeft size={16} color={c.text} />
            </Pressable>

            <Pressable
              onPress={() => {
                tap();
                setPickerMode((m) => (m === 'days' ? 'months' : 'days'));
              }}
              accessibilityRole="button"
              accessibilityLabel="Ay ve yıl seçimine geç"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: RADIUS.pill,
                backgroundColor: pickerMode === 'months' ? c.goldSoft : c.surface2,
                borderWidth: 1,
                borderColor: pickerMode === 'months' ? c.goldBorder : c.border,
                opacity: pressed ? 0.78 : 1,
              })}
            >
              <AText
                weight="bold"
                style={{ fontSize: 13.5, color: pickerMode === 'months' ? c.gold : c.text }}
              >
                {pickerMode === 'months' ? `${viewYear}` : formatMonthTR(viewMonth)}
              </AText>
              {pickerMode === 'months' ? (
                <ChevronUp size={13} color={c.gold} />
              ) : (
                <ChevronDown size={13} color={c.muted} />
              )}
            </Pressable>

            <Pressable
              accessibilityLabel={pickerMode === 'days' ? 'Sonraki ay' : 'Sonraki yıl'}
              onPress={() => {
                tap();
                setViewMonth((m) => addMonthsKey(m, pickerMode === 'days' ? 1 : 12));
              }}
              style={({ pressed }) => ({
                width: 34,
                height: 34,
                borderRadius: RADIUS.sm,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.surface2,
                borderWidth: 1,
                borderColor: c.border,
                opacity: pressed ? 0.72 : 1,
              })}
            >
              <ChevronRight size={16} color={c.text} />
            </Pressable>
          </View>

          {pickerMode === 'months' ? (
            <View style={{ gap: 10 }}>
              {/* Hızlı Yıl Çipleri */}
              <ChipRow scroll>
                {yearChoices.map((y) => (
                  <Chip
                    key={y}
                    label={`${y}`}
                    active={viewYear === y}
                    onPress={() => {
                      tap();
                      setViewMonth(`${y}-${String(viewMonthNum).padStart(2, '0')}`);
                    }}
                  />
                ))}
              </ChipRow>

              {/* 12 Ay Izgarası */}
              <View style={{ gap: 6 }}>
                {[0, 3, 6, 9].map((rowStart) => (
                  <View key={rowStart} style={{ flexDirection: 'row', gap: 6 }}>
                    {SHORT_MONTHS.slice(rowStart, rowStart + 3).map((mLabel, offset) => {
                      const mNum = rowStart + offset + 1;
                      const active = mNum === viewMonthNum;
                      return (
                        <Pressable
                          key={mLabel}
                          onPress={() => {
                            tap();
                            setViewMonth(`${viewYear}-${String(mNum).padStart(2, '0')}`);
                            setPickerMode('days');
                          }}
                          style={({ pressed }) => ({
                            flex: 1,
                            height: 38,
                            borderRadius: RADIUS.sm,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: active ? c.goldSoft : c.surface2,
                            borderWidth: 1,
                            borderColor: active ? c.goldBorder : c.border,
                            opacity: pressed ? 0.75 : 1,
                          })}
                        >
                          <AText
                            weight={active ? 'bold' : 'semibold'}
                            style={{ fontSize: 12.5, color: active ? c.gold : c.text }}
                          >
                            {mLabel}
                          </AText>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <View style={{ gap: 4 }}>
              {/* Hafta Günleri */}
              <View style={{ flexDirection: 'row', paddingBottom: 2 }}>
                {WEEKDAYS.map((w) => (
                  <View key={w} style={{ flex: 1, alignItems: 'center' }}>
                    <AText weight="semibold" muted style={{ fontSize: 10.5 }}>
                      {w}
                    </AText>
                  </View>
                ))}
              </View>

              {/* Gün Hücreleri */}
              {weeks.map((week, wIdx) => (
                <View key={wIdx} style={{ flexDirection: 'row', gap: 2 }}>
                  {week.map((iso, dIdx) => {
                    if (!iso) {
                      return <View key={`empty-${wIdx}-${dIdx}`} style={{ flex: 1, height: 36 }} />;
                    }
                    const dayNum = Number(iso.slice(8, 10));
                    const isSelected = iso === value;
                    const isToday = iso === today;
                    const isFutureDay = iso > today;
                    return (
                      <Pressable
                        key={iso}
                        accessibilityLabel={formatDateTR(iso)}
                        onPress={() => selectDate(iso)}
                        style={({ pressed }) => ({
                          flex: 1,
                          height: 36,
                          borderRadius: RADIUS.sm,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: isSelected ? c.gold : isToday ? c.goldSoft : 'transparent',
                          borderWidth: isToday && !isSelected ? 1 : 0,
                          borderColor: c.goldBorder,
                          opacity: pressed ? 0.72 : 1,
                        })}
                      >
                        <AText
                          weight={isSelected || isToday ? 'bold' : 'medium'}
                          tabular
                          style={{
                            fontSize: 13,
                            color: isSelected
                              ? c.onGold
                              : isToday
                                ? c.gold
                                : isFutureDay && presetMode === 'past'
                                  ? c.muted
                                  : c.text,
                          }}
                        >
                          {dayNum}
                        </AText>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          )}
        </View>
      ) : null}

      {hint ? (
        <AText weight="medium" muted style={{ fontSize: 12 }}>
          {hint}
        </AText>
      ) : null}
    </View>
  );
}
