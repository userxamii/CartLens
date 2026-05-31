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
import { getTheme } from '../lib/theme';
import { useThemeStore } from '../lib/themeStore';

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

// ─── OCR text normalization ───────────────────────────────────────────────────

function normalizeOcrText(text: string): string {
  // 1. Normalize currency prefixed values: e.g. ₱1OO.OO -> ₱100.00
  const prefixRegex = /(₱|Php|PHP|P(?![a-zA-Z])|F(?![a-zA-Z])|₧|₽|£|\$)\s*([0-9OoIlSsBZ.,]+)/gi;
  text = text.replace(prefixRegex, (match, prefix, priceStr) => {
    const cleanPrice = priceStr
      .replace(/[Oo]/g, '0')
      .replace(/[Il]/g, '1')
      .replace(/[Ss]/g, '5')
      .replace(/B/g, '8')
      .replace(/Z/g, '2');
    return prefix + cleanPrice;
  });

  // 2. Normalize currency suffixed values: e.g. 1OO.OO Pesos -> 100.00 Pesos
  const suffixRegex = /([0-9OoIlSsBZ.,]+)\s*(₱|Php|PHP|pesos?|P(?![a-zA-Z])|F(?![a-zA-Z])|₧|₽|£|\$)/gi;
  text = text.replace(suffixRegex, (match, priceStr, suffix) => {
    const cleanPrice = priceStr
      .replace(/[Oo]/g, '0')
      .replace(/[Il]/g, '1')
      .replace(/[Ss]/g, '5')
      .replace(/B/g, '8')
      .replace(/Z/g, '2');
    return cleanPrice + ' ' + suffix;
  });

  // 3. Normalize standalone numbers that look like prices but have OCR typos (e.g. 1OO.OO or 99.5O)
  const standaloneRegex = /\b([0-9]+[OoIlSsBZ.,]+|[OoIlSsBZ.,]+[0-9]+[0-9OoIlSsBZ.,]*)\b/g;
  text = text.replace(standaloneRegex, (match) => {
    if (match.includes('.') || match.includes(',')) {
      return match
        .replace(/[Oo]/g, '0')
        .replace(/[Il]/g, '1')
        .replace(/[Ss]/g, '5')
        .replace(/B/g, '8')
        .replace(/Z/g, '2');
    }
    return match;
  });

  return text;
}

// ─── Price extractor ──────────────────────────────────────────────────────────

