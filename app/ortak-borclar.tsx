import { useRouter } from 'expo-router';
import { Check, Lock, Plus, Share2, ShieldCheck, Trash2, UserPlus, Users, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Share, Switch, Text, TextInput, View } from 'react-native';
import { AText } from '@/components/ui/AText';
import { Field } from '@/components/ui/Controls';
import { DetailPageHeader } from '@/components/ui/PageHeader';
import { Panel } from '@/components/ui/Panel';
import { EmptyCard, GoldButton, ProgressBar, SecondaryButton } from '@/components/ui/Parts';
import { Screen, SectionTitle } from '@/components/ui/Screen';
import { todayISO } from '@/domain/dates';
import { formatMoney } from '@/domain/money';
import { AURUM_WEB_URL } from '@/lib/config';
import {
  addSharedRoomEntry,
  createSharedRoom,
  deleteSharedRoom,
  fetchSharedRooms,
  joinSharedRoom,
  type SharedRoom,
  updateSharedRoomMember,
} from '@/lib/supabase/devicesAndRooms';
import { useAuth } from '@/store/useAuth';
import { useAurum } from '@/store/useAurum';
import { useUi } from '@/store/useUi';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

export default function OrtakBorclarScreen() {
  const c = useColors();
  const router = useRouter();
  const auth = useAuth();
  const profileName = useAurum((s) => s.profile.name) || 'Melih';
  const showToast = useUi((s) => s.showToast);

  const [supported, setSupported] = useState(true);
  const [loading, setLoading] = useState(false);
  const [rooms, setRooms] = useState<SharedRoom[]>([]);

  // Create form toggle
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [passcode, setPasscode] = useState('');
  const [requireApproval, setRequireApproval] = useState(true);

  // Join form toggle
  const [joinOpen, setJoinOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [joinPasscode, setJoinPasscode] = useState('');
  const [joinErr, setJoinErr] = useState('');

  // Quick Entry Draft per Room
  const [entryRoomId, setEntryRoomId] = useState<string | null>(null);
  const [entryTitle, setEntryTitle] = useState('');
  const [entryAmount, setEntryAmount] = useState('');

  const loadRooms = useCallback(async () => {
    if (!auth.user) return;
    setLoading(true);
    try {
      const res = await fetchSharedRooms();
      setSupported(res.supported);
      setRooms(res.rooms);
    } catch (ex) {
      showToast(ex instanceof Error ? ex.message : 'Ortak odalar yüklenemedi', 'error');
    } finally {
      setLoading(false);
    }
  }, [auth.user, showToast]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  const handleCreate = async () => {
    if (!auth.user) return;
    const target = Number(targetAmount.replace(',', '.')) || 0;
    if (!title.trim() || target <= 0) {
      showToast('Başlık ve hedef tutar gir.', 'error');
      return;
    }
    try {
      await createSharedRoom({
        ownerId: auth.user.id,
        ownerName: profileName,
        title: title.trim(),
        unit: 'TRY',
        targetAmount: target,
        passcode: passcode.trim() || undefined,
        requireApproval,
        accentColor: '#D6BD8A',
      });
      setTitle('');
      setTargetAmount('');
      setPasscode('');
      setCreateOpen(false);
      showToast('Ortak oda oluşturuldu.');
      await loadRooms();
    } catch (ex) {
      showToast(ex instanceof Error ? ex.message : 'Oda oluşturulamadı.', 'error');
    }
  };

  const handleJoin = async () => {
    setJoinErr('');
    if (!inviteCode.trim()) {
      setJoinErr('Davet kodunu gir.');
      return;
    }
    const res = await joinSharedRoom({
      inviteCode: inviteCode.trim().toUpperCase(),
      passcode: joinPasscode.trim() || undefined,
      displayName: profileName,
    });
    if (!res.ok) {
      setJoinErr(res.error || 'Katılım başarısız.');
      return;
    }
    setInviteCode('');
    setJoinPasscode('');
    setJoinOpen(false);
    showToast(res.status === 'pending' ? 'İsteğin lider onayına gönderildi.' : 'Ortak odaya katıldın!');
    await loadRooms();
  };

  const handleShare = async (room: SharedRoom) => {
    const webUrl = `${AURUM_WEB_URL}/?ortak=${room.inviteCode}`;
    const msg = `Aurum Ortak Borç Odası: "${room.title}"\nDavet Kodu: ${room.inviteCode}${
      room.hasPasscode ? ' (Şifre korumalı)' : ''
    }\nBağlantı: ${webUrl}`;
    await Share.share({ message: msg });
  };

  const handleAddEntry = async (roomId: string) => {
    if (!auth.user) return;
    const amt = Number(entryAmount.replace(',', '.')) || 0;
    if (!entryTitle.trim() || amt <= 0) {
      showToast('Başlık ve tutar gir.', 'error');
      return;
    }
    try {
      await addSharedRoomEntry({
        roomId,
        authorId: auth.user.id,
        authorName: profileName,
        title: entryTitle.trim(),
        amount: amt,
        occurredOn: todayISO(),
      });
      setEntryTitle('');
      setEntryAmount('');
      setEntryRoomId(null);
      showToast('Ortak hareket eklendi.');
      await loadRooms();
    } catch (ex) {
      showToast(ex instanceof Error ? ex.message : 'Kayıt eklenemedi.', 'error');
    }
  };

  if (!auth.user) {
    return (
      <Screen tabs={false} header={<DetailPageHeader title="Ortak Borç & Taksitler" />}>
        <EmptyCard
          icon={<Users size={24} color={c.gold} />}
          title="Bulut Oturumu Gerekli"
          text="Ortak borç odası açmak, davet kodu paylaşmak ve grup üyeleriyle senkronize kalmak için önce Aurum Bulut hesabına giriş yap."
        >
          <GoldButton label="Giriş Yap" onPress={() => router.push('/giris')} />
        </EmptyCard>
      </Screen>
    );
  }

  return (
    <Screen tabs={false} header={<DetailPageHeader title="Ortak Borç & Taksitler" />}>
      {!supported ? (
        <Panel padding={SPACING.base}>
          <AText weight="semibold" style={{ color: c.warning, fontSize: 13 }}>
            Ortak Borç tabloları için Supabase SQL Editor&apos;de `202612090003_sessions_vault_shared_rooms.sql` dosyasını çalıştır.
          </AText>
        </Panel>
      ) : null}

      <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
        <View style={{ flex: 1 }}>
          <GoldButton
            label={createOpen ? 'Formu Kapat' : 'Yeni Oda Aç'}
            icon={<Plus size={15} color={c.onGold} />}
            onPress={() => {
              setCreateOpen((v) => !v);
              setJoinOpen(false);
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <SecondaryButton
            label={joinOpen ? 'Kapat' : 'Kod ile Katıl'}
            icon={<UserPlus size={15} color={c.gold} />}
            onPress={() => {
              setJoinOpen((v) => !v);
              setCreateOpen(false);
            }}
          />
        </View>
      </View>

      {createOpen ? (
        <Panel padding={SPACING.base} gap={SPACING.md}>
          <SectionTitle title="Yeni Ortak Alan" />
          <Field label="Oda Başlığı" value={title} onChangeText={setTitle} placeholder="ör. Ev Taksit / Kira" />
          <Field
            label="Hedef Toplam (TL)"
            value={targetAmount}
            onChangeText={(t) => setTargetAmount(t.replace(/[^0-9.,]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="ör. 24000"
          />
          <Field
            label="Oda Şifresi (Opsiyonel)"
            value={passcode}
            onChangeText={setPasscode}
            placeholder="Şifre koyarsan girenler sorulur"
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <AText weight="semibold" style={{ fontSize: 13, flex: 1 }}>
              Girişlerde lider onayı gerektir
            </AText>
            <Switch value={requireApproval} onValueChange={setRequireApproval} />
          </View>
          <GoldButton label="Odayı Oluştur" onPress={() => void handleCreate()} />
        </Panel>
      ) : null}

      {joinOpen ? (
        <Panel padding={SPACING.base} gap={SPACING.md}>
          <SectionTitle title="Davet Koduyla Katıl" />
          <Field
            label="6 Haneli Davet Kodu"
            value={inviteCode}
            onChangeText={(t) => setInviteCode(t.toUpperCase())}
            placeholder="ör. AURUM1"
          />
          <Field
            label="Oda Şifresi (Varsa)"
            value={joinPasscode}
            onChangeText={setJoinPasscode}
            placeholder="••••"
          />
          {joinErr ? <AText weight="semibold" style={{ color: c.neg, fontSize: 12 }}>{joinErr}</AText> : null}
          <GoldButton label="Odaya Katıl" onPress={() => void handleJoin()} />
        </Panel>
      ) : null}

      {loading && rooms.length === 0 ? (
        <Panel padding={SPACING.base}>
          <AText muted style={{ textAlign: 'center', fontSize: 13 }}>Ortak odalar yükleniyor…</AText>
        </Panel>
      ) : rooms.length === 0 ? (
        <EmptyCard
          icon={<Users size={24} color={c.gold} />}
          title="Henüz ortak oda yok"
          text="Ailenle veya arkadaşlarınla ortak taksit, borç veya ev masraflarını takip etmek için yeni bir oda oluştur ya da kodla katıl."
        />
      ) : (
        <View style={{ gap: SPACING.md }}>
          {rooms.map((room) => {
            const paid = room.entries.reduce((s, e) => s + e.amount, 0);
            const pct = room.targetAmount > 0 ? Math.min(1, paid / room.targetAmount) : 0;
            const isLeader = room.ownerId === auth.user?.id;
            const myMember = room.members.find((m) => m.userId === auth.user?.id);
            const canWrite = isLeader || Boolean(myMember?.status === 'approved' && myMember?.canAddEntries);

            return (
              <Panel key={room.id} padding={SPACING.base} gap={SPACING.md} style={{ borderTopWidth: 4, borderTopColor: room.accentColor }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <AText weight="bold" style={{ fontSize: 16 }}>{room.title}</AText>
                      {room.hasPasscode ? <Lock size={13} color={c.gold} /> : null}
                    </View>
                    <AText muted weight="medium" style={{ fontSize: 12 }}>
                      Kod: {room.inviteCode} · {room.members.length} katılımcı
                    </AText>
                  </View>
                  <Pressable
                    onPress={() => void handleShare(room)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: RADIUS.pill,
                      backgroundColor: c.goldSoft,
                      borderWidth: 1,
                      borderColor: c.goldBorder,
                    }}
                  >
                    <Share2 size={13} color={c.gold} />
                    <AText weight="bold" style={{ fontSize: 11.5, color: c.gold }}>Paylaş</AText>
                  </Pressable>
                </View>

                <View style={{ gap: 6 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <AText weight="bold" tabular style={{ fontSize: 14 }}>
                      {formatMoney(Math.round(paid * 100), { decimals: false })}
                    </AText>
                    <AText muted tabular style={{ fontSize: 12.5 }}>
                      Hedef: {formatMoney(Math.round(room.targetAmount * 100), { decimals: false })}
                    </AText>
                  </View>
                  <ProgressBar value={pct} color={room.accentColor} height={6} />
                </View>

                {/* Member Permissions (Leader) */}
                {isLeader && room.members.length > 0 ? (
                  <View style={{ gap: 6, paddingTop: 6, borderTopWidth: 1, borderColor: c.border }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <ShieldCheck size={13} color={c.gold} />
                      <AText weight="bold" muted style={{ fontSize: 11.5 }}>Katılımcılar & İzinler</AText>
                    </View>
                    {room.members.map((m) => (
                      <View
                        key={m.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: 8,
                          borderRadius: RADIUS.md,
                          backgroundColor: c.surface2,
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <AText weight="semibold" style={{ fontSize: 12.5 }}>{m.displayName}</AText>
                          <AText muted style={{ fontSize: 10.5 }}>
                            {m.role === 'leader' ? 'Lider' : m.status === 'pending' ? 'Onay Bekliyor' : 'Üye'}
                          </AText>
                        </View>
                        {m.role !== 'leader' ? (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            {m.status === 'pending' ? (
                              <>
                                <Pressable
                                  onPress={() => void updateSharedRoomMember(m.id, { status: 'approved' }).then(loadRooms)}
                                  style={{ padding: 6, borderRadius: 8, backgroundColor: c.posSoft }}
                                >
                                  <Check size={14} color={c.pos} />
                                </Pressable>
                                <Pressable
                                  onPress={() => void updateSharedRoomMember(m.id, { status: 'rejected' }).then(loadRooms)}
                                  style={{ padding: 6, borderRadius: 8, backgroundColor: c.negSoft }}
                                >
                                  <X size={14} color={c.neg} />
                                </Pressable>
                              </>
                            ) : (
                              <Pressable
                                onPress={() =>
                                  void updateSharedRoomMember(m.id, { canAddEntries: !m.canAddEntries }).then(loadRooms)
                                }
                                style={{
                                  paddingHorizontal: 8,
                                  paddingVertical: 4,
                                  borderRadius: RADIUS.pill,
                                  backgroundColor: m.canAddEntries ? c.posSoft : c.surface,
                                  borderWidth: 1,
                                  borderColor: c.border,
                                }}
                              >
                                <Text style={{ fontSize: 10.5, fontWeight: '700', color: m.canAddEntries ? c.pos : c.muted }}>
                                  {m.canAddEntries ? 'Yazabilir' : 'Sadece Görür'}
                                </Text>
                              </Pressable>
                            )}
                          </View>
                        ) : null}
                      </View>
                    ))}
                  </View>
                ) : null}

                {/* Entries */}
                <View style={{ gap: 6, paddingTop: 6, borderTopWidth: 1, borderColor: c.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <AText weight="bold" muted style={{ fontSize: 11.5 }}>
                      Son Hareketler ({room.entries.length})
                    </AText>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      {canWrite ? (
                        <Pressable onPress={() => setEntryRoomId(entryRoomId === room.id ? null : room.id)}>
                          <AText weight="bold" style={{ fontSize: 12, color: c.gold }}>
                            + Ödeme / Taksit Ekle
                          </AText>
                        </Pressable>
                      ) : null}
                      {isLeader ? (
                        <Pressable
                          onPress={() =>
                            void deleteSharedRoom(room.id).then(() => {
                              showToast('Oda kapatıldı.');
                              return loadRooms();
                            })
                          }
                        >
                          <Trash2 size={14} color={c.neg} />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>

                  {entryRoomId === room.id ? (
                    <View style={{ gap: 8, padding: 10, borderRadius: RADIUS.md, backgroundColor: c.surface2 }}>
                      <TextInput
                        value={entryTitle}
                        onChangeText={setEntryTitle}
                        placeholder="Açıklama (ör. 3. Taksit)"
                        placeholderTextColor={c.muted}
                        style={{ color: c.text, borderBottomWidth: 1, borderColor: c.border, paddingVertical: 6, fontSize: 13 }}
                      />
                      <TextInput
                        value={entryAmount}
                        onChangeText={(t) => setEntryAmount(t.replace(/[^0-9.,]/g, ''))}
                        keyboardType="decimal-pad"
                        placeholder="Tutar (TL)"
                        placeholderTextColor={c.muted}
                        style={{ color: c.text, borderBottomWidth: 1, borderColor: c.border, paddingVertical: 6, fontSize: 13 }}
                      />
                      <GoldButton label="Kaydet" onPress={() => void handleAddEntry(room.id)} />
                    </View>
                  ) : null}

                  {room.entries.slice(0, 5).map((e) => (
                    <View key={e.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 }}>
                      <View>
                        <AText weight="semibold" style={{ fontSize: 12.5 }}>{e.title}</AText>
                        <AText muted style={{ fontSize: 11 }}>{e.authorName} · {e.occurredOn}</AText>
                      </View>
                      <AText weight="bold" tabular style={{ fontSize: 12.5, color: c.pos }}>
                        {formatMoney(Math.round(e.amount * 100), { decimals: false })}
                      </AText>
                    </View>
                  ))}
                </View>
              </Panel>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
