import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';
import { AText } from './AText';

interface SheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

/** Alttan açılan, klavye ve güvenli alan uyumlu modal sayfa. */
export function Sheet({ visible, title, onClose, children }: SheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const maxSheetHeight = Math.round(height * 0.88);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Kapat" />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ width: '100%', alignItems: 'center' }}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 560,
              maxHeight: maxSheetHeight,
              overflow: 'hidden',
              backgroundColor: c.surface,
              borderTopLeftRadius: RADIUS.xl,
              borderTopRightRadius: RADIUS.xl,
              borderWidth: 1,
              borderBottomWidth: 0,
              borderColor: c.borderStrong,
              paddingTop: 10,
            }}
          >
            <View style={{ alignItems: 'center', paddingBottom: 8 }}>
              <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: c.borderStrong }} />
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: SPACING.lg,
                paddingBottom: SPACING.md,
                borderBottomWidth: 1,
                borderBottomColor: c.border,
              }}
            >
              <AText weight="bold" style={{ fontSize: 17, letterSpacing: -0.2 }}>
                {title}
              </AText>
              <Pressable
                onPress={onClose}
                accessibilityLabel="Kapat"
                style={({ pressed }) => ({
                  width: 32,
                  height: 32,
                  borderRadius: RADIUS.sm,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: c.surface2,
                  borderWidth: 1,
                  borderColor: c.border,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <X size={15} color={c.text} />
              </Pressable>
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingHorizontal: SPACING.lg,
                paddingTop: SPACING.base,
                paddingBottom: Math.max(insets.bottom, 16) + 12,
                gap: SPACING.base,
              }}
            >
              {children}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

export const BottomSheetContainer = Sheet;
