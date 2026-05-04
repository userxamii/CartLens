import { Ionicons } from '@expo/vector-icons';
import { CameraType, CameraView, FlashMode, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
    Dimensions,
    Image,
    Platform,
    SafeAreaView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

// ─── Viewfinder overlay ───────────────────────────────────────────────────────

function Viewfinder() {
  const size = SCREEN_W * 0.72;
  const corner = 24;
  const thickness = 3;
  const color = '#10B981';

  const cornerStyle = {
    position: 'absolute' as const,
    width: corner,
    height: corner,
    borderColor: color,
  };

  return (
    <View style={[viewfinderStyles.box, { width: size, height: size * 0.55 }]}>
      {/* Top-left */}
      <View style={[cornerStyle, { top: 0, left: 0, borderTopWidth: thickness, borderLeftWidth: thickness, borderTopLeftRadius: 6 }]} />
      {/* Top-right */}
      <View style={[cornerStyle, { top: 0, right: 0, borderTopWidth: thickness, borderRightWidth: thickness, borderTopRightRadius: 6 }]} />
      {/* Bottom-left */}
      <View style={[cornerStyle, { bottom: 0, left: 0, borderBottomWidth: thickness, borderLeftWidth: thickness, borderBottomLeftRadius: 6 }]} />
      {/* Bottom-right */}
      <View style={[cornerStyle, { bottom: 0, right: 0, borderBottomWidth: thickness, borderRightWidth: thickness, borderBottomRightRadius: 6 }]} />

      {/* Scan line hint */}
      <Text style={viewfinderStyles.hint}>Aim at a price tag</Text>
    </View>
  );
}

const viewfinderStyles = StyleSheet.create({
  box: {
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 10,
  },
  hint: {
    color: '#10B98199',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
});

// ─── Permission Screen ────────────────────────────────────────────────────────

function PermissionScreen({ onRequest }: { onRequest: () => void }) {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.permContainer}>
        <View style={styles.permIconWrap}>
          <Ionicons name="camera-outline" size={52} color="#10B981" />
        </View>
        <Text style={styles.permTitle}>Camera Access Needed</Text>
        <Text style={styles.permSub}>
          CartLens needs your camera to capture price tags. Your photos are never stored or uploaded.
        </Text>
        <TouchableOpacity style={styles.permBtn} onPress={onRequest} activeOpacity={0.85}>
          <Text style={styles.permBtnText}>Grant Permission</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.back()} style={styles.permBackBtn}>
          <Text style={styles.permBackText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

// ─── Preview Screen ───────────────────────────────────────────────────────────

interface PreviewScreenProps {
  uri: string;
  onRetake: () => void;
  onUse: () => void;
}

function PreviewScreen({ uri, onRetake, onUse }: PreviewScreenProps) {
  return (
    <View style={styles.previewContainer}>
      {/* Photo */}
      <Image source={{ uri }} style={styles.previewImage} resizeMode="cover" />

      {/* Dark overlay top */}
      <SafeAreaView style={styles.previewTopBar}>
        <Text style={styles.previewLabel}>Photo Preview</Text>
        <View style={styles.previewBadge}>
          <Ionicons name="checkmark-circle" size={14} color="#10B981" />
          <Text style={styles.previewBadgeText}>Captured</Text>
        </View>
      </SafeAreaView>

      {/* Bottom actions */}
      <View style={styles.previewActions}>
        <TouchableOpacity style={styles.retakeBtn} onPress={onRetake} activeOpacity={0.85}>
          <Ionicons name="camera-reverse-outline" size={20} color="#F9FAFB" />
          <Text style={styles.retakeBtnText}>Retake</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.useBtn} onPress={onUse} activeOpacity={0.85}>
          <Text style={styles.useBtnText}>Use Photo</Text>
          <Ionicons name="arrow-forward" size={18} color="#0A0F1E" />
        </TouchableOpacity>
      </View>

      {/* OCR coming soon banner */}
      <View style={styles.ocrBanner}>
        <Ionicons name="scan-outline" size={14} color="#F59E0B" />
        <Text style={styles.ocrBannerText}>
          OCR price detection coming in Phase 2
        </Text>
      </View>
    </View>
  );
}

// ─── Main Camera Screen ───────────────────────────────────────────────────────

export default function CameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<FlashMode>('off');
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const cameraRef = useRef<CameraView>(null);
  const router = useRouter();

  // ── Permission not yet determined ──
  if (!permission) {
    return <SafeAreaView style={styles.safeArea} />;
  }

  // ── Permission denied ──
  if (!permission.granted) {
    return <PermissionScreen onRequest={requestPermission} />;
  }

  // ── Preview after capture ──
  if (capturedUri) {
    return (
      <PreviewScreen
        uri={capturedUri}
        onRetake={() => setCapturedUri(null)}
        onUse={() => {
          // Phase 2: pass image to OCR here
          // For now just go back to cart
          router.back();
        }}
      />
    );
  }

  // ── Capture ──
  const handleCapture = async () => {
    if (!cameraRef.current || isCapturing) return;
    setIsCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.85 });
      if (photo?.uri) setCapturedUri(photo.uri);
    } catch (e) {
      console.warn('Capture failed:', e);
    } finally {
      setIsCapturing(false);
    }
  };

  const toggleFlash = () =>
    setFlash((prev) => (prev === 'off' ? 'on' : prev === 'on' ? 'auto' : 'off'));

  const flashIcon =
    flash === 'on' ? 'flash' : flash === 'auto' ? 'flash-outline' : 'flash-off-outline';

  const flashLabel =
    flash === 'on' ? 'On' : flash === 'auto' ? 'Auto' : 'Off';

  // ── Camera View ──
  return (
    <View style={styles.cameraContainer}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing={facing}
        flash={flash}
      />

      {/* Dimmed overlay sides */}
      <View style={styles.overlayTop} />
      <View style={styles.overlayBottom} />

      {/* Viewfinder */}
      <View style={styles.viewfinderArea}>
        <Viewfinder />
      </View>

      {/* Top bar */}
      <SafeAreaView style={styles.topBar}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.iconBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="close" size={24} color="#F9FAFB" />
        </TouchableOpacity>

        <Text style={styles.topBarTitle}>Scan Price Tag</Text>

        {/* Flash toggle */}
        <TouchableOpacity onPress={toggleFlash} style={styles.flashBtn}>
          <Ionicons name={flashIcon as any} size={20} color="#F9FAFB" />
          <Text style={styles.flashLabel}>{flashLabel}</Text>
        </TouchableOpacity>
      </SafeAreaView>

      {/* Bottom controls */}
      <View style={styles.bottomBar}>
        {/* Flip camera */}
        <TouchableOpacity
          onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
          style={styles.sideBtn}
        >
          <Ionicons name="camera-reverse-outline" size={26} color="#F9FAFB" />
          <Text style={styles.sideBtnLabel}>Flip</Text>
        </TouchableOpacity>

        {/* Shutter */}
        <TouchableOpacity
          onPress={handleCapture}
          style={[styles.shutter, isCapturing && styles.shutterCapturing]}
          activeOpacity={0.8}
          disabled={isCapturing}
        >
          <View style={styles.shutterInner} />
        </TouchableOpacity>

        {/* Placeholder to balance layout */}
        <View style={styles.sideBtn} />
      </View>

      {/* Safe area spacer on Android */}
      {Platform.OS === 'android' && <View style={{ height: 16 }} />}
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#0A0F1E' },

  // ── Permission ──
  permContainer: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 32,
  },
  permIconWrap: {
    width: 96, height: 96, borderRadius: 28,
    backgroundColor: '#10B98120', borderWidth: 1, borderColor: '#10B98140',
    alignItems: 'center', justifyContent: 'center', marginBottom: 24,
  },
  permTitle: { fontSize: 22, fontWeight: '800', color: '#F9FAFB', marginBottom: 12, textAlign: 'center' },
  permSub: { fontSize: 14, color: '#9CA3AF', textAlign: 'center', lineHeight: 22, marginBottom: 32 },
  permBtn: {
    backgroundColor: '#10B981', borderRadius: 14, paddingVertical: 16,
    paddingHorizontal: 40, marginBottom: 12,
  },
  permBtnText: { fontSize: 16, fontWeight: '700', color: '#0A0F1E' },
  permBackBtn: { padding: 10 },
  permBackText: { fontSize: 14, color: '#6B7280' },

  // ── Camera ──
  cameraContainer: { flex: 1, backgroundColor: '#000' },

  overlayTop: {
    position: 'absolute', top: 0, left: 0, right: 0,
    height: SCREEN_H * 0.22, backgroundColor: 'rgba(0,0,0,0.55)',
  },
  overlayBottom: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    height: SCREEN_H * 0.28, backgroundColor: 'rgba(0,0,0,0.55)',
  },

  viewfinderArea: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },

  topBar: {
    position: 'absolute', top: 0, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8,
  },
  iconBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center', justifyContent: 'center',
  },
  topBarTitle: { fontSize: 15, fontWeight: '700', color: '#F9FAFB', letterSpacing: 0.3 },
  flashBtn: {
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6, gap: 2,
  },
  flashLabel: { fontSize: 10, color: '#F9FAFB', fontWeight: '600' },

  bottomBar: {
    position: 'absolute', bottom: 36, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', paddingHorizontal: 48,
  },
  sideBtn: { width: 52, alignItems: 'center', gap: 4 },
  sideBtnLabel: { fontSize: 11, color: '#F9FAFB', fontWeight: '600' },

  shutter: {
    width: 76, height: 76, borderRadius: 38,
    borderWidth: 4, borderColor: '#F9FAFB',
    alignItems: 'center', justifyContent: 'center',
  },
  shutterCapturing: { borderColor: '#10B981' },
  shutterInner: {
    width: 58, height: 58, borderRadius: 29,
    backgroundColor: '#F9FAFB',
  },

  // ── Preview ──
  previewContainer: { flex: 1, backgroundColor: '#000' },
  previewImage: { ...StyleSheet.absoluteFillObject },

  previewTopBar: {
    position: 'absolute', top: 0, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 12,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingBottom: 12,
  },
  previewLabel: { fontSize: 16, fontWeight: '700', color: '#F9FAFB' },
  previewBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: '#10B98122', borderRadius: 20,
    paddingHorizontal: 10, paddingVertical: 4,
    borderWidth: 1, borderColor: '#10B98155',
  },
  previewBadgeText: { fontSize: 12, fontWeight: '600', color: '#10B981' },

  previewActions: {
    position: 'absolute', bottom: 48, left: 24, right: 24,
    flexDirection: 'row', gap: 12,
  },
  retakeBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 14, paddingVertical: 16,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  retakeBtnText: { fontSize: 15, fontWeight: '700', color: '#F9FAFB' },
  useBtn: {
    flex: 1.4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, backgroundColor: '#10B981', borderRadius: 14, paddingVertical: 16,
  },
  useBtnText: { fontSize: 15, fontWeight: '700', color: '#0A0F1E' },

  ocrBanner: {
    position: 'absolute', bottom: 16, left: 24, right: 24,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: 'rgba(245,158,11,0.12)',
    borderRadius: 10, paddingVertical: 8,
    borderWidth: 1, borderColor: 'rgba(245,158,11,0.3)',
  },
  ocrBannerText: { fontSize: 12, color: '#F59E0B', fontWeight: '600' },
});