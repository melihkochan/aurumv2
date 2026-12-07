import { Pin, Plus, Trash2 } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Field } from '@/components/ui/Controls';
import { DetailPageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard, GoldButton } from '@/components/ui/Parts';
import { Screen } from '@/components/ui/Screen';
import { formatDateTR } from '@/domain/dates';
import { success, tap } from '@/lib/haptics';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

export default function NotlarScreen() {
  const c = useColors();
  const notes = useAurum((s) => s.notes);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const sorted = useMemo(
    () =>
      [...notes].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      }),
    [notes],
  );

  const handleAdd = () => {
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (!cleanTitle && !cleanBody) return;
    aurumStore.getState().addNote(cleanTitle || 'Not', cleanBody);
    success();
    setTitle('');
    setBody('');
  };

  return (
    <Screen
      tabs={false}
      header={
        <DetailPageHeader
          title="Notlar"
          subtitle="Bütçe notları, kuyumcu veya taksit hatırlatmaları"
          statusBadge={notes.length ? `${notes.length}` : undefined}
        />
      }
    >
      <Panel gap={SPACING.md}>
        <Field label="Başlık" value={title} onChangeText={setTitle} placeholder="ör. Maaş planı, Kuyumcu" />
        <Field
          label="Not"
          value={body}
          onChangeText={setBody}
          placeholder="ör. Bu ay 2 çeyrek altın kenara koy"
          multiline
          style={{ minHeight: 68, paddingTop: 12, textAlignVertical: 'top' } as never}
        />
        <GoldButton
          label="Not ekle"
          icon={<Plus size={16} color={c.onGold} />}
          disabled={!title.trim() && !body.trim()}
          onPress={handleAdd}
        />
      </Panel>

      {sorted.length === 0 ? (
        <EmptyCard
          title="Henüz not yok"
          text="Aklına gelen finans hedeflerini, altın planlarını ya da yapılacakları buraya kaydet."
        />
      ) : (
        sorted.map((n) => (
          <Panel key={n.id} gap={10}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <AText weight="bold" style={{ fontSize: 15.5, flex: 1 }} numberOfLines={1}>
                {n.title}
              </AText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Pressable
                  accessibilityLabel={n.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}
                  onPress={() => {
                    tap();
                    aurumStore.getState().updateNote(n.id, { pinned: !n.pinned });
                  }}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: RADIUS.sm,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: n.pinned ? c.goldSoft : c.surface2,
                    borderWidth: 1,
                    borderColor: n.pinned ? c.goldBorder : c.border,
                  }}
                >
                  <Pin size={14} color={n.pinned ? c.gold : c.muted} />
                </Pressable>
                <Pressable
                  accessibilityLabel="Notu sil"
                  onPress={() => aurumStore.getState().deleteNote(n.id)}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: RADIUS.sm,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: c.negSoft,
                  }}
                >
                  <Trash2 size={14} color={c.neg} />
                </Pressable>
              </View>
            </View>
            {n.body ? (
              <AText weight="regular" style={{ fontSize: 13.5, lineHeight: 20 }}>
                {n.body}
              </AText>
            ) : null}
            <AText weight="medium" muted style={{ fontSize: 11 }}>
              {n.pinned ? 'Sabit · ' : ''}
              {formatDateTR(n.updatedAt.slice(0, 10))}
            </AText>
          </Panel>
        ))
      )}
    </Screen>
  );
}
