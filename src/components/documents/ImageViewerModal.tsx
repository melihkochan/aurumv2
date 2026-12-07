import { Download, RotateCcw, Share2, X, ZoomIn, ZoomOut } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Image, Modal, Platform, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AText } from '@/components/ui/AText';
import { IconButton } from '@/components/ui/Parts';
import { useColors } from '@/theme/colors';
import { RADIUS } from '@/theme/radius';
import { SPACING } from '@/theme/spacing';

interface ImageViewerModalProps {
  visible: boolean;
  uri: string | null;
  title: string;
  onClose: () => void;
  onDownload: () => void;
}

export function ImageViewerModal({
  visible,
  uri,
  title,
  onClose,
  onDownload,
}: ImageViewerModalProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [zoom, setZoom] = useState(1);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (!visible) return;
    setZoom(1);
    scale.value = 1;
  }, [visible, uri, scale]);

  useEffect(() => {
    scale.value = reduced ? zoom : withTiming(zoom, { duration: 160 });
  }, [zoom, reduced, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const adjustZoom = (delta: number) => {
    setZoom((z) => Math.max(1, Math.min(3, Number((z + delta).toFixed(2)))));
  };

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#0A0B0D' }}>
        {/* Üst Araç Çubuğu */}
        <View
          style={{
            paddingTop: insets.top + 10,
            paddingBottom: 12,
            paddingHorizontal: SPACING.lg,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            borderBottomWidth: 1,
            borderBottomColor: c.border,
            backgroundColor: '#101113',
          }}
        >
          <View style={{ flex: 1 }}>
            <AText weight="bold" style={{ fontSize: 15, color: '#F3F1EB' }} numberOfLines={1}>
              {title}
            </AText>
            <AText weight="medium" style={{ fontSize: 11.5, color: '#92939A' }}>
              Yakınlaştırma: %{Math.round(zoom * 100)}
            </AText>
          </View>
          <IconButton accessibilityLabel="İndir veya paylaş" onPress={onDownload}>
            {Platform.OS === 'web' ? <Download size={16} color={c.gold} /> : <Share2 size={16} color={c.gold} />}
          </IconButton>
          <IconButton accessibilityLabel="Tam ekran görseli kapat" onPress={onClose}>
            <X size={16} color="#F3F1EB" />
          </IconButton>
        </View>

        {/* Yakınlaştırılabilir Görsel Alanı */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            minWidth: width,
            minHeight: Math.max(320, height - 160),
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          maximumZoomScale={3}
          minimumZoomScale={1}
          horizontal={zoom > 1}
        >
          {uri ? (
            <Pressable onPress={() => setZoom((z) => (z > 1 ? 1 : 2))}>
              <Animated.View style={animStyle}>
                <Image
                  source={{ uri }}
                  resizeMode="contain"
                  style={{
                    width: Math.min(width - 32, 680),
                    height: Math.max(300, height - 220),
                  }}
                />
              </Animated.View>
            </Pressable>
          ) : (
            <AText weight="medium" style={{ fontSize: 13, color: '#92939A' }}>
              Görsel yüklenemedi.
            </AText>
          )}
        </ScrollView>

        {/* Alt Yakınlaştırma Kontrolü */}
        <View
          style={{
            paddingBottom: Math.max(insets.bottom, 14) + 6,
            paddingTop: 10,
            paddingHorizontal: SPACING.lg,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            borderTopWidth: 1,
            borderTopColor: c.border,
            backgroundColor: '#101113',
          }}
        >
          <IconButton accessibilityLabel="Uzaklaştır" onPress={() => adjustZoom(-0.5)}>
            <ZoomOut size={16} color="#F3F1EB" />
          </IconButton>
          <Pressable
            onPress={() => setZoom(1)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: RADIUS.pill,
              backgroundColor: '#191A1D',
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            <RotateCcw size={13} color={c.gold} />
            <AText weight="semibold" tabular style={{ fontSize: 12.5, color: '#F3F1EB' }}>
              %{Math.round(zoom * 100)}
            </AText>
          </Pressable>
          <IconButton accessibilityLabel="Yakınlaştır" onPress={() => adjustZoom(0.5)}>
            <ZoomIn size={16} color="#F3F1EB" />
          </IconButton>
        </View>
      </View>
    </Modal>
  );
}
