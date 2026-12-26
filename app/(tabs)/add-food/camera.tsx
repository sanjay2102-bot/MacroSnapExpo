import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Dimensions,
  Linking,
  Image,
  ScrollView,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  AppState,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView as Camera, useCameraPermissions } from 'expo-camera';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAppContext, foodAnalysisService } from '@/context/AppContext';
import { useThemedStyles, useThemeTokens as useTheme } from '@/theme';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Divider } from '@/components/ui/Divider';
import { SegmentedControl } from '@/components/ui/Primitives';
import { Input } from '@/components/ui/Input';
import { CorrectionModal } from '@/components/CorrectionModal';
import { confirmAction } from '@/utils/confirm';
import {
  recalculateForGrams,
  searchFoods,
  type EditableFoodItem,
  type NutritionSource,
} from '@/utils/foodAnalysis';
import { getTodayISO } from '@/utils/nutrition';
import {
  MealEntry,
  FoodAnalysisResult,
  MealType,
  ScanMode,
} from '@/models';

type CameraFacing = 'front' | 'back';
type FlashMode = 'off' | 'on' | 'auto';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Upload size limits. The vision model consumes at most 1024 px tiles, so
// sending a full 12 MP photo only wastes upload time and memory.
const MAX_UPLOAD_SIDE = 1024;
const UPLOAD_JPEG_QUALITY = 0.78;

const ANALYSIS_STAGE_LABELS = ['Processing image…', 'Identifying food…', 'Calculating nutrition…'];

/**
 * Resizes a photo so its longest side is at most 1024 px and encodes it as a
 * compressed JPEG base64 string. A multi-megabyte phone photo becomes ~120 KB.
 */
