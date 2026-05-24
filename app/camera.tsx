import { Ionicons } from '@expo/vector-icons';
import { CameraType, CameraView, FlashMode, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MlkitOcr from 'react-native-mlkit-ocr';
import { SafeAreaView } from 'react-native-safe-area-context';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

// ─── Types ───────────────────────────────────────────────────────────────────

type ScreenState = 'camera' | 'processing' | 'confirm';

interface DetectedPrice {
  raw: string;
  display: string;
}

interface DetectedName {
  text: string;
  confidence: 'high' | 'medium';
}

// ─── Price extractor ──────────────────────────────────────────────────────────

function extractPrices(blocks: { text: string }[]): DetectedPrice[] {
  const fullText = blocks.map((b) => b.text).join(' ');
  const regex = /(?:₱|Php|PHP|P)?\s?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/g;
  const seen = new Set<string>();
  const results: DetectedPrice[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(fullText)) !== null) {
    const normalized = match[1].replace(/,/g, '');
    const num = parseFloat(normalized);
    if (isNaN(num) || num <= 0 || num > 999999) continue;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    results.push({
      raw: normalized,
      display: `₱${num.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    });
  }

  return results.sort((a, b) => parseFloat(a.raw) - parseFloat(b.raw));
}

// ─── Product name extractor ───────────────────────────────────────────────────

function extractProductNames(blocks: { text: string }[]): DetectedName[] {
  const SKIP_WORDS = new Set([
    'PRICE', 'PRICED', 'SALE', 'TOTAL', 'AMOUNT', 'PHP', 'PESO',
    'VAT', 'TAX', 'INCL', 'BARCODE', 'SKU', 'REF', 'CODE',
    'SPECIAL', 'OFFER', 'DISCOUNT', 'OFF', 'SAVE', 'BUY', 'GET',
    'PER', 'EACH', 'PCS', 'PC', 'KG', 'G', 'ML', 'L', 'OZ', 'LB',
  ]);

  const results: DetectedName[] = [];
  const seen = new Set<string>();

  for (const block of blocks) {
    const lines = block.text.split('\n').map((l) => l.trim()).filter(Boolean);

    for (const line of lines) {
      // Skip price-like strings
      if (/^[₱P]?\s?\d/.test(line)) continue;
      // Skip too short
      if (line.length < 3) continue;
      // Skip pure symbols/punctuation
      if (/^[^a-zA-Z]+$/.test(line)) continue;

      const key = line.toUpperCase();
      if (seen.has(key)) continue;
      if (SKIP_WORDS.has(key)) continue;
      seen.add(key);

      // High confidence: ALL CAPS with letters (classic price tag label)
      if (/^[A-Z0-9 \-\/\+\.&%]+$/.test(line) && /[A-Z]{2,}/.test(line)) {
        results.push({ text: line, confidence: 'high' });
      }
      // Medium confidence: mixed/title case with letters
      else if (/[a-zA-Z]{2,}/.test(line) && line.length >= 4 && line.length <= 60) {
        results.push({ text: line, confidence: 'medium' });
      }
    }
  }

  return results
    .sort((a, b) => {
      if (a.confidence !== b.confidence) return a.confidence === 'high' ? -1 : 1;
      return b.text.length - a.text.length;
    })
    .slice(0, 6);
}

// ─── Viewfinder ───────────────────────────────────────────────────────────────

function Viewfinder() {
  const size = SCREEN_W * 0.78;
  const corner = 26;
  const thickness = 3;
  const color = '#10B981';
  const c = { position: 'absolute' as const, width: corner, height: corner, borderColor: color };

  return (
    <View style={[vfStyles.box, { width: size, height: size * 0.48 }]}>
      <View style={[c, { top: 0, left: 0, borderTopWidth: thickness, borderLeftWidth: thickness, borderTopLeftRadius: 6 }]} />
      <View style={[c, { top: 0, right: 0, borderTopWidth: thickness, borderRightWidth: thickness, borderTopRightRadius: 6 }]} />
      <View style={[c, { bottom: 0, left: 0, borderBottomWidth: thickness, borderLeftWidth: thickness, borderBottomLeftRadius: 6 }]} />
      <View style={[c, { bottom: 0, right: 0, borderBottomWidth: thickness, borderRightWidth: thickness, borderBottomRightRadius: 6 }]} />
      <Text style={vfStyles.hint}>Aim at a price tag</Text>
    </View>
  );
}

const vfStyles = StyleSheet.create({
  box: { borderRadius: 8, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 10 },
  hint: { color: '#10B98199', fontSize: 12, fontWeight: '600', letterSpacing: 0.5 },
});

// ─── Permission Screen ────────────────────────────────────────────────────────

function PermissionScreen({ onRequest }: { onRequest: () => void }) {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.centerContainer}>
        <View style={styles.permIconWrap}>
          <Ionicons name="camera-outline" size={52} color="#10B981" />
        </View>
        <Text style={styles.permTitle}>Camera Access Needed</Text>
        <Text style={styles.permSub}>
          CartLens needs your camera to scan price tags. Photos are processed on-device and never uploaded.
        </Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={onRequest} activeOpacity={0.85}>
          <Text style={styles.primaryBtnText}>Grant Permission</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => router.back()} style={styles.ghostBtn}>
          <Text style={styles.ghostBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

// ─── Processing Screen ────────────────────────────────────────────────────────

function ProcessingScreen({ uri }: { uri: string }) {
  return (
    <View style={styles.processingContainer}>
      <Image source={{ uri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
      <View style={styles.processingOverlay}>
        <View style={styles.processingCard}>
          <ActivityIndicator size="large" color="#10B981" style={{ marginBottom: 16 }} />
          <Text style={styles.processingTitle}>Scanning Price Tag</Text>
          <Text style={styles.processingSub}>Reading text and detecting product info…</Text>
        </View>
      </View>
    </View>
  );
}

// ─── No Prices Found Screen ───────────────────────────────────────────────────

function NoPricesScreen({ uri, rawText, onRetry }: { uri: string; rawText: string; onRetry: () => void }) {
  return (
    <View style={styles.processingContainer}>
      <Image source={{ uri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
      <SafeAreaView style={styles.processingOverlay}>
        <View style={styles.nopriceCard}>
          <Ionicons name="search-outline" size={36} color="#F59E0B" style={{ marginBottom: 12 }} />
          <Text style={styles.nopriceTitle}>No Price Detected</Text>
          <Text style={styles.nopriceSub}>
            Couldn't find a number in the image. Make sure the price tag is clear and well-lit.
          </Text>
          {rawText.length > 0 && (
            <View style={styles.rawTextBox}>
              <Text style={styles.rawTextLabel}>Text found:</Text>
              <Text style={styles.rawTextContent} numberOfLines={3}>{rawText}</Text>
            </View>
          )}
          <TouchableOpacity style={styles.primaryBtn} onPress={onRetry} activeOpacity={0.85}>
            <Ionicons name="camera-reverse-outline" size={18} color="#0A0F1E" />
            <Text style={styles.primaryBtnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

// ─── Confirm Screen ───────────────────────────────────────────────────────────

interface ConfirmScreenProps {
  uri: string;
  prices: DetectedPrice[];
  names: DetectedName[];
  rawText: string;
  onRetake: () => void;
  onConfirm: (price: string, name: string) => void;
}

function ConfirmScreen({ uri, prices, names, rawText, onRetake, onConfirm }: ConfirmScreenProps) {
  const [selectedPrice, setSelectedPrice] = useState<string>(prices[0]?.raw ?? '');
  const [customPrice, setCustomPrice] = useState<string>('');
  const [useCustom, setUseCustom] = useState<boolean>(prices.length === 0);
  // Auto-populate with top detected name
  const [productName, setProductName] = useState<string>(names[0]?.text ?? '');

  const finalPrice = useCustom ? customPrice : selectedPrice;
  const isValid =
    productName.trim().length > 0 &&
    parseFloat(finalPrice) > 0 &&
    !isNaN(parseFloat(finalPrice));

  return (
    <View style={{ flex: 1, backgroundColor: '#0A0F1E' }}>
      {/* Thumbnail strip */}
      <View style={styles.thumbnailStrip}>
        <Image source={{ uri }} style={styles.thumbnail} resizeMode="cover" />
        <View style={styles.thumbnailOverlay}>
          <Ionicons name="checkmark-circle" size={20} color="#10B981" />
          <Text style={styles.thumbnailLabel}>Photo captured</Text>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.confirmContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── PRICE SECTION ── */}
        <Text style={styles.sectionLabel}>Detected Prices</Text>

        {prices.length > 0 ? (
          <>
            <View style={styles.priceGrid}>
              {prices.map((p) => {
                const active = !useCustom && selectedPrice === p.raw;
                return (
                  <TouchableOpacity
                    key={p.raw}
                    style={[styles.priceChip, active && styles.priceChipActive]}
                    onPress={() => { setSelectedPrice(p.raw); setUseCustom(false); }}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.priceChipText, active && styles.priceChipTextActive]}>
                      {p.display}
                    </Text>
                    {active && (
                      <Ionicons name="checkmark-circle" size={14} color="#10B981" style={{ marginLeft: 4 }} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or enter manually</Text>
              <View style={styles.dividerLine} />
            </View>
          </>
        ) : (
          <View style={styles.noPriceHint}>
            <Ionicons name="information-circle-outline" size={16} color="#F59E0B" />
            <Text style={styles.noPriceHintText}>No prices detected — enter manually below</Text>
          </View>
        )}

        {/* Manual price input */}
        <View style={[styles.manualPriceRow, useCustom && styles.manualPriceRowActive]}>
          <Text style={styles.pesoPrefix}>₱</Text>
          <TextInput
            style={styles.manualPriceInput}
            value={customPrice}
            onChangeText={(v) => { setCustomPrice(v); setUseCustom(true); }}
            placeholder="Enter price manually"
            placeholderTextColor="#374151"
            keyboardType="decimal-pad"
            returnKeyType="done"
            onFocus={() => setUseCustom(true)}
          />
        </View>

        {/* ── PRODUCT NAME SECTION ── */}
        <View style={styles.nameSectionHeader}>
          <Text style={styles.sectionLabel}>Product Name</Text>
          {names.length > 0 && (
            <Text style={styles.sectionHint}>tap a suggestion to use it</Text>
          )}
        </View>

        {/* Name suggestion chips from OCR */}
        {names.length > 0 && (
          <View style={styles.nameChipsRow}>
            {names.map((n) => {
              const active = productName === n.text;
              return (
                <TouchableOpacity
                  key={n.text}
                  style={[
                    styles.nameChip,
                    active && styles.nameChipActive,
                    n.confidence === 'high' && styles.nameChipHigh,
                  ]}
                  onPress={() => setProductName(n.text)}
                  activeOpacity={0.75}
                >
                  {n.confidence === 'high' && (
                    <Ionicons name="star" size={9} color="#10B981" style={{ marginRight: 3 }} />
                  )}
                  <Text
                    style={[styles.nameChipText, active && styles.nameChipTextActive]}
                    numberOfLines={1}
                  >
                    {n.text}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Editable name field */}
        <TextInput
          style={[styles.nameInput, productName.length > 0 && styles.nameInputFilled]}
          value={productName}
          onChangeText={setProductName}
          placeholder="e.g. Shampoo, Rice 5kg…"
          placeholderTextColor="#374151"
          returnKeyType="done"
          maxLength={60}
        />

        {names.length === 0 && (
          <View style={styles.noNameHint}>
            <Ionicons name="information-circle-outline" size={13} color="#6B7280" />
            <Text style={styles.noNameHintText}>No product name detected — type it above</Text>
          </View>
        )}

        {/* Raw OCR output */}
        {rawText.length > 0 && (
          <View style={styles.rawTextBox}>
            <Text style={styles.rawTextLabel}>Raw OCR output:</Text>
            <Text style={styles.rawTextContent} numberOfLines={4}>{rawText}</Text>
          </View>
        )}

        {/* Actions */}
        <View style={styles.confirmActions}>
          <TouchableOpacity style={styles.retakeBtn} onPress={onRetake} activeOpacity={0.85}>
            <Ionicons name="camera-reverse-outline" size={18} color="#F9FAFB" />
            <Text style={styles.retakeBtnText}>Retake</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.addToCartBtn, !isValid && styles.addToCartBtnDisabled]}
            onPress={() => { if (isValid) onConfirm(finalPrice, productName.trim()); }}
            activeOpacity={isValid ? 0.85 : 1}
          >
            <Ionicons name="cart-outline" size={18} color={isValid ? '#0A0F1E' : '#6B7280'} />
            <Text style={[styles.addToCartBtnText, !isValid && { color: '#6B7280' }]}>
              Add to Cart
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.confirmNote}>
          ✅ You're confirming — CartLens never adds items automatically.
        </Text>
      </ScrollView>
    </View>
  );
}

// ─── Main Camera Screen ───────────────────────────────────────────────────────

export default function CameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<FlashMode>('off');
  const [screen, setScreen] = useState<ScreenState>('camera');
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [detectedPrices, setDetectedPrices] = useState<DetectedPrice[]>([]);
  const [detectedNames, setDetectedNames] = useState<DetectedName[]>([]);
  const [rawOcrText, setRawOcrText] = useState<string>('');
  const cameraRef = useRef<CameraView>(null);
  const router = useRouter();

  if (!permission) return <SafeAreaView style={styles.safeArea} />;
  if (!permission.granted) return <PermissionScreen onRequest={requestPermission} />;

  if (screen === 'processing' && capturedUri) {
    return <ProcessingScreen uri={capturedUri} />;
  }

  if (screen === 'confirm' && capturedUri) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#0A0F1E' }}>
        <View style={styles.confirmTopBar}>
          <TouchableOpacity onPress={reset} style={styles.iconBtn}>
            <Ionicons name="close" size={22} color="#F9FAFB" />
          </TouchableOpacity>
          <Text style={styles.confirmTopTitle}>Confirm & Add</Text>
          <View style={{ width: 38 }} />
        </View>
        <ConfirmScreen
          uri={capturedUri}
          prices={detectedPrices}
          names={detectedNames}
          rawText={rawOcrText}
          onRetake={reset}
          onConfirm={handleConfirm}
        />
      </SafeAreaView>
    );
  }

  function reset() {
    setCapturedUri(null);
    setDetectedPrices([]);
    setDetectedNames([]);
    setRawOcrText('');
    setScreen('camera');
  }

  async function handleCapture() {
    if (!cameraRef.current || isCapturing) return;
    setIsCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.9 });
      if (!photo?.uri) return;

      setCapturedUri(photo.uri);
      setScreen('processing');

      // Run OCR
      const blocks = await MlkitOcr.detectFromUri(photo.uri);
      const fullText = blocks.map((b) => b.text).join('\n');
      setRawOcrText(fullText);

      // Extract both prices AND product names
      setDetectedPrices(extractPrices(blocks));
      setDetectedNames(extractProductNames(blocks));
      setScreen('confirm');
    } catch (err) {
      console.warn('OCR error:', err);
      setScreen('confirm');
    } finally {
      setIsCapturing(false);
    }
  }

  function handleConfirm(price: string, name: string) {
    router.replace({
      pathname: '/cart' as any,
      params: { confirmedPrice: price, confirmedName: name },
    });
  }

  const toggleFlash = () =>
    setFlash((f) => (f === 'off' ? 'on' : f === 'on' ? 'auto' : 'off'));

  const flashIcon =
    flash === 'on' ? 'flash' : flash === 'auto' ? 'flash-outline' : 'flash-off-outline';

  return (
    <View style={styles.cameraContainer}>
      <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing={facing} flash={flash} />

      <View style={styles.overlayTop} />
      <View style={styles.overlayBottom} />

      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Viewfinder />
        </View>
      </View>

      <SafeAreaView style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="close" size={24} color="#F9FAFB" />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>Scan Price Tag</Text>
        <TouchableOpacity onPress={toggleFlash} style={styles.flashBtn}>
          <Ionicons name={flashIcon as any} size={20} color="#F9FAFB" />
          <Text style={styles.flashLabel}>
            {flash === 'on' ? 'On' : flash === 'auto' ? 'Auto' : 'Off'}
          </Text>
        </TouchableOpacity>
      </SafeAreaView>

      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={styles.sideBtn}
          onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
        >
          <Ionicons name="camera-reverse-outline" size={26} color="#F9FAFB" />
          <Text style={styles.sideBtnLabel}>Flip</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleCapture}
          style={[styles.shutter, isCapturing && styles.shutterCapturing]}
          activeOpacity={0.8}
          disabled={isCapturing}
        >
          {isCapturing
            ? <ActivityIndicator color="#10B981" />
            : <View style={styles.shutterInner} />}
        </TouchableOpacity>

        <View style={styles.sideBtn} />
      </View>

      {Platform.OS === 'android' && <View style={{ height: 16 }} />}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const C = {
  bg: '#0A0F1E', surface: '#111827', surfaceAlt: '#1A2235',
  border: '#1F2937', borderLight: '#243047',
  accent: '#10B981', accentDim: '#10B98120',
  text: '#F9FAFB', textSub: '#9CA3AF', textMuted: '#4B5563',
  warning: '#F59E0B',
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.bg },
  centerContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },

  permIconWrap: { width: 96, height: 96, borderRadius: 28, backgroundColor: C.accentDim, borderWidth: 1, borderColor: C.accent + '40', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  permTitle: { fontSize: 22, fontWeight: '800', color: C.text, marginBottom: 12, textAlign: 'center' },
  permSub: { fontSize: 14, color: C.textSub, textAlign: 'center', lineHeight: 22, marginBottom: 32 },

  primaryBtn: { backgroundColor: C.accent, borderRadius: 14, paddingVertical: 15, paddingHorizontal: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 10, width: '100%' },
  primaryBtnText: { fontSize: 15, fontWeight: '700', color: '#0A0F1E' },
  ghostBtn: { padding: 12 },
  ghostBtnText: { fontSize: 14, color: C.textMuted },

  cameraContainer: { flex: 1, backgroundColor: '#000' },
  overlayTop: { position: 'absolute', top: 0, left: 0, right: 0, height: SCREEN_H * 0.22, backgroundColor: 'rgba(0,0,0,0.55)' },
  overlayBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, height: SCREEN_H * 0.28, backgroundColor: 'rgba(0,0,0,0.55)' },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  iconBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  topBarTitle: { fontSize: 15, fontWeight: '700', color: C.text, letterSpacing: 0.3 },
  flashBtn: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6, gap: 2 },
  flashLabel: { fontSize: 10, color: C.text, fontWeight: '600' },
  bottomBar: { position: 'absolute', bottom: 36, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 48 },
  sideBtn: { width: 52, alignItems: 'center', gap: 4 },
  sideBtnLabel: { fontSize: 11, color: C.text, fontWeight: '600' },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: C.text, alignItems: 'center', justifyContent: 'center' },
  shutterCapturing: { borderColor: C.accent },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: C.text },

  processingContainer: { flex: 1, backgroundColor: '#000' },
  processingOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 32 },
  processingCard: { backgroundColor: C.surface, borderRadius: 20, padding: 32, alignItems: 'center', width: '100%', borderWidth: 1, borderColor: C.border },
  processingTitle: { fontSize: 18, fontWeight: '700', color: C.text, marginBottom: 6 },
  processingSub: { fontSize: 13, color: C.textSub, textAlign: 'center' },

  nopriceCard: { backgroundColor: C.surface, borderRadius: 20, padding: 28, alignItems: 'center', width: '100%', borderWidth: 1, borderColor: C.border },
  nopriceTitle: { fontSize: 18, fontWeight: '700', color: C.text, marginBottom: 8 },
  nopriceSub: { fontSize: 13, color: C.textSub, textAlign: 'center', lineHeight: 20, marginBottom: 20 },

  rawTextBox: { backgroundColor: C.surfaceAlt, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: C.border, marginTop: 12, width: '100%' },
  rawTextLabel: { fontSize: 10, fontWeight: '700', color: C.textMuted, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 4 },
  rawTextContent: { fontSize: 12, color: C.textSub, lineHeight: 18 },

  confirmTopBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.border, backgroundColor: C.bg },
  confirmTopTitle: { fontSize: 15, fontWeight: '700', color: C.text },

  thumbnailStrip: { height: 120, marginHorizontal: 16, marginTop: 12, borderRadius: 14, overflow: 'hidden' },
  thumbnail: { width: '100%', height: '100%' },
  thumbnailOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 12, paddingVertical: 8 },
  thumbnailLabel: { fontSize: 12, fontWeight: '600', color: C.text },

  confirmContent: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40 },

  sectionLabel: { fontSize: 11, fontWeight: '700', color: C.textSub, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },

  priceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  priceChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: C.border },
  priceChipActive: { backgroundColor: C.accentDim, borderColor: C.accent },
  priceChipText: { fontSize: 15, fontWeight: '700', color: C.textSub },
  priceChipTextActive: { color: C.accent },

  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: C.border },
  dividerText: { fontSize: 11, color: C.textMuted },

  noPriceHint: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F59E0B11', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: '#F59E0B33', marginBottom: 12 },
  noPriceHintText: { fontSize: 12, color: C.warning, flex: 1 },

  manualPriceRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surfaceAlt, borderRadius: 12, borderWidth: 1, borderColor: C.borderLight, paddingLeft: 14 },
  manualPriceRowActive: { borderColor: C.accent },
  pesoPrefix: { fontSize: 18, fontWeight: '700', color: C.accent, marginRight: 6 },
  manualPriceInput: { flex: 1, fontSize: 18, fontWeight: '600', color: C.text, paddingVertical: 14, paddingRight: 14 },

  // ── Product name section ──
  nameSectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20, marginBottom: 10 },
  sectionHint: { fontSize: 11, color: C.textMuted, fontStyle: 'italic' },

  nameChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 10 },
  nameChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: C.border, maxWidth: '100%' },
  nameChipHigh: { borderColor: C.accent + '55' },
  nameChipActive: { backgroundColor: C.accentDim, borderColor: C.accent },
  nameChipText: { fontSize: 12, fontWeight: '600', color: C.textSub },
  nameChipTextActive: { color: C.accent },

  nameInput: { backgroundColor: C.surfaceAlt, borderRadius: 12, borderWidth: 1, borderColor: C.borderLight, paddingHorizontal: 14, paddingVertical: 14, fontSize: 15, color: C.text },
  nameInputFilled: { borderColor: C.accent + '55' },

  noNameHint: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  noNameHintText: { fontSize: 11, color: C.textMuted },

  confirmActions: { flexDirection: 'row', gap: 10, marginTop: 28 },
  retakeBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: C.surface, borderRadius: 14, paddingVertical: 15, borderWidth: 1, borderColor: C.border },
  retakeBtnText: { fontSize: 14, fontWeight: '700', color: C.text },
  addToCartBtn: { flex: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: C.accent, borderRadius: 14, paddingVertical: 15 },
  addToCartBtnDisabled: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  addToCartBtnText: { fontSize: 14, fontWeight: '700', color: '#0A0F1E' },

  confirmNote: { fontSize: 11, color: C.textMuted, textAlign: 'center', marginTop: 16, lineHeight: 16 },
});