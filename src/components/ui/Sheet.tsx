import React from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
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
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/** Alttan açılan, klavye, sabit aksiyon alanı ve güvenli alan uyumlu modal sayfa. */
export function Sheet({ visible, title, onClose, footer, children }: SheetProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const maxSheetHeight = Math.round(height * 0.9);

  const handleClose = () => {
    Keyboard.dismiss();
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' }}>
        <Pressable style={{ flex: 1 }} onPress={handleClose} accessibilityLabel="Kapat" />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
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
                onPress={handleClose}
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
                paddingBottom: footer ? SPACING.base : Math.max(insets.bottom, 16) + 12,
                gap: SPACING.base,
              }}
            >
              {children}
            </ScrollView>
            {footer ? (
              <View
                style={{
                  paddingHorizontal: SPACING.lg,
                  paddingTop: SPACING.md,
                  paddingBottom: Math.max(insets.bottom, 14) + 6,
                  borderTopWidth: 1,
                  borderTopColor: c.border,
                  backgroundColor: c.surface,
                  gap: SPACING.sm,
                }}
              >
                {footer}
              </View>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

export const BottomSheetContainer = Sheet;
