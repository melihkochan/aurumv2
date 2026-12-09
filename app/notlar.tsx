import { Clapperboard, Film, Pencil, Pin, Plus, Search, Star, Trash2, Tv } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Chip, ChipRow, Field, Segmented } from '@/components/ui/Controls';
import { DetailPageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard, GoldButton, SecondaryButton } from '@/components/ui/Parts';
import { Screen } from '@/components/ui/Screen';
import { formatDateTR } from '@/domain/dates';
import type { WatchlistItem, WatchMediaType, WatchStatus } from '@/domain/types';
import { success, tap } from '@/lib/haptics';
import { type MediaSearchHit, searchMedia } from '@/lib/mediaSearch';
import { aurumStore, useAurum } from '@/store/useAurum';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

type Tab = 'notes' | 'watchlist';
type StatusFilter = 'all' | WatchStatus;

const STATUS_LABEL: Record<WatchStatus, string> = {
  planned: 'İzlenecek',
  watching: 'İzleniyor',
  watched: 'İzlendi',
};

const NEXT_STATUS: Record<WatchStatus, WatchStatus> = {
  planned: 'watching',
  watching: 'watched',
  watched: 'planned',
};

export default function NotlarScreen() {
  const c = useColors();
  const notes = useAurum((s) => s.notes);
  const watchlist = useAurum((s) => s.watchlist ?? []);

  const [tab, setTab] = useState<Tab>('notes');

  // --- Notes state ---
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  const sortedNotes = useMemo(
    () =>
      [...notes].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      }),
    [notes],
  );

  const startEditNote = (id: string, curTitle: string, curBody: string) => {
    setEditingNoteId(id);
    setTitle(curTitle);
    setBody(curBody);
  };

  const cancelEditNote = () => {
    setEditingNoteId(null);
    setTitle('');
    setBody('');
  };

  const handleSaveNote = () => {
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (!cleanTitle && !cleanBody) return;
    if (editingNoteId) {
      aurumStore.getState().updateNote(editingNoteId, {
        title: cleanTitle || 'Not',
        body: cleanBody,
      });
      setEditingNoteId(null);
    } else {
      aurumStore.getState().addNote(cleanTitle || 'Not', cleanBody);
    }
    success();
    setTitle('');
    setBody('');
  };

  // --- Watchlist state ---
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState<'all' | WatchMediaType>('all');
  const [searching, setSearching] = useState(false);
  const [searchHits, setSearchHits] = useState<MediaSearchHit[]>([]);

  const [manualOpen, setManualOpen] = useState(false);
  const [editingWatchId, setEditingWatchId] = useState<string | null>(null);
  const [watchTitle, setWatchTitle] = useState('');
  const [watchType, setWatchType] = useState<WatchMediaType>('movie');
  const [watchStatus, setWatchStatus] = useState<WatchStatus>('planned');
  const [watchYear, setWatchYear] = useState('');
  const [watchRating, setWatchRating] = useState<number>(0);
  const [watchNote, setWatchNote] = useState('');
  const [watchPoster, setWatchPoster] = useState<string | undefined>(undefined);

  useEffect(() => {
    const q = searchQuery.trim();
    if (tab !== 'watchlist' || q.length < 2) {
      setSearchHits([]);
      setSearching(false);
      return;
    }
    let alive = true;
    setSearching(true);
    const timer = setTimeout(() => {
      searchMedia(q, searchType)
        .then((hits) => {
          if (alive) setSearchHits(hits);
        })
        .finally(() => {
          if (alive) setSearching(false);
        });
    }, 360);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [searchQuery, searchType, tab]);

  const filteredWatchlist = useMemo(() => {
    return watchlist
      .filter((w) => (statusFilter === 'all' ? true : w.status === statusFilter))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [watchlist, statusFilter]);

  const resetWatchForm = () => {
    setEditingWatchId(null);
    setWatchTitle('');
    setWatchType('movie');
    setWatchStatus('planned');
    setWatchYear('');
    setWatchRating(0);
    setWatchNote('');
    setWatchPoster(undefined);
    setManualOpen(false);
  };

  const startEditWatch = (item: WatchlistItem) => {
    setEditingWatchId(item.id);
    setWatchTitle(item.title);
    setWatchType(item.mediaType);
    setWatchStatus(item.status);
    setWatchYear(item.year ?? '');
    setWatchRating(item.rating ?? 0);
    setWatchNote(item.note ?? '');
    setWatchPoster(item.posterUrl);
    setManualOpen(true);
  };

  const saveWatchForm = () => {
    const clean = watchTitle.trim();
    if (!clean) return;
    if (editingWatchId) {
      aurumStore.getState().updateWatchItem(editingWatchId, {
        title: clean,
        mediaType: watchType,
        status: watchStatus,
        year: watchYear.trim() || undefined,
        rating: watchRating > 0 ? watchRating : undefined,
        note: watchNote.trim() || undefined,
        posterUrl: watchPoster,
      });
    } else {
      aurumStore.getState().addWatchItem({
        title: clean,
        mediaType: watchType,
        status: watchStatus,
        year: watchYear.trim() || undefined,
        rating: watchRating > 0 ? watchRating : undefined,
        note: watchNote.trim() || undefined,
        posterUrl: watchPoster,
      });
    }
    success();
    resetWatchForm();
  };

  const addFromSearchHit = (hit: MediaSearchHit) => {
    aurumStore.getState().addWatchItem({
      title: hit.title,
      mediaType: hit.mediaType,
      status: 'planned',
      year: hit.year,
      posterUrl: hit.posterUrl,
    });
    success();
    setSearchQuery('');
    setSearchHits([]);
  };

  const statusTone = (status: WatchStatus) => {
    if (status === 'watched') return { bg: c.posSoft, fg: c.pos };
    if (status === 'watching') return { bg: c.goldSoft, fg: c.gold };
    return { bg: c.surface2, fg: c.muted };
  };

  return (
    <Screen
      tabs={false}
      header={
        <DetailPageHeader
          title="Notlar & Liste"
          subtitle="Kişisel notlar ve film / dizi izleme listesi"
          statusBadge={
            tab === 'notes'
              ? notes.length
                ? `${notes.length}`
                : undefined
              : watchlist.length
                ? `${watchlist.length}`
                : undefined
          }
        />
      }
    >
      <Segmented
        options={[
          { key: 'notes', label: `Notlar (${notes.length})` },
          { key: 'watchlist', label: `Film & Dizi (${watchlist.length})` },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'notes' ? (
        <>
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
            <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
              {editingNoteId ? (
                <View style={{ flex: 1 }}>
                  <SecondaryButton label="İptal" onPress={cancelEditNote} />
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <GoldButton
                  label={editingNoteId ? 'Notu güncelle' : 'Not ekle'}
                  icon={<Plus size={16} color={c.onGold} />}
                  disabled={!title.trim() && !body.trim()}
                  onPress={handleSaveNote}
                />
              </View>
            </View>
          </Panel>

          {sortedNotes.length === 0 ? (
            <EmptyCard
              title="Henüz not yok"
              text="Aklına gelen finans hedeflerini, altın planlarını ya da yapılacakları buraya kaydet."
            />
          ) : (
            sortedNotes.map((n) => (
              <Panel key={n.id} gap={10}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <AText weight="bold" style={{ fontSize: 15.5, flex: 1 }} numberOfLines={1}>
                    {n.title}
                  </AText>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Pressable
                      accessibilityLabel="Notu düzenle"
                      onPress={() => startEditNote(n.id, n.title, n.body)}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: RADIUS.sm,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: c.surface2,
                        borderWidth: 1,
                        borderColor: c.border,
                      }}
                    >
                      <Pencil size={13.5} color={c.text} />
                    </Pressable>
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
        </>
      ) : (
        <>
          <Panel gap={SPACING.md}>
            <Field
              label="Film veya dizi ara"
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="ör. Breaking Bad, Interstellar…"
              leftIcon={<Search size={16} color={c.muted} />}
              clearButtonMode="while-editing"
            />
            <ChipRow>
              {(
                [
                  { key: 'all', label: 'Hepsi' },
                  { key: 'movie', label: 'Film' },
                  { key: 'series', label: 'Dizi' },
                ] as const
              ).map((t) => (
                <Chip key={t.key} label={t.label} active={searchType === t.key} onPress={() => setSearchType(t.key)} />
              ))}
              <Chip
                label={manualOpen ? 'Formu gizle' : '+ Manuel ekle'}
                active={manualOpen}
                onPress={() => {
                  if (manualOpen && editingWatchId) resetWatchForm();
                  else setManualOpen((v) => !v);
                }}
              />
            </ChipRow>

            {searching ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
                <ActivityIndicator size="small" color={c.gold} />
                <AText weight="medium" muted style={{ fontSize: 12.5 }}>
                  Aranıyor…
                </AText>
              </View>
            ) : null}

            {searchHits.length > 0 ? (
              <View style={{ gap: 8, paddingTop: 4 }}>
                {searchHits.map((hit) => (
                  <View
                    key={hit.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      padding: 8,
                      borderRadius: RADIUS.sm,
                      backgroundColor: c.surface2,
                    }}
                  >
                    {hit.posterUrl ? (
                      <Image
                        source={{ uri: hit.posterUrl }}
                        style={{ width: 38, height: 54, borderRadius: 6, backgroundColor: c.surface }}
                      />
                    ) : (
                      <View
                        style={{
                          width: 38,
                          height: 54,
                          borderRadius: 6,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: c.goldSoft,
                        }}
                      >
                        <Clapperboard size={16} color={c.gold} />
                      </View>
                    )}
                    <View style={{ flex: 1, gap: 2 }}>
                      <AText weight="semibold" numberOfLines={1} style={{ fontSize: 13.5 }}>
                        {hit.title}
                      </AText>
                      <AText weight="medium" muted style={{ fontSize: 11.5 }}>
                        {hit.mediaType === 'movie' ? 'Film' : 'Dizi'}
                        {hit.year ? ` · ${hit.year}` : ''}
                      </AText>
                    </View>
                    <GoldButton label="Ekle" small onPress={() => addFromSearchHit(hit)} />
                  </View>
                ))}
              </View>
            ) : null}
          </Panel>

          {manualOpen ? (
            <Panel gap={SPACING.md}>
              <AText weight="bold" style={{ fontSize: 14.5 }}>
                {editingWatchId ? 'Kaydı düzenle' : 'Manuel film / dizi ekle'}
              </AText>
              <Field label="Adı" value={watchTitle} onChangeText={setWatchTitle} placeholder="ör. Severance, Dune" />
              <ChipRow>
                <Chip label="Film" active={watchType === 'movie'} onPress={() => setWatchType('movie')} />
                <Chip label="Dizi" active={watchType === 'series'} onPress={() => setWatchType('series')} />
              </ChipRow>
              <ChipRow>
                {(['planned', 'watching', 'watched'] as const).map((st) => (
                  <Chip
                    key={st}
                    label={STATUS_LABEL[st]}
                    active={watchStatus === st}
                    onPress={() => setWatchStatus(st)}
                  />
                ))}
              </ChipRow>
              <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
                <View style={{ flex: 1 }}>
                  <Field
                    label="Yıl"
                    value={watchYear}
                    onChangeText={(t) => setWatchYear(t.replace(/[^0-9]/g, '').slice(0, 4))}
                    placeholder="2024"
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ flex: 1, justifyContent: 'flex-end', gap: 6 }}>
                  <AText weight="semibold" muted style={{ fontSize: 12 }}>
                    Puan ({watchRating > 0 ? `${watchRating}/5` : 'Yok'})
                  </AText>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 }}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Pressable
                        key={star}
                        onPress={() => setWatchRating(watchRating === star ? 0 : star)}
                        hitSlop={4}
                      >
                        <Star
                          size={20}
                          color={star <= watchRating ? c.gold : c.muted}
                          fill={star <= watchRating ? c.gold : 'transparent'}
                        />
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>
              <Field
                label="Not"
                value={watchNote}
                onChangeText={setWatchNote}
                placeholder="ör. 2. sezon 4. bölümde kaldım"
              />
              <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
                <View style={{ flex: 1 }}>
                  <SecondaryButton label="İptal" onPress={resetWatchForm} />
                </View>
                <View style={{ flex: 1 }}>
                  <GoldButton
                    label={editingWatchId ? 'Güncelle' : 'Listeye ekle'}
                    disabled={!watchTitle.trim()}
                    onPress={saveWatchForm}
                  />
                </View>
              </View>
            </Panel>
          ) : null}

          <ChipRow scroll>
            {(
              [
                { key: 'all', label: 'Tümü' },
                { key: 'planned', label: 'İzlenecek' },
                { key: 'watching', label: 'İzleniyor' },
                { key: 'watched', label: 'İzlendi' },
              ] as const
            ).map((f) => (
              <Chip key={f.key} label={f.label} active={statusFilter === f.key} onPress={() => setStatusFilter(f.key)} />
            ))}
          </ChipRow>

          {filteredWatchlist.length === 0 ? (
            <EmptyCard
              title="İzleme listesi boş"
              text="Yukarıdan film ya da dizi arayıp tek dokunuşla listene ekleyebilirsin."
            />
          ) : (
            filteredWatchlist.map((item) => {
              const st = statusTone(item.status);
              return (
                <Panel key={item.id} gap={10}>
                  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                    {item.posterUrl ? (
                      <Image
                        source={{ uri: item.posterUrl }}
                        style={{ width: 52, height: 74, borderRadius: RADIUS.sm, backgroundColor: c.surface2 }}
                      />
                    ) : (
                      <View
                        style={{
                          width: 52,
                          height: 74,
                          borderRadius: RADIUS.sm,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: c.goldSoft,
                        }}
                      >
                        {item.mediaType === 'movie' ? (
                          <Film size={20} color={c.gold} />
                        ) : (
                          <Tv size={20} color={c.gold} />
                        )}
                      </View>
                    )}

                    <View style={{ flex: 1, gap: 4 }}>
                      <AText weight="bold" numberOfLines={2} style={{ fontSize: 15 }}>
                        {item.title}
                      </AText>
                      <AText weight="medium" muted style={{ fontSize: 12 }}>
                        {item.mediaType === 'movie' ? 'Film' : 'Dizi'}
                        {item.year ? ` · ${item.year}` : ''}
                      </AText>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
                        <Pressable
                          onPress={() => {
                            tap();
                            aurumStore.getState().updateWatchItem(item.id, { status: NEXT_STATUS[item.status] });
                          }}
                          style={{
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderRadius: RADIUS.pill,
                            backgroundColor: st.bg,
                          }}
                        >
                          <AText weight="semibold" style={{ fontSize: 11.5, color: st.fg }}>
                            {STATUS_LABEL[item.status]}
                          </AText>
                        </Pressable>

                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Pressable
                              key={star}
                              hitSlop={4}
                              onPress={() => {
                                tap();
                                aurumStore
                                  .getState()
                                  .updateWatchItem(item.id, { rating: item.rating === star ? undefined : star });
                              }}
                            >
                              <Star
                                size={14}
                                color={star <= (item.rating ?? 0) ? c.gold : c.muted}
                                fill={star <= (item.rating ?? 0) ? c.gold : 'transparent'}
                              />
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    </View>

                    <View style={{ gap: 6 }}>
                      <Pressable
                        accessibilityLabel="Düzenle"
                        onPress={() => startEditWatch(item)}
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: RADIUS.sm,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: c.surface2,
                          borderWidth: 1,
                          borderColor: c.border,
                        }}
                      >
                        <Pencil size={13.5} color={c.text} />
                      </Pressable>
                      <Pressable
                        accessibilityLabel="Listeden sil"
                        onPress={() => aurumStore.getState().deleteWatchItem(item.id)}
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

                  {item.note ? (
                    <AText weight="regular" muted style={{ fontSize: 12.5, lineHeight: 18 }}>
                      {item.note}
                    </AText>
                  ) : null}
                </Panel>
              );
            })
          )}
        </>
      )}
    </Screen>
  );
}
