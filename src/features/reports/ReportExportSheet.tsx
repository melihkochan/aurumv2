import { FileDown } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, FieldLabel } from '@/components/ui/Controls';
import { Panel } from '@/components/ui/Panel';
import { GoldButton } from '@/components/ui/Parts';
import { Sheet } from '@/components/ui/Sheet';
import { addDaysISO, addMonthsKey, formatDateTR, monthKey, todayISO } from '@/domain/dates';
import {
  buildFinancialReportHtml,
  exportFinancialReportPdf,
  REPORT_TYPES,
  type FinancialReportType,
} from '@/lib/pdfReports';
import { success, tap } from '@/lib/haptics';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { SPACING } from '@/theme/spacing';

type RangeKey = 'this_month' | '3m' | '6m' | 'all';

const RANGES: ReadonlyArray<{ key: RangeKey; label: string }> = [
  { key: 'this_month', label: 'Bu ay' },
  { key: '3m', label: 'Son 3 ay' },
  { key: '6m', label: 'Son 6 ay' },
  { key: 'all', label: 'Tüm zamanlar' },
];

export function ReportExportSheet() {
  const c = useColors();
  const visible = useUi((s) => s.sheet) === 'report-export';
  const close = useUi((s) => s.close);
  const transactions = useAurum((s) => s.transactions);

  const [type, setType] = useState<FinancialReportType>('monthly_summary');
  const [range, setRange] = useState<RangeKey>('this_month');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const today = todayISO();
  const { fromDate, toDate } = useMemo(() => {
    const curMonth = monthKey(today);
    if (range === 'this_month') return { fromDate: `${curMonth}-01`, toDate: today };
    if (range === '3m') return { fromDate: `${addMonthsKey(curMonth, -2)}-01`, toDate: today };
    if (range === '6m') return { fromDate: `${addMonthsKey(curMonth, -5)}-01`, toDate: today };
    return { fromDate: '2020-01-01', toDate: addDaysISO(today, 1) };
  }, [range, today]);

  const txCount = useMemo(
    () => transactions.filter((t) => t.status === 'done' && t.occurredOn >= fromDate && t.occurredOn <= toDate).length,
    [transactions, fromDate, toDate],
  );

  const handleExport = async () => {
    setError('');
    setLoading(true);
    try {
      const state = aurumStore.getState();
      const html = buildFinancialReportHtml(state, { type, fromDate, toDate });
      await exportFinancialReportPdf(html, `aurum-${type}-${today}.pdf`);
      success();
      setLoading(false);
      close();
    } catch (err) {
      setLoading(false);
      setError(err instanceof Error ? err.message : 'PDF raporu oluşturulamadı.');
    }
  };

  return (
    <Sheet visible={visible} title="PDF Finansal Rapor" onClose={close}>
      <View style={{ gap: SPACING.sm }}>
        <FieldLabel>Rapor türü</FieldLabel>
        <ChipRow>
          {REPORT_TYPES.map((r) => (
            <Chip
              key={r.key}
              label={r.label}
              active={type === r.key}
              onPress={() => {
                tap();
                setType(r.key);
              }}
            />
          ))}
        </ChipRow>
      </View>

      <View style={{ gap: SPACING.sm }}>
        <FieldLabel>Tarih aralığı</FieldLabel>
        <ChipRow>
          {RANGES.map((r) => (
            <Chip
              key={r.key}
              label={r.label}
              active={range === r.key}
              onPress={() => {
                tap();
                setRange(r.key);
              }}
            />
          ))}
        </ChipRow>
      </View>

      <Panel elevated padding={12} gap={3}>
        <AText weight="semibold" style={{ fontSize: 13 }}>
          {formatDateTR(fromDate)} – {formatDateTR(toDate)} · {txCount} işlem
        </AText>
        <AText weight="medium" muted style={{ fontSize: 11.5 }}>
          Rapor yalnızca cihazında üretilir, herkese açık link oluşturulmaz.
        </AText>
      </Panel>

      {error ? (
        <AText weight="semibold" style={{ fontSize: 12.5, color: c.neg }}>
          {error}
        </AText>
      ) : null}

      <GoldButton
        label={loading ? 'Hazırlanıyor…' : 'PDF Olarak Dışa Aktar'}
        loading={loading}
        icon={<FileDown size={16} color={c.onGold} />}
        onPress={handleExport}
      />
    </Sheet>
  );
}