function extractPrices(blocks: { text: string }[]): DetectedPrice[] {
  const fullText = normalizeOcrText(blocks.map((b) => b.text).join('\n'));
  const results: DetectedPrice[] = [];
  const seen = new Set<string>();

  // 1. Identify date and time patterns to exclude their ranges
  const excludedRanges: { start: number; end: number }[] = [];
  
  // Date patterns (e.g., DD/MM/YYYY, YYYY-MM-DD, DD.MM.YY)
  const dateRegex = /\b\d{1,4}[/\-.]\d{1,2}[/\-.]\d{1,4}\b/g;
  let m: RegExpExecArray | null;
  while ((m = dateRegex.exec(fullText)) !== null) {
    excludedRanges.push({ start: m.index, end: m.index + m[0].length });
  }

  // Time patterns (e.g., 10:30, 14:25:00, 9:00 AM)
  const timeRegex = /\b\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?\b/gi;
  while ((m = timeRegex.exec(fullText)) !== null) {
    excludedRanges.push({ start: m.index, end: m.index + m[0].length });
  }

  const isExcluded = (start: number, end: number) => {
    return excludedRanges.some(r => (start >= r.start && start < r.end) || (end > r.start && end <= r.end));
  };

  // Regex matches optional currency prefix followed by a full number (avoid splitting)
  const priceRegex = /(?:(₱|Php|PHP|P(?![a-zA-Z])|F(?![a-zA-Z])|₧|₽|£|\$)\s*)?(\d+(?:,\d{3})*(?:\.\d+)?)/gi;
  const candidates: { raw: string; num: number; score: number; display: string }[] = [];

  while ((m = priceRegex.exec(fullText)) !== null) {
    const matchStr = m[0];
    const prefix = m[1];
    const numberStr = m[2];
    const matchIndex = m.index;
    const matchLength = matchStr.length;

    if (isExcluded(matchIndex, matchIndex + matchLength)) {
      continue;
    }

    const normalized = numberStr.replace(/,/g, '');
    const num = parseFloat(normalized);

    if (isNaN(num) || num <= 0 || num > 999999) {
      continue;
    }

    const hasDecimals = numberStr.includes('.');
    const decimalPart = hasDecimals ? numberStr.split('.')[1] : '';
    if (decimalPart.length > 2) {
      continue;
    }

    const charBefore = matchIndex > 0 ? fullText[matchIndex - 1] : '';
    if (/[a-zA-Z]/i.test(charBefore) && !prefix) {
      continue;
    }

    // Skip if preceded by identifier words (e.g. SKU 48920, Qty 3)
    const SKIP_PREFIX_WORDS = new Set([
      'SKU', 'BARCODE', 'CODE', 'REF', 'ID', 'TEL', 'PHONE', 
      'QTY', 'QUANTITY', 'VOL', 'VOLUME', 'SIZE', 'NET', 'WT', 'WEIGHT', 
      'DATE', 'TIME', 'NO', 'NUM'
    ]);
    const prefixText = fullText.substring(0, matchIndex);
    const lastWordMatch = prefixText.match(/([a-zA-Z]+)\s*$/);
    if (lastWordMatch && !prefix) {
      const prevWord = lastWordMatch[1].toUpperCase();
      if (SKIP_PREFIX_WORDS.has(prevWord)) {
        continue;
      }
    }

    const suffixText = fullText.substring(matchIndex + matchLength);
    const currencySuffixMatch = suffixText.match(/^\s*(?:₱|Php|PHP|pesos?|P(?![a-zA-Z])|F(?![a-zA-Z])|₧|₽|£|\$)/i);
    const hasCurrencySuffix = !!currencySuffixMatch;

    const unitMatch = suffixText.match(/^\s*(?:g|kg|ml|l|pcs|pc|x|%|oz|lbs|fl\.?\s*oz|mm|cm|in|inch|meters|m|v|w|mah|am|pm|s|h|hr|mins?|items?|pack|bag|box|can|bottle|tbsp|tsp|cup|d|y|yr|yrs|years?|days?|weeks?|months?)\b/i);

    if (unitMatch && !hasCurrencySuffix) {
      continue;
    }

    let score = 0;

    if (prefix || hasCurrencySuffix) {
      score += 100;
    }

    if (decimalPart.length === 2) {
      score += 50;
    } else if (decimalPart.length === 1) {
      score += 10;
    }

    if (num >= 10 && num <= 1000) {
      score += 20;
    } else if (num > 1000 && num <= 5000) {
      score += 5;
    }

    if (num < 10 && !prefix && !hasCurrencySuffix) {
      score -= 30;
    }

    if (num > 5000 && !prefix && !hasCurrencySuffix) {
      score -= 20;
    }

    const display = `₱${num.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    candidates.push({
      raw: normalized,
      num,
      score,
      display,
    });
  }

  // Sort: highest score first, then lowest price first to prioritize sale price
  candidates.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return a.num - b.num;
  });

  for (const c of candidates) {
    if (seen.has(c.raw)) continue;
    seen.add(c.raw);
    results.push({
      raw: c.raw,
      display: c.display,
    });
  }

  return results;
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
  const color = '#F97316';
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
  hint: { color: '#F9731699', fontSize: 12, fontWeight: '600', letterSpacing: 0.5 },
});

// ─── Permission Screen ────────────────────────────────────────────────────────

function PermissionScreen({ onRequest }: { onRequest: () => void }) {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.centerContainer}>
        <View style={styles.permIconWrap}>
          <Ionicons name="camera-outline" size={52} color="#F97316" />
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
          <ActivityIndicator size="large" color="#F97316" style={{ marginBottom: 16 }} />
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
            <Ionicons name="camera-reverse-outline" size={18} color="#120D07" />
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
    <View style={{ flex: 1, backgroundColor: DARK.bg }}>
      {/* Thumbnail strip */}
      <View style={styles.thumbnailStrip}>
        <Image source={{ uri }} style={styles.thumbnail} resizeMode="cover" />
        <View style={styles.thumbnailOverlay}>
          <Ionicons name="checkmark-circle" size={20} color="#F97316" />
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
                      <Ionicons name="checkmark-circle" size={14} color="#F97316" style={{ marginLeft: 4 }} />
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
                    <Ionicons name="star" size={9} color="#F97316" style={{ marginRight: 3 }} />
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
            <Ionicons name="cart-outline" size={18} color={isValid ? '#120D07' : '#6B7280'} />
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
  const { theme } = useThemeStore();
  const C = getTheme(theme === 'dark');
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
      <SafeAreaView style={{ flex: 1, backgroundColor: DARK.bg }}>
        <View style={[styles.confirmTopBar, { borderBottomColor: DARK.border, backgroundColor: DARK.bg }]}>
          <TouchableOpacity onPress={reset} style={styles.iconBtn}>
            <Ionicons name="close" size={22} color={DARK.text} />
          </TouchableOpacity>
          <Text style={[styles.confirmTopTitle, { color: DARK.text }]}>Confirm & Add</Text>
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
            ? <ActivityIndicator color="#F97316" />
            : <View style={styles.shutterInner} />}
        </TouchableOpacity>

        <View style={styles.sideBtn} />
      </View>

      {Platform.OS === 'android' && <View style={{ height: 16 }} />}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const DARK = {
  bg: '#120D07', surface: '#1C1208', surfaceAlt: '#261A0A',
  border: '#332010', borderLight: '#3D2A14',
  accent: '#F97316', accentDim: '#F9731620',
  text: '#F9FAFB', textSub: '#9CA3AF', textMuted: '#4B5563',
  warning: '#F59E0B',
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: DARK.bg },
  centerContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },

  permIconWrap: { width: 96, height: 96, borderRadius: 28, backgroundColor: DARK.accentDim, borderWidth: 1, borderColor: DARK.accent + '40', alignItems: 'center', justifyContent: 'center', marginBottom: 24 },
  permTitle: { fontSize: 22, fontWeight: '800', color: DARK.text, marginBottom: 12, textAlign: 'center' },
  permSub: { fontSize: 14, color: DARK.textSub, textAlign: 'center', lineHeight: 22, marginBottom: 32 },

  primaryBtn: { backgroundColor: DARK.accent, borderRadius: 14, paddingVertical: 15, paddingHorizontal: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 10, width: '100%' },
  primaryBtnText: { fontSize: 15, fontWeight: '700', color: '#120D07' },
  ghostBtn: { padding: 12 },
  ghostBtnText: { fontSize: 14, color: DARK.textMuted },

  cameraContainer: { flex: 1, backgroundColor: '#000' },
  overlayTop: { position: 'absolute', top: 0, left: 0, right: 0, height: SCREEN_H * 0.22, backgroundColor: 'rgba(0,0,0,0.55)' },
  overlayBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, height: SCREEN_H * 0.28, backgroundColor: 'rgba(0,0,0,0.55)' },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  iconBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  topBarTitle: { fontSize: 15, fontWeight: '700', color: DARK.text, letterSpacing: 0.3 },
  flashBtn: { alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6, gap: 2 },
  flashLabel: { fontSize: 10, color: DARK.text, fontWeight: '600' },
  bottomBar: { position: 'absolute', bottom: 36, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 48 },
  sideBtn: { width: 52, alignItems: 'center', gap: 4 },
  sideBtnLabel: { fontSize: 11, color: DARK.text, fontWeight: '600' },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: DARK.text, alignItems: 'center', justifyContent: 'center' },
  shutterCapturing: { borderColor: DARK.accent },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: DARK.text },

  processingContainer: { flex: 1, backgroundColor: '#000' },
  processingOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 32 },
  processingCard: { backgroundColor: DARK.surface, borderRadius: 20, padding: 32, alignItems: 'center', width: '100%', borderWidth: 1, borderColor: DARK.border },
  processingTitle: { fontSize: 18, fontWeight: '700', color: DARK.text, marginBottom: 6 },
  processingSub: { fontSize: 13, color: DARK.textSub, textAlign: 'center' },

  nopriceCard: { backgroundColor: DARK.surface, borderRadius: 20, padding: 28, alignItems: 'center', width: '100%', borderWidth: 1, borderColor: DARK.border },
  nopriceTitle: { fontSize: 18, fontWeight: '700', color: DARK.text, marginBottom: 8 },
  nopriceSub: { fontSize: 13, color: DARK.textSub, textAlign: 'center', lineHeight: 20, marginBottom: 20 },

  rawTextBox: { backgroundColor: DARK.surfaceAlt, borderRadius: 10, padding: 12, borderWidth: 1, borderColor: DARK.border, marginTop: 12, width: '100%' },
  rawTextLabel: { fontSize: 10, fontWeight: '700', color: DARK.textMuted, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 4 },
  rawTextContent: { fontSize: 12, color: DARK.textSub, lineHeight: 18 },

  confirmTopBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: DARK.border, backgroundColor: DARK.bg },
  confirmTopTitle: { fontSize: 15, fontWeight: '700', color: DARK.text },

  thumbnailStrip: { height: 120, marginHorizontal: 16, marginTop: 12, borderRadius: 14, overflow: 'hidden' },
  thumbnail: { width: '100%', height: '100%' },
  thumbnailOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 12, paddingVertical: 8 },
  thumbnailLabel: { fontSize: 12, fontWeight: '600', color: DARK.text },

  confirmContent: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40 },

  sectionLabel: { fontSize: 11, fontWeight: '700', color: DARK.textSub, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },

  priceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  priceChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: DARK.surface, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: DARK.border },
  priceChipActive: { backgroundColor: DARK.accentDim, borderColor: DARK.accent },
  priceChipText: { fontSize: 15, fontWeight: '700', color: DARK.textSub },
  priceChipTextActive: { color: DARK.accent },

  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: DARK.border },
  dividerText: { fontSize: 11, color: DARK.textMuted },

  noPriceHint: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F59E0B11', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: '#F59E0B33', marginBottom: 12 },
  noPriceHintText: { fontSize: 12, color: DARK.warning, flex: 1 },

  manualPriceRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: DARK.surfaceAlt, borderRadius: 12, borderWidth: 1, borderColor: DARK.borderLight, paddingLeft: 14 },
  manualPriceRowActive: { borderColor: DARK.accent },
  pesoPrefix: { fontSize: 18, fontWeight: '700', color: DARK.accent, marginRight: 6 },
  manualPriceInput: { flex: 1, fontSize: 18, fontWeight: '600', color: DARK.text, paddingVertical: 14, paddingRight: 14 },

  // ── Product name section ──
  nameSectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20, marginBottom: 10 },
  sectionHint: { fontSize: 11, color: DARK.textMuted, fontStyle: 'italic' },

  nameChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 10 },
  nameChip: { flexDirection: 'row', alignItems: 'center', backgroundColor: DARK.surface, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: DARK.border, maxWidth: '100%' },
  nameChipHigh: { borderColor: DARK.accent + '55' },
  nameChipActive: { backgroundColor: DARK.accentDim, borderColor: DARK.accent },
  nameChipText: { fontSize: 12, fontWeight: '600', color: DARK.textSub },
  nameChipTextActive: { color: DARK.accent },

  nameInput: { backgroundColor: DARK.surfaceAlt, borderRadius: 12, borderWidth: 1, borderColor: DARK.borderLight, paddingHorizontal: 14, paddingVertical: 14, fontSize: 15, color: DARK.text },
  nameInputFilled: { borderColor: DARK.accent + '55' },

  noNameHint: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  noNameHintText: { fontSize: 11, color: DARK.textMuted },

  confirmActions: { flexDirection: 'row', gap: 10, marginTop: 28 },
  retakeBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: DARK.surface, borderRadius: 14, paddingVertical: 15, borderWidth: 1, borderColor: DARK.border },
  retakeBtnText: { fontSize: 14, fontWeight: '700', color: DARK.text },
  addToCartBtn: { flex: 1.5, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: DARK.accent, borderRadius: 14, paddingVertical: 15 },
  addToCartBtnDisabled: { backgroundColor: DARK.surface, borderWidth: 1, borderColor: DARK.border },
  addToCartBtnText: { fontSize: 14, fontWeight: '700', color: '#120D07' },

  confirmNote: { fontSize: 11, color: DARK.textMuted, textAlign: 'center', marginTop: 16, lineHeight: 16 },
});