async function prepareImageForUpload(
  uri: string
): Promise<{ uri: string; base64: string; width: number; height: number }> {
  const context = ImageManipulator.ImageManipulator.manipulate(uri, {
    maxWidth: MAX_UPLOAD_SIDE,
    maxHeight: MAX_UPLOAD_SIDE,
  });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({
    base64: true,
    compress: UPLOAD_JPEG_QUALITY,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  if (!saved?.base64) throw new Error('Image encoding returned no data.');
  return { uri: saved.uri, base64: saved.base64, width: saved.width, height: saved.height };
}

// Meal-type selection options for the analysis result screen.
const MEAL_TYPE_OPTIONS: { label: string; value: MealType }[] = [
  { label: 'Breakfast', value: MealType.BREAKFAST },
  { label: 'Lunch', value: MealType.LUNCH },
  { label: 'Dinner', value: MealType.DINNER },
  { label: 'Snack', value: MealType.SNACK },
];

// Portion editor: quick gram presets shown as chips.
const PORTION_PRESETS = [50, 100, 150, 200, 250, 300];

// Scanning modes. Quick is the default.
const SCAN_MODE_OPTIONS: { label: string; value: ScanMode }[] = [
  { label: 'Quick', value: 'quick' },
  { label: 'Precision', value: 'precision' },
  { label: 'Exact', value: 'exact' },
];

const SCAN_MODE_HELP: Record<ScanMode, string> = {
  quick: 'One photo. Fast automatic estimate with a realistic weight range.',
  precision: 'Add up to 3 angles (top, 45°, side). Better weight estimate. AR measuring needs a development build, so this version uses multi-angle photos.',
  exact: 'Enter the weight from a kitchen scale. Nutrition is calculated from that exact weight.',
};

const ANGLE_LABELS = ['Top view', '45° angle', 'Side view'];
const COOKING_METHODS = ['raw', 'boiled', 'steamed', 'grilled', 'roasted', 'fried', 'curry', 'baked', 'other'];

interface ExtraPhoto {
  uri: string;
  base64: string;
}

interface CorrectionFeedback {
  original: EditableFoodItem;
  corrected: EditableFoodItem;
  weightSource: 'scale' | 'reference' | 'guess';
  consent: boolean;
}

// Nutrition source display helpers
function getNutritionSourceIcon(source: NutritionSource): string {
  switch (source) {
    case 'verified':
      return 'database-check-outline';
    case 'ingredient-based':
      return 'flask-outline';
    case 'estimated':
      return 'calculator-variant-outline';
    case 'unavailable':
      return 'database-alert-outline';
    default:
      return 'help-circle-outline';
  }
}

function getNutritionSourceColor(source: NutritionSource, theme: any): string {
  switch (source) {
    case 'verified':
      return theme.colors.success;
    case 'ingredient-based':
      return theme.colors.lunch;
    case 'estimated':
      return theme.colors.warning;
    case 'unavailable':
      return theme.colors.error;
    default:
      return theme.colors.textTertiary;
  }
}

function getNutritionSourceLabel(source: NutritionSource): string {
  switch (source) {
    case 'verified':
      return 'Verified database';
    case 'ingredient-based':
      return 'Ingredient-based calculation';
    case 'estimated':
      return 'Estimated nutrition';
    case 'unavailable':
      return 'Nutrition unavailable';
    default:
      return 'Unknown source';
  }
}

export default function CameraFlowScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mealType?: string; pick?: string }>();
  const { addMeal } = useAppContext();
  const insets = useSafeAreaInsets();

  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const cameraRef = useRef<Camera | null>(null);
  const autoRequestedRef = useRef(false);
  const capturingRef = useRef(false);
  const pickingRef = useRef(false);
  const [facing, setFacing] = useState<CameraFacing>('back');
  const [flashMode, setFlashMode] = useState<FlashMode>('off');
  const [cameraReady, setCameraReady] = useState(false);
  const [hasPicture, setHasPicture] = useState(false);
  const [pictureUri, setPictureUri] = useState<string | null>(null);
  const [pictureBase64, setPictureBase64] = useState<string | null>(null);

  // Scan mode (Quick is the default). Precision adds up to 2 extra angles.
  const [scanMode, setScanMode] = useState<ScanMode>('quick');
  const [extraPhotos, setExtraPhotos] = useState<ExtraPhoto[]>([]);
  const [addingAngle, setAddingAngle] = useState(false);
  const [measuredInput, setMeasuredInput] = useState('');
  // Low-confidence results need an explicit user confirmation before saving.
  const [confirmedLow, setConfirmedLow] = useState(false);
  // Corrections sent to the feedback store after the meal is saved.
  const [corrections, setCorrections] = useState<CorrectionFeedback[]>([]);
  const [portionConsent, setPortionConsent] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const analyzingRef = useRef(false);
  // Incremented to cancel or invalidate an in-flight analysis so a stale
  // result can never appear on a new photo or after the user cancels.
  const analysisRunRef = useRef(0);
  const analysisAbortRef = useRef<AbortController | null>(null);
  const [analysisStage, setAnalysisStage] = useState(0);
  const [mealNote, setMealNote] = useState('');
  const [analysisResult, setAnalysisResult] = useState<FoodAnalysisResult | null>(null);
  const [editableFoods, setEditableFoods] = useState<EditableFoodItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [mealType, setMealType] = useState<MealType>(
    (Object.values(MealType) as string[]).includes(params.mealType || '') ? (params.mealType as MealType) : MealType.LUNCH
  );
  const [portionModalIndex, setPortionModalIndex] = useState<number | null>(null);
  const [portionInput, setPortionInput] = useState('');
  const [showCorrectionModal, setShowCorrectionModal] = useState<{ index: number; food: EditableFoodItem } | null>(null);
  const [sliderWidth, setSliderWidth] = useState(0);

  // Refs let callbacks read the latest values without re-creating closures.
  const correctionsRef = useRef<CorrectionFeedback[]>([]);
  const scanModeRef = useRef<ScanMode>('quick');
  const portionConsentRef = useRef(false);
  scanModeRef.current = scanMode;
  portionConsentRef.current = portionConsent;
  correctionsRef.current = corrections;

  const theme = useTheme();

  const takePicture = async () => {
    if (!cameraRef.current || capturingRef.current || !cameraReady) {
      if (!cameraReady) setError('Camera is still starting. Please wait a moment.');
      return;
    }
    capturingRef.current = true;
    try {
      // Capture without base64 first (faster on device), then resize and
      // compress to a small JPEG data URL for upload.
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      const uri = photo?.uri ?? null;
      if (!uri) {
        setError("Couldn't capture the photo properly. Please try again.");
        return;
      }
      const prepared = await prepareImageForUpload(uri);
      if (addingAngle) {
        // Precision scan: append another view of the same meal.
        setExtraPhotos((prev) => (prev.length >= 2 ? prev : [...prev, { uri: prepared.uri, base64: prepared.base64 }]));
        setAddingAngle(false);
        setError(null);
        return;
      }
      setPictureUri(prepared.uri);
      setPictureBase64(prepared.base64);
      setHasPicture(true);
      // Clear every trace of a previous analysis so stale results can't leak
      // into a new photo's result.
      setMeasuredInput('');
      setPortionConsent(false);
      setAnalysisResult(null);
      setEditableFoods([]);
      setExtraPhotos([]);
      setCorrections([]);
      setConfirmedLow(false);
      setError(null);
    } catch (err) {
      console.error('Take picture failed', err);
      setError('Failed to capture photo. Please try again.');
    } finally {
      capturingRef.current = false;
    }
  };

  const pickFromLibrary = async () => {
    if (pickingRef.current) return;
    pickingRef.current = true;
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
      });
      if (res.canceled || !res.assets?.length) {
        if (params.pick === 'gallery') router.back();
        return;
      }
      const asset = res.assets[0];
      const prepared = await prepareImageForUpload(asset.uri);
      if (addingAngle) {
        setExtraPhotos((prev) => (prev.length >= 2 ? prev : [...prev, { uri: prepared.uri, base64: prepared.base64 }]));
        setAddingAngle(false);
        setError(null);
        return;
      }
      setPictureUri(prepared.uri);
      setPictureBase64(prepared.base64);
      setHasPicture(true);
      setMeasuredInput('');
      setPortionConsent(false);
      setAnalysisResult(null);
      setEditableFoods([]);
      setExtraPhotos([]);
      setCorrections([]);
      setConfirmedLow(false);
      setError(null);
    } catch (err) {
      console.error('Image picker failed', err);
      setError('Could not open photo library.');
    } finally {
      pickingRef.current = false;
    }
  };

  // Auto-open the photo library when navigated via "Choose from Gallery".
  const autoPickedRef = useRef(false);
  useEffect(() => {
    if (params.pick === 'gallery' && !autoPickedRef.current) {
      autoPickedRef.current = true;
      void pickFromLibrary();
    }
    return () => {
      // Reset so the auto-open works again on a future visit.
      autoPickedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.pick]);

  const retakePicture = () => {
    analysisRunRef.current += 1;
    analysisAbortRef.current?.abort();
    analysisAbortRef.current = null;
    setCameraReady(false);
    analyzingRef.current = false;
    setIsAnalyzing(false);
    setPictureUri(null);
    setPictureBase64(null);
    setHasPicture(false);
    setExtraPhotos([]);
    setAddingAngle(false);
    setMeasuredInput('');
    setPortionConsent(false);
    setAnalysisResult(null);
    setEditableFoods([]);
    setPortionModalIndex(null);
    setShowCorrectionModal(null);
    setCorrections([]);
    setConfirmedLow(false);
    setMealNote('');
    setError(null);
  };

  const cancelAnalysis = () => {
    analysisRunRef.current += 1;
    analysisAbortRef.current?.abort();
    analysisAbortRef.current = null;
    analyzingRef.current = false;
    setIsAnalyzing(false);
    setError('Analysis canceled. Try again, or use Manual Entry.');
  };

  // Ignore any analysis result that finishes after leaving the screen.
  useEffect(
    () => () => {
      analysisRunRef.current += 1;
      analysisAbortRef.current?.abort();
    },
    []
  );

  // Progressive status while analysis is in flight.
  useEffect(() => {
    if (!isAnalyzing) {
      setAnalysisStage(0);
      return;
    }
    setAnalysisStage(0);
    const t1 = setTimeout(() => setAnalysisStage(1), 1200);
    const t2 = setTimeout(() => setAnalysisStage(2), 7000);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isAnalyzing]);

  const analyzeFood = async () => {
    if (analyzingRef.current) return;
    if (!pictureBase64) {
      setError("Could not read the captured photo's data. Please retake the photo.");
      return;
    }
    if (scanMode === 'exact') {
      const grams = parseInt(measuredInput, 10);
      if (!Number.isFinite(grams) || grams < 1 || grams > 5000) {
        setError('Enter the measured weight in grams (1–5000) for Exact mode.');
        return;
      }
    }
    analysisAbortRef.current?.abort();
    const controller = new AbortController();
    analysisAbortRef.current = controller;
    const runId = ++analysisRunRef.current;
    analyzingRef.current = true;
    setIsAnalyzing(true);
    setError(null);
    try {
      const measured = scanMode === 'exact' ? parseInt(measuredInput, 10) : undefined;
      const result = await foodAnalysisService.analyzeFood(pictureBase64, {
        scanMode,
        extraImages: scanMode === 'precision' ? extraPhotos.map((p) => p.base64) : undefined,
        measuredGrams: measured,
        signal: controller.signal,
      });
      if (runId !== analysisRunRef.current) return; // canceled or replaced
      setAnalysisResult(result);
      setConfirmedLow(false);
      setCorrections([]);
      if (result.foods.length > 0) {
        setEditableFoods(result.foods as EditableFoodItem[]);
      }
    } catch (err) {
      if (runId !== analysisRunRef.current) return;
      console.error('Analysis failed', err);
      setError(err instanceof Error ? err.message : "Couldn't analyze this image. Please try again.");
    } finally {
      if (analysisAbortRef.current === controller) analysisAbortRef.current = null;
      if (runId === analysisRunRef.current) {
        analyzingRef.current = false;
        setIsAnalyzing(false);
      }
    }
  };

  // Portion editing -----------------------------------------------------------
  const openPortionEditor = (index: number) => {
    setPortionInput(String(editableFoods[index]?.estimatedGrams ?? 100));
    setPortionModalIndex(index);
  };

  const applyPortion = useCallback(
      (grams: number) => {
        setPortionModalIndex(null);
        setPortionInput('');
        const idx = portionModalIndex;
        if (idx === null) return;
        setEditableFoods((prev) =>
          prev.map((item, i) => {
            if (i !== idx) return item;
            if (item.nutritionSource === 'unavailable') return item;
            const safeGrams = Math.max(1, Math.min(5000, Math.round(grams)));
            const macros = recalculateForGrams(item, safeGrams);
            const changed = safeGrams !== item.estimatedGrams;
            const updated: EditableFoodItem = {
              ...item,
              estimatedGrams: safeGrams,
              estimatedServing: `${safeGrams}g`,
              ...macros,
              ...(changed
                ? {
                    scaleSource: 'manual',
                    scaleBasis: 'Portion adjusted by the user.',
                    portionConfidenceLabel: 'high' as const,
                    weightRange: { lowG: safeGrams, highG: safeGrams },
                  }
                : {}),
            };
            if (changed) {
              const exists = correctionsRef.current.some((c) => c.original.id === item.id);
              if (!exists) {
                correctionsRef.current = [
                  ...correctionsRef.current,
                  {
                    original: item,
                    corrected: updated,
                    weightSource: scanModeRef.current === 'exact' ? 'scale' : 'guess',
                    consent: portionConsentRef.current,
                  },
                ];
                setCorrections(correctionsRef.current);
              }
            }
            return updated;
          })
      );
    },
    [portionModalIndex]
  );

  const editableTotals = useMemo(() => {
      return editableFoods.reduce(
        (acc, f) => ({
          calories: acc.calories + f.calories,
          protein: Math.round((acc.protein + f.protein) * 10) / 10,
          carbs: Math.round((acc.carbs + f.carbs) * 10) / 10,
          fat: Math.round((acc.fat + f.fat) * 10) / 10,
          fibre: Math.round((acc.fibre + (f.fibre ?? 0)) * 10) / 10,
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 }
      );
    }, [editableFoods]);

    // Correction modal ------------------------------------------------------------
    const openCorrectionModal = (index: number) => {
      const food = editableFoods[index];
      if (food) {
        setShowCorrectionModal({ index, food });
      }
    };

    const closeCorrectionModal = () => {
      setShowCorrectionModal(null);
    };

    const applyCorrection = (
      updatedFood: EditableFoodItem,
      meta?: { weightSource: 'scale' | 'reference' | 'guess'; consent: boolean }
    ) => {
      if (!showCorrectionModal) return;
      const original = showCorrectionModal.food;
      setEditableFoods((prev) =>
        prev.map((item, idx) => (idx === showCorrectionModal.index ? updatedFood : item))
      );
      const entry: CorrectionFeedback = {
        original,
        corrected: updatedFood,
        weightSource: meta?.weightSource ?? 'guess',
        consent: meta?.consent ?? false,
      };
      const next = [...correctionsRef.current.filter((c) => c.original.id !== original.id), entry];
      correctionsRef.current = next;
      setCorrections(next);
      // A correction means the user reviewed this item; allow saving.
      setConfirmedLow(true);
      closeCorrectionModal();
    };

    // Search helper for correction modal
    const searchFood = (query: string) => {
      const term = query.toLowerCase().trim();
      if (!term) return [];
      return searchFoods(term);
    };

    const confirmRemoveFood = (index: number) => {
      const food = editableFoods[index];
      if (!food) return;
      confirmAction({
        title: 'Remove item?',
        message: `Remove "${food.name}" from this meal?`,
        confirmText: 'Remove',
        destructive: true,
        onConfirm: () => {
          setEditableFoods((prev) => prev.filter((_, i) => i !== index));
          setPortionModalIndex(null);
        },
      });
    };

    // Add a missing food (for example cooking oil or a sauce). Stored as a
    // custom item and immediately opened in the correction sheet.
    const addMissingFood = () => {
      const blank: EditableFoodItem = {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: 'Custom item',
        foodName: 'Custom item',
        servingSize: '100g',
        estimatedServing: '100g',
        estimatedGrams: 100,
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        per100g: { calories: 0, protein: 0, carbs: 0, fat: 0 },
        dbMatch: false,
        confidence: 0.3,
        nutritionSource: 'estimated',
        nutritionConfidence: 0.3,
        nutritionDetails: 'Custom entry',
      };
      const index = editableFoods.length;
      setEditableFoods((prev) => [...prev, blank]);
      setShowCorrectionModal({ index, food: blank });
    };

    const lowConfidence = useMemo(() => {
      if (editableFoods.length === 0) return false;
      if (analysisResult?.needsConfirmation) return true;
      const itemLow = editableFoods.some(
        (f) =>
          (typeof f.confidence === 'number' && f.confidence < 0.6) ||
          (f.portionConfidenceLabel === 'low' && f.scaleSource !== 'manual' && f.scaleSource !== 'measured') ||
          (typeof f.nutritionConfidence === 'number' && f.nutritionConfidence < 0.6 && f.nutritionSource !== 'verified')
      );
      const overall = analysisResult?.recognitionResult?.confidence;
      return itemLow || (typeof overall === 'number' && overall < 0.6);
    }, [editableFoods, analysisResult]);

    const nutritionLookupError = useMemo(() => {
      const failed = editableFoods.filter((food) => food.nutritionSource === 'unavailable');
      if (failed.length === 0) return null;

      const names = failed.map((food) => food.name).join(', ');
      return `Nutrition unavailable for ${names}. Please review ingredients or enter manually.`;
    }, [editableFoods]);

  const addToDiary = async () => {
      if (!analysisResult || editableFoods.length === 0 || isSaving) return;
      const foods = editableFoods;
      // Allow adding foods with verified, ingredient-based, or estimated nutrition
      // Only block if nutrition is truly unavailable
      if (foods.some((food) => food.nutritionSource === 'unavailable')) {
        setError('Some items have unavailable nutrition. Tap "This is wrong" to fix them first.');
        return;
      }
      setIsSaving(true);
      setError(null);
      const date = getTodayISO();
      const note = mealNote.trim().slice(0, 300);
      try {
        // Save one item at a time so each write reads the latest list, and
        // wait for real persistence before leaving the screen.
        for (let i = 0; i < foods.length; i++) {
          const food = foods[i];
          const meal: MealEntry = {
            // Stable id per analyzed item, so retrying after a partial save
            // skips items that were already written instead of duplicating them.
            id: `scan-${food.id}-${i}`,
            foodName: food.foodName || food.name,
            serving: `${food.estimatedGrams}g`,
            calories: food.calories,
            protein: food.protein,
            carbs: food.carbs,
            fat: food.fat,
            mealType,
            date,
            source: 'analysis',
            ...(i === 0 && note ? { notes: note } : {}),
          };
          await addMeal(meal);
        }
        // Send corrections to the feedback store. Images are included only
        // when the user explicitly opted in. Failures are silent.
        for (const c of correctionsRef.current) {
          if (!foods.some((f) => f.id === c.corrected.id)) continue;
          void foodAnalysisService.submitFeedback({
            analysisId: analysisResult.analysisId,
            original: {
              name: c.original.foodName || c.original.name,
              grams: c.original.estimatedGrams,
              ingredients: c.original.ingredients,
              cookingMethod: c.original.cookingMethod,
            },
            corrected: {
              name: c.corrected.foodName || c.corrected.name,
              grams: c.corrected.estimatedGrams,
              ingredients: c.corrected.ingredients?.map((i) => ({ name: i.name, grams: i.grams })),
              cookingMethod: c.corrected.cookingMethod,
              calories: c.corrected.calories,
              protein: c.corrected.protein,
              carbs: c.corrected.carbs,
              fat: c.corrected.fat,
            },
            weightSource: c.weightSource,
            consent: c.consent,
            image: c.consent ? pictureBase64 ?? undefined : undefined,
          });
        }
        setPictureUri(null);
        setPictureBase64(null);
        setHasPicture(false);
        setExtraPhotos([]);
        setAnalysisResult(null);
        setEditableFoods([]);
        setPortionModalIndex(null);
        setCorrections([]);
        setMealNote('');
        router.back();
      } catch (e: any) {
        // Keep the photo, edits and note so the user can retry.
        setError(e?.message || 'Could not save to your diary. Please try again.');
      } finally {
        setIsSaving(false);
      }
    };

  // Ask once when the screen opens. If the user denies, do not ask again in a
  // loop; the permission screen offers explicit buttons instead.
  useEffect(() => {
    // Gallery flow never shows the camera; do not ask for camera access.
    if (params.pick === 'gallery') return;
    if (!permission || autoRequestedRef.current) return;
    autoRequestedRef.current = true;
    if (!permission.granted && permission.canAskAgain) {
      void requestPermission();
    }
  }, [permission, requestPermission, params.pick]);

  // Refresh permission when the user comes back from the system Settings app.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission();
    });
    return () => sub.remove();
  }, [getPermission]);

  // ---------------------------------------------------------------------------
  // Permission states
  // ---------------------------------------------------------------------------
  if (permission === null && !hasPicture) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={[styles.helpText, { color: theme.colors.textSecondary }]}>Requesting camera permission</Text>
      </View>
    );
  }

  if (!permission?.granted && !hasPicture) {
    return (
      <SafeAreaView style={[styles.centered, { backgroundColor: theme.colors.background }]}>
        <MaterialCommunityIcons name="camera-off" size={48} color={theme.colors.textTertiary} style={{ marginBottom: 12 }} />
        <Text style={[styles.helpText, { color: theme.colors.textSecondary, textAlign: 'center', marginHorizontal: 24 }]}>
          Camera permission is required to scan food. You can also pick a photo from your library.
        </Text>
        <View style={{ marginTop: 20, gap: 12, width: 240 }}>
          <Button variant="outline" onPress={pickFromLibrary}>Choose from Library</Button>
          <Button variant="ghost" onPress={() => Linking.openSettings()}>Open Settings</Button>
          <Button variant="ghost" onPress={() => router.back()}>Back</Button>
        </View>
      </SafeAreaView>
    );
  }

  // ---------------------------------------------------------------------------
  // Camera preview (analysis loading state overlays this view so the user
  // can see exactly which photo is being analyzed)
  // ---------------------------------------------------------------------------
  const showLoadingOverlay = isAnalyzing;

  if ((!hasPicture || addingAngle) && !showLoadingOverlay) {
    return (
      <View style={styles.container}>
        <Camera
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing={facing}
          flash={flashMode}
          onCameraReady={() => setCameraReady(true)}
        />
        <View style={styles.overlay}>
          <TouchableOpacity
            style={[styles.closeButton, { top: insets.top + 12 }]}
            onPress={() => (addingAngle ? setAddingAngle(false) : router.back())}
            accessibilityLabel={addingAngle ? 'Cancel adding angle' : 'Close camera'}
          >
            <MaterialCommunityIcons name="close" size={26} color="#fff" />
          </TouchableOpacity>

          {addingAngle && (
            <View style={[styles.angleHint, { top: insets.top + 16 }]}>
              <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700', textAlign: 'center' }}>
                {ANGLE_LABELS[Math.min(extraPhotos.length + 1, ANGLE_LABELS.length - 1)]}
              </Text>
              <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, textAlign: 'center', marginTop: 2 }}>
                Hold the phone at a new angle over the same meal, then tap the button.
              </Text>
            </View>
          )}

          {error && (
            <View style={[styles.banner, { marginTop: insets.top + 64, backgroundColor: theme.colors.errorLight }]}>
              <Text style={{ color: theme.colors.error }}>{error}</Text>
            </View>
          )}

          <View style={[styles.controlBar, { bottom: insets.bottom + 24 }]}>
            {!cameraReady && (
              <View style={{ position: 'absolute', top: -36, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 }}>
                <Text style={{ color: '#fff', fontSize: 12 }}>Camera starting…</Text>
              </View>
            )}
            <TouchableOpacity onPress={pickFromLibrary} style={styles.sideButton} accessibilityLabel="Photo library">
              <MaterialCommunityIcons name="image" size={26} color="#fff" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={takePicture}
              style={styles.captureButton}
              accessibilityLabel={addingAngle ? 'Add angle' : 'Take photo'}
            >
              <View style={styles.captureInner} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => { setCameraReady(false); setFacing((f) => (f === 'back' ? 'front' : 'back')); }}
              style={styles.sideButton}
              accessibilityLabel="Flip camera"
            >
              <MaterialCommunityIcons name="camera-flip" size={26} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  // ---------------------------------------------------------------------------
  // Picture taken — analysis in progress
  // ---------------------------------------------------------------------------
  if (isAnalyzing) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        {pictureUri && (
          <Image source={{ uri: pictureUri }} style={styles.previewImage} resizeMode="contain" />
        )}
        <View style={[styles.analyzingOverlay, { backgroundColor: 'rgba(0,0,0,0.55)' }]}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={[styles.analyzingText, { color: '#fff' }]}>
            Analyzing your food…
          </Text>
          <View style={{ marginTop: 12, gap: 6 }}>
            {ANALYSIS_STAGE_LABELS.map((label, i) => (
              <Text
                key={label}
                style={{
                  color: i <= analysisStage ? '#fff' : 'rgba(255,255,255,0.5)',
                  fontSize: 14,
                  fontWeight: i === analysisStage ? '700' : '500',
                }}
              >
                {i < analysisStage ? '✓ ' : i === analysisStage ? '• ' : '○ '}{label}
              </Text>
            ))}
          </View>
          <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 10, textAlign: 'center', paddingHorizontal: 32 }}>
            Usually takes 5–12 seconds. You can cancel at any time.
          </Text>
        </View>
        <TouchableOpacity
          onPress={cancelAnalysis}
          style={[styles.cancelAnalysis, { bottom: 28 + insets.bottom }]}
          accessibilityRole="button"
          accessibilityLabel="Cancel analysis"
        >
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>Cancel</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ---------------------------------------------------------------------------
  // No food detected / analysis error — show the photo + message + retake
  // ---------------------------------------------------------------------------
  const noFoodDetected =
    !!analysisResult &&
    analysisResult.foods.length === 0 &&
    analysisResult.recognitionResult?.foodDetected === false;

  if (noFoodDetected) {
    const isUnclear = analysisResult?.recognitionResult?.message?.toLowerCase().includes('unclear') ?? false;
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        {pictureUri && (
          <Image source={{ uri: pictureUri }} style={styles.previewImage} resizeMode="contain" />
        )}
        <TouchableOpacity
          onPress={() => router.back()}
          style={[styles.previewCloseButton, { top: insets.top + 12 }]}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <MaterialCommunityIcons name="close" size={24} color="#fff" />
        </TouchableOpacity>
        <View style={[styles.captureButtons, { paddingBottom: 20 + insets.bottom }]}>
          <View style={[styles.banner, { backgroundColor: theme.colors.errorLight, marginBottom: 12 }]}>
            <View style={styles.bannerRow}>
              <MaterialCommunityIcons
                name={isUnclear ? 'blur' : 'food-off'}
                size={20}
                color={theme.colors.error}
                style={{ marginRight: 8 }}
              />
              <Text style={[styles.bannerText, { color: theme.colors.error, flex: 1 }]}>
                {analysisResult?.recognitionResult?.message ||
                  'No food detected. Please take a clear photo of your food.'}
              </Text>
            </View>
          </View>
          <Button variant="primary" onPress={retakePicture} style={{ width: '100%' }}>
            Retake Photo
          </Button>
          <Button
            variant="outline"
            onPress={() => router.replace(`/add-food/manual-entry?mealType=${mealType}` as any)}
            style={{ width: '100%', marginTop: 10 }}
          >
            Enter Manually Instead
          </Button>
        </View>
      </View>
    );
  }

  // ---------------------------------------------------------------------------
  // Picture taken — awaiting analysis (pre-analysis confirm screen)
  // ---------------------------------------------------------------------------
  if (hasPicture && !analysisResult) {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        {pictureUri && (
          <Image source={{ uri: pictureUri }} style={styles.previewImage} resizeMode="contain" />
        )}
        <TouchableOpacity
          onPress={() => router.back()}
          style={[styles.previewCloseButton, { top: insets.top + 12 }]}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <MaterialCommunityIcons name="close" size={24} color="#fff" />
        </TouchableOpacity>
        <View style={[styles.captureButtons, { paddingBottom: 20 + insets.bottom }]}>
          {error && (
            <View style={[styles.banner, { backgroundColor: theme.colors.errorLight, marginBottom: 12 }]}>
              <Text style={{ color: theme.colors.error }}>{error}</Text>
            </View>
          )}

          <View style={{ backgroundColor: theme.colors.surface, borderRadius: 12, padding: 12, marginBottom: 12 }}>
            <Text style={[styles.sectionLabel, { color: theme.colors.textSecondary, marginBottom: 8 }]}>
              Scan mode
            </Text>
            <SegmentedControl
              options={SCAN_MODE_OPTIONS.map((o) => ({ label: o.label, value: o.value }))}
              value={scanMode}
              onChange={(value) => setScanMode(value as ScanMode)}
            />
            <Text style={{ color: theme.colors.textTertiary, fontSize: 12, marginTop: 8 }}>
              {SCAN_MODE_HELP[scanMode]}
            </Text>

            {scanMode === 'precision' && (
              <View style={{ marginTop: 10 }}>
                <Text style={{ color: theme.colors.textSecondary, fontSize: 13 }}>
                  Views added: {extraPhotos.length + 1} of 3
                  {extraPhotos.length > 0
                    ? ` · ${extraPhotos.map((_, i) => ANGLE_LABELS[Math.min(i + 1, ANGLE_LABELS.length - 1)]).join(', ')}`
                    : ''}
                </Text>
                {extraPhotos.length < 2 ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => setAddingAngle(true)}
                    style={{ marginTop: 8, alignSelf: 'flex-start' }}
                  >
                    Add {ANGLE_LABELS[Math.min(extraPhotos.length + 1, ANGLE_LABELS.length - 1)]}
                  </Button>
                ) : (
                  <Text style={{ color: theme.colors.success, fontSize: 12, marginTop: 6 }}>
                    3 views ready. Tap Analyze Food.
                  </Text>
                )}
              </View>
            )}

            {scanMode === 'exact' && (
              <View style={{ marginTop: 10 }}>
                <Input
                  label="Measured weight (grams)"
                  placeholder="e.g., 240"
                  value={measuredInput}
                  onChangeText={(t) => setMeasuredInput(t.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  maxLength={4}
                  variant="outlined"
                />
                <Text style={{ color: theme.colors.textTertiary, fontSize: 12, marginTop: 4 }}>
                  Enter the weight from a kitchen scale. The first food item uses this weight; hidden oil and sauces still add uncertainty.
                </Text>
              </View>
            )}
          </View>
          <View style={styles.row}>
            <Button variant="outline" onPress={retakePicture} style={{ flex: 1 }}>
              Retake
            </Button>
            <Button variant="primary" onPress={analyzeFood} style={{ flex: 1 }}>
              {error ? 'Try Again' : 'Analyze Food'}
            </Button>
          </View>
          <Button
            variant="ghost"
            onPress={() => router.replace(`/add-food/manual-entry?mealType=${mealType}` as any)}
            style={{ marginTop: 8 }}
            fullWidth
          >
            Skip Analysis — Enter Manually
          </Button>
        </View>
      </View>
    );
  }

  // ---------------------------------------------------------------------------
  // Analysis result
  // ---------------------------------------------------------------------------
  const activePortionFood = portionModalIndex !== null ? editableFoods[portionModalIndex] : undefined;
  return (
     <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={-insets.bottom}>
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.colors.background }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.detailHeader}>
          <TouchableOpacity onPress={retakePicture} style={styles.headerIconButton} accessibilityRole="button" accessibilityLabel="Close and retake">
            <MaterialCommunityIcons name="close" size={24} color={theme.colors.textSecondary} />
          </TouchableOpacity>
          <Text style={[styles.detailTitle, { color: theme.colors.textPrimary }]}>Estimated Nutrition</Text>
          <View style={styles.headerIconButton} />
        </View>

        {pictureUri && (
          <Image source={{ uri: pictureUri }} style={styles.detailImage} resizeMode="contain" />
        )}

        <View style={{ padding: 16 }}>
          {nutritionLookupError && (
            <View style={[styles.banner, { backgroundColor: theme.colors.errorLight, marginTop: 0, marginBottom: 12 }]}>
              <View style={styles.bannerRow}>
                <MaterialCommunityIcons
                  name="database-alert"
                  size={20}
                  color={theme.colors.error}
                  style={{ marginRight: 8 }}
                />
                <Text style={[styles.bannerText, { color: theme.colors.error, flex: 1 }]}>
                  {nutritionLookupError}
                </Text>
              </View>
            </View>
          )}

          {error && (
            <View style={[styles.banner, { backgroundColor: theme.colors.errorLight, marginTop: 0, marginBottom: 12 }]}>
              <Text style={{ color: theme.colors.error }}>{error}</Text>
            </View>
          )}

          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            <View style={[styles.modePill, { backgroundColor: theme.colors.primaryLight }]}>
              <MaterialCommunityIcons name="camera-iris" size={14} color={theme.colors.primary} style={{ marginRight: 4 }} />
              <Text style={{ color: theme.colors.primary, fontSize: 12, fontWeight: '700' }}>
                {scanMode === 'quick' ? 'Quick Scan' : scanMode === 'precision' ? 'Precision Scan' : 'Exact Mode'}
              </Text>
            </View>
            {!!analysisResult?.pipelineMode && (
              <Text style={{ color: theme.colors.textTertiary, fontSize: 11 }}>
                {analysisResult.pipelineMode === 'ml-service' ? 'ML pipeline' : 'Built-in fallback'}
              </Text>
            )}
          </View>

          {!!analysisResult?.warnings?.length && (
            <View style={[styles.banner, { backgroundColor: theme.colors.surfaceHover, marginTop: 0, marginBottom: 12 }]}>
              {analysisResult.warnings.slice(0, 2).map((w, i) => (
                <Text key={i} style={{ color: theme.colors.textSecondary, fontSize: 12, marginVertical: 2 }}>
                  • {w}
                </Text>
              ))}
            </View>
          )}

          {lowConfidence && (
            <View style={[styles.banner, { backgroundColor: theme.colors.warningLight, marginTop: 0, marginBottom: 12 }]}>
              <View style={styles.bannerRow}>
                <MaterialCommunityIcons name="help-circle-outline" size={20} color={theme.colors.warning} style={{ marginRight: 8 }} />
                <Text style={[styles.bannerText, { color: theme.colors.textPrimary, flex: 1 }]}>
                  Low confidence: check the food names and weights before saving. A photo cannot show exact weight, cooking oil, or hidden ingredients.
                </Text>
              </View>
              {!confirmedLow ? (
                <Button
                  variant="outline"
                  size="sm"
                  onPress={() => setConfirmedLow(true)}
                  style={{ alignSelf: 'flex-start', marginTop: 8 }}
                >
                  I checked — these look right
                </Button>
              ) : (
                <Text style={{ color: theme.colors.success, fontSize: 12, fontWeight: '700', marginTop: 8 }}>
                  Confirmed by you. You can add this meal to your diary.
                </Text>
              )}
            </View>
          )}

          {editableFoods.length === 0 && (
            <Text style={[styles.confidenceText, { color: theme.colors.textSecondary, fontSize: 14, marginBottom: 12 }]}>
              No foods left in this meal. Add a missing food below, or cancel and retake the photo.
            </Text>
          )}

          {editableFoods.map((food, idx) => (
                      <Card key={food.id} variant="outlined" padding="md" style={{ marginBottom: 12 }}>
                        <View style={styles.foodRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.foodName, { color: theme.colors.textPrimary }]}>{food.name}</Text>
                            <TouchableOpacity
                              onPress={() => openPortionEditor(idx)}
                              disabled={food.nutritionSource === 'unavailable'}
                              accessibilityLabel={`Edit portion for ${food.name}`}
                            >
                              <Text
                                style={[
                                  styles.servingInfo,
                                  { color: food.nutritionSource === 'unavailable' ? theme.colors.textTertiary : theme.colors.primary },
                                ]}
                              >
                                {food.nutritionSource === 'unavailable'
                                  ? food.estimatedServing
                                  : food.scaleSource === 'measured'
                                    ? `~${food.estimatedGrams}g · weighed (Exact) · tap to edit`
                                    : food.weightRange && food.weightRange.lowG !== food.weightRange.highG
                                      ? `~${food.estimatedGrams}g · range ${food.weightRange.lowG}–${food.weightRange.highG}g · tap to edit`
                                      : `${food.estimatedGrams}g · tap to edit`}
                              </Text>
                            </TouchableOpacity>

                            {(food.portionConfidenceLabel || food.scaleBasis) && (
                              <Text style={{ color: theme.colors.textTertiary, fontSize: 11, marginTop: 2 }}>
                                {food.portionConfidenceLabel ? `Portion confidence: ${food.portionConfidenceLabel}` : ''}
                                {food.portionConfidenceLabel && food.scaleBasis ? ' · ' : ''}
                                {food.scaleBasis || ''}
                              </Text>
                            )}
                  
                            {/* Nutrition source indicator */}
                                                        {food.nutritionSource && food.nutritionSource !== 'verified' && (
                                                          <View style={styles.nutritionSourceRow}>
                                                            <MaterialCommunityIcons
                                                              name={getNutritionSourceIcon(food.nutritionSource) as any}
                                                              size={14}
                                                              color={getNutritionSourceColor(food.nutritionSource, theme)}
                                                              style={{ marginRight: 4 }}
                                                            />
                                <Text
                                  style={[
                                    styles.nutritionSourceText,
                                    { color: getNutritionSourceColor(food.nutritionSource, theme) },
                                  ]}
                                >
                                  {getNutritionSourceLabel(food.nutritionSource)}
                                  {food.nutritionConfidence !== undefined && food.nutritionConfidence < 1 && (
                                    <> · {Math.round(food.nutritionConfidence * 100)}% confidence</>
                                  )}
                                </Text>
                              </View>
                            )}
                  
                            {food.nutritionSource === 'unavailable' && (
                              <Text style={[styles.confidenceText, { color: theme.colors.error }]}>
                                Nutrition unavailable — review ingredients or enter manually
                              </Text>
                            )}
                  
                            {food.ingredients && food.ingredients.length > 0 && (
                              <View style={styles.ingredientsPreview}>
                                <Text style={[styles.confidenceText, { color: theme.colors.textSecondary }]}>
                                  Ingredients: {food.ingredients
                                    .map(i => `${i.name}${i.grams > 0 ? ` (${i.grams}g)` : ''}${i.dbMatch ? '' : '*'}`)
                                    .join(', ')}
                                </Text>
                              </View>
                            )}
                  
                            {typeof food.confidence === 'number' && (
                              <Text style={[styles.confidenceText, { color: theme.colors.textTertiary }]}>
                                estimate · {Math.round(food.confidence * 100)}% match
                              </Text>
                            )}
                          </View>
                          <View style={{ alignItems: 'flex-end', gap: 4 }}>
                            <Text style={[styles.foodCals, { color: theme.colors.primary }]}>{food.calories} kcal</Text>
                            <TouchableOpacity
                              onPress={() => confirmRemoveFood(idx)}
                              style={styles.removeBtn}
                              accessibilityRole="button"
                              accessibilityLabel={`Remove ${food.name} from this meal`}
                            >
                              <MaterialCommunityIcons name="trash-can-outline" size={20} color={theme.colors.error} />
                            </TouchableOpacity>
                          </View>
                        </View>
                        <View style={styles.macroGrid}>
                          <Macro label="Protein" value={`${food.protein}g`} />
                          <Macro label="Carbs" value={`${food.carbs}g`} />
                          <Macro label="Fat" value={`${food.fat}g`} />
                          <Macro label="Fibre" value={`${food.fibre ?? 0}g`} />
                        </View>
                        {(food.dbMatch || food.nutritionSource === 'ingredient-based' || food.nutritionSource === 'estimated') && (
                                                  <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onPress={() => openPortionEditor(idx)}
                                                    style={{ alignSelf: 'flex-start', marginTop: 8 }}
                                                  >
                                                    Edit Portion
                                                  </Button>
                                                )}
                                                <Button
                                                  variant="ghost"
                                                  size="sm"
                                                  onPress={() => openCorrectionModal(idx)}
                                                  style={{ alignSelf: 'flex-start', marginTop: 8 }}
                                                >
                                                  This is wrong
                                                </Button>
                      </Card>
                    ))}

          <Button
            variant="outline"
            size="md"
            onPress={addMissingFood}
            leftIcon={<MaterialCommunityIcons name="plus" size={18} color={theme.colors.primary} />}
            style={{ marginBottom: 12 }}
            fullWidth
          >
            Add Missing Food
          </Button>

          <Divider style={{ marginVertical: 12 }} />

          <Card variant="filled" padding="md" style={{ marginBottom: 16 }}>
            <Text style={[styles.sectionLabel, { color: theme.colors.textSecondary }]}>Total</Text>
            <Text style={[styles.totalCals, { color: theme.colors.textPrimary }]}>
              {editableTotals.calories} kcal
            </Text>
            <View style={styles.macroGrid}>
              <Macro label="Protein" value={`${editableTotals.protein}g`} />
              <Macro label="Carbs" value={`${editableTotals.carbs}g`} />
              <Macro label="Fat" value={`${editableTotals.fat}g`} />
              <Macro label="Fibre" value={`${editableTotals.fibre}g`} />
            </View>
            {analysisResult?.totalCalorieRange &&
              analysisResult.totalCalorieRange.low !== analysisResult.totalCalorieRange.high && (
                <Text style={{ color: theme.colors.textTertiary, fontSize: 12, marginTop: 8 }}>
                  Calorie range including hidden oil/sauces: {analysisResult.totalCalorieRange.low}–{analysisResult.totalCalorieRange.high} kcal
                </Text>
              )}
          </Card>

          <Input
            label="Meal note (optional)"
            placeholder="e.g. restaurant meal, extra oil, ate half"
            value={mealNote}
            onChangeText={setMealNote}
            multiline
            maxLength={300}
            inputStyle={{ minHeight: 76, textAlignVertical: 'top' }}
            variant="outlined"
            style={{ marginBottom: 14 }}
          />

          <Text style={[styles.sectionLabel, { color: theme.colors.textSecondary, marginBottom: 8 }]}>Add to</Text>
          <SegmentedControl
            options={MEAL_TYPE_OPTIONS.map((o) => ({ label: o.label, value: o.value }))}
            value={mealType}
            onChange={setMealType}
          />
          <Text style={[styles.confidenceText, { color: theme.colors.textTertiary, marginTop: 10 }]}>
            Estimates are best-effort and may not match your photo. Edit or use Search/Manual for accuracy.
          </Text>

          <View style={[styles.row, { marginTop: 16 }]}>
            <Button variant="outline" onPress={retakePicture} style={{ flex: 1 }}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onPress={addToDiary}
              loading={isSaving}
              style={{ flex: 1 }}
              disabled={
                editableFoods.length === 0 ||
                editableFoods.some((f) => f.nutritionSource === 'unavailable') ||
                (lowConfidence && !confirmedLow)
              }
            >
              Add to Diary
            </Button>
          </View>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>

      {/* Portion editor */}
      <Modal
        visible={portionModalIndex !== null && !!editableFoods[portionModalIndex]}
        transparent
        animationType={Platform.OS === 'web' ? 'none' : 'fade'}
        onRequestClose={() => setPortionModalIndex(null)}
      >
        <KeyboardAvoidingView style={[styles.modalBackdrop, { backgroundColor: 'rgba(0,0,0,0.5)' }]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalCard, { backgroundColor: theme.colors.surface }]}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={[styles.foodName, { color: theme.colors.textPrimary }]}>
              {portionModalIndex !== null ? editableFoods[portionModalIndex]?.name : ''}
            </Text>
            <Text style={[styles.servingInfo, { color: theme.colors.textSecondary }]}>
              Adjust the portion in grams. Macros recalculate automatically.
            </Text>

            {/* Small / Medium / Large standard portions */}
            {activePortionFood && activePortionFood.nutritionSource !== 'unavailable' && (() => {
              const std = activePortionFood.standardPortions ?? {
                smallG: Math.max(5, Math.round((activePortionFood.estimatedGrams * 0.67) / 5) * 5),
                mediumG: activePortionFood.estimatedGrams,
                largeG: Math.round((activePortionFood.estimatedGrams * 1.5) / 5) * 5,
              };
              const currentGrams = parseInt(portionInput, 10) || 0;
              const choices = [
                { label: 'Small', grams: std.smallG },
                { label: 'Medium', grams: std.mediumG },
                { label: 'Large', grams: std.largeG },
              ];
              return (
                <View style={styles.presetsRow}>
                  {choices.map((choice) => {
                    const active = Math.abs(currentGrams - choice.grams) <= 5;
                    return (
                      <TouchableOpacity
                        key={choice.label}
                        style={[
                          styles.sizeChip,
                          { backgroundColor: active ? theme.colors.primary : theme.colors.surfaceHover },
                        ]}
                        onPress={() => setPortionInput(String(choice.grams))}
                        accessibilityRole="button"
                        accessibilityLabel={`${choice.label} portion, ${choice.grams} grams`}
                      >
                        <Text style={{ color: active ? theme.colors.textOnPrimary : theme.colors.textPrimary, fontSize: 13, fontWeight: '700' }}>
                          {choice.label}
                        </Text>
                        <Text style={{ color: active ? theme.colors.textOnPrimary : theme.colors.textSecondary, fontSize: 11 }}>
                          {choice.grams}g
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              );
            })()}

            {/* Weight slider: drag to adjust the portion in grams */}
            {activePortionFood && activePortionFood.nutritionSource !== 'unavailable' && (() => {
              const sliderMin = 5;
              const sliderMax = Math.max(400, Math.ceil(((activePortionFood.standardPortions?.largeG ?? activePortionFood.estimatedGrams * 1.5) * 1.4) / 50) * 50);
              const current = Math.max(sliderMin, Math.min(sliderMax, parseInt(portionInput, 10) || activePortionFood.estimatedGrams));
              const ratio = (current - sliderMin) / (sliderMax - sliderMin);
              const updateFromX = (x: number, width: number) => {
                if (width <= 0) return;
                const r = Math.max(0, Math.min(1, x / width));
                const g = Math.round((sliderMin + r * (sliderMax - sliderMin)) / 5) * 5;
                setPortionInput(String(Math.max(5, g)));
              };
              return (
                <View style={{ marginTop: 14 }}>
                  <Text style={{ color: theme.colors.textSecondary, fontSize: 12, marginBottom: 2 }}>
                    Drag to adjust: {current}g (range {sliderMin}–{sliderMax}g)
                  </Text>
                  <View
                    style={styles.sliderTrack}
                    onLayout={(e) => setSliderWidth(e.nativeEvent.layout.width)}
                    onStartShouldSetResponder={() => true}
                    onMoveShouldSetResponder={() => true}
                    onResponderGrant={(e) => updateFromX(e.nativeEvent.locationX, sliderWidth)}
                    onResponderMove={(e) => updateFromX(e.nativeEvent.locationX, sliderWidth)}
                    accessibilityRole="adjustable"
                    accessibilityLabel="Portion weight slider"
                  >
                    <View style={[styles.sliderRail, { backgroundColor: theme.colors.borderLight }]}>
                      <View style={[styles.sliderFill, { backgroundColor: theme.colors.primary, width: `${Math.max(0, Math.min(100, ratio * 100))}%` }]} />
                    </View>
                    <View
                      pointerEvents="none"
                      style={[
                        styles.sliderThumb,
                        { backgroundColor: theme.colors.primary, left: `${Math.max(0, Math.min(100, ratio * 100))}%` },
                      ]}
                    />
                  </View>
                </View>
              );
            })()}

            <View style={styles.presetsRow}>
              {PORTION_PRESETS.map((g) => (
                <TouchableOpacity
                  key={g}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor:
                        activePortionFood?.estimatedGrams === g
                          ? theme.colors.primary
                          : theme.colors.surfaceHover,
                    },
                  ]}
                  onPress={() => {
                    setPortionInput(String(g));
                  }}
                >
                  <Text
                    style={{
                      color:
                        activePortionFood?.estimatedGrams === g
                          ? theme.colors.textOnPrimary
                          : theme.colors.textPrimary,
                      fontSize: 12,
                      fontWeight: '600',
                    }}
                  >
                    {g}g
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.stepperRow}>
              {[-50, -10, 10, 50].map((delta) => (
                <TouchableOpacity
                  key={delta}
                  style={[styles.stepperBtn, { backgroundColor: theme.colors.surfaceHover }]}
                  onPress={() => {
                    const current = parseInt(portionInput, 10) || activePortionFood?.estimatedGrams || 100;
                    const next = Math.max(1, Math.min(5000, current + delta));
                    setPortionInput(String(next));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${delta > 0 ? 'Add' : 'Subtract'} ${Math.abs(delta)} grams`}
                >
                  <Text style={{ color: theme.colors.textPrimary, fontSize: 14, fontWeight: '700' }}>
                    {delta > 0 ? `+${delta}g` : `${delta}g`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.portionInputRow}>
              <TextInput
                style={[styles.portionInput, { color: theme.colors.textPrimary, borderColor: theme.colors.borderLight }]}
                value={portionInput}
                onChangeText={(t) => setPortionInput(t.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                maxLength={4}
                accessibilityLabel="Portion in grams"
              />
              <Text style={[styles.portionUnit, { color: theme.colors.textSecondary }]}>grams</Text>
            </View>

            {/* Live preview of recalculated macros */}
                        {(() => {
                          const grams = parseInt(portionInput, 10) || 0;
                          const item = portionModalIndex !== null ? editableFoods[portionModalIndex] : undefined;
                          // Allow preview for verified, ingredient-based, and estimated nutrition
                          if (!item || item.nutritionSource === 'unavailable' || grams <= 0) return null;
                          const preview = recalculateForGrams(item, grams);
                          return (
                            <View style={styles.macroGrid}>
                              <Macro label="Calories" value={`${preview.calories}`} />
                              <Macro label="Protein" value={`${preview.protein}g`} />
                              <Macro label="Carbs" value={`${preview.carbs}g`} />
                              <Macro label="Fat" value={`${preview.fat}g`} />
                            </View>
                          );
                        })()}

            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}
              onPress={() => setPortionConsent((v) => !v)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: portionConsent }}
              accessibilityLabel="Share this weight correction to improve MacroSnap"
            >
              <MaterialCommunityIcons
                name={portionConsent ? 'checkbox-marked' : 'checkbox-blank-outline'}
                size={22}
                color={portionConsent ? theme.colors.primary : theme.colors.textTertiary}
                style={{ marginRight: 8 }}
              />
              <Text style={{ color: theme.colors.textSecondary, fontSize: 12, flex: 1 }}>
                Share this correction and photo to improve MacroSnap. Leave unchecked to keep the photo private.
              </Text>
            </TouchableOpacity>

            <View style={[styles.row, { marginTop: 12 }]}>
              <Button variant="outline" style={{ flex: 1 }} onPress={() => setPortionModalIndex(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                style={{ flex: 1 }}
                onPress={() => applyPortion(parseInt(portionInput, 10) || 0)}
              >
                Apply
              </Button>
            </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <CorrectionModal
        visible={!!showCorrectionModal}
        food={showCorrectionModal?.food ?? null}
        onClose={closeCorrectionModal}
        onSave={applyCorrection}
        onSearch={searchFood}
      />
    </SafeAreaView>
  );
}

const Macro = ({ label, value }: { label: string; value: string }) => {
  const macroTheme = useTheme();
  return (
    <View style={styles.macroItem}>
      <Text style={[styles.macroValue, { color: macroTheme.colors.textPrimary }]}>{value}</Text>
      <Text style={[styles.macroLabel, { color: macroTheme.colors.textTertiary }]}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  helpText: { color: '#fff', marginTop: 12, fontSize: 14 },
  overlay: { flex: 1 },
  closeButton: {
    position: 'absolute',
    left: 16,
    zIndex: 10,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  previewCloseButton: {
    position: 'absolute',
    left: 16,
    zIndex: 10,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  headerIconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  cancelAnalysis: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: 28,
    height: 48,
    justifyContent: 'center',
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.7)',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  removeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  stepperRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  stepperBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  banner: { marginHorizontal: 16, marginTop: 56, padding: 10, borderRadius: 8 },
  controlBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  captureButton: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureInner: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#1976D2' },
  sideButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  previewImage: { flex: 1, width: '100%' },
  captureButtons: { padding: 20 },
  row: { flexDirection: 'row', gap: 12 },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  detailTitle: { fontSize: 18, fontWeight: '600' },
  detailImage: { width: SCREEN_WIDTH, height: SCREEN_WIDTH * 0.8, backgroundColor: '#000' },
  foodRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  foodName: { fontSize: 17, fontWeight: '600' },
  servingInfo: { fontSize: 13, marginTop: 2 },
  confidenceText: { fontSize: 12, marginTop: 4, fontStyle: 'italic' },
  foodCals: { fontSize: 16, fontWeight: '700' },
  macroGrid: { flexDirection: 'row', gap: 24, marginTop: 12, flexWrap: 'wrap' },
  macroItem: { alignItems: 'center' },
  macroValue: { fontSize: 18, fontWeight: '700', color: '#1A1A2E' },
  macroLabel: { fontSize: 11, color: '#6B7280', textTransform: 'uppercase', letterSpacing: 0.5 },
  sectionLabel: { fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: '600' },
  totalCals: { fontSize: 30, fontWeight: '800', marginVertical: 4 },
  analyzingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  analyzingText: { marginTop: 12, fontSize: 16, fontWeight: '600' },
      bannerRow: { flexDirection: 'row', alignItems: 'center' },
    angleHint: {
      position: 'absolute',
      alignSelf: 'center',
      maxWidth: 280,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 12,
      backgroundColor: 'rgba(0,0,0,0.55)',
    },
    modePill: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 12,
    },
    sizeChip: {
      minHeight: 48,
      minWidth: 86,
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sliderTrack: {
      height: 44,
      justifyContent: 'center',
    },
    sliderRail: {
      height: 6,
      borderRadius: 3,
      overflow: 'hidden',
    },
    sliderFill: {
      height: 6,
      borderRadius: 3,
    },
    sliderThumb: {
      position: 'absolute',
      top: 12,
      width: 20,
      height: 20,
      marginLeft: -10,
      borderRadius: 10,
    },
    bannerText: { fontSize: 14, flexShrink: 1 },
    nutritionSourceRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
    nutritionSourceText: { fontSize: 11, fontWeight: '500' },
    ingredientsPreview: { marginTop: 4, flexWrap: 'wrap' },
    modalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 16,
    padding: 20,
  },
  presetsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  presetChip: {
    minHeight: 44,
    minWidth: 60,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  portionInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    gap: 8,
  },
  portionInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    width: 110,
    minHeight: 48,
    textAlign: 'center',
  },
  portionUnit: { fontSize: 14 },
});
