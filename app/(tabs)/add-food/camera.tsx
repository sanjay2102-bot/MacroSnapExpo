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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView as Camera, useCameraPermissions } from 'expo-camera';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAppContext, foodAnalysisService } from '@/context/AppContext';
import { useThemedStyles, useThemeTokens as useTheme } from '@/theme';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Divider } from '@/components/ui/Divider';
import { SegmentedControl } from '@/components/ui/Primitives';
import { Input } from '@/components/ui/Input';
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
} from '@/models';

type CameraFacing = 'front' | 'back';
type FlashMode = 'off' | 'on' | 'auto';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Meal-type selection options for the analysis result screen.
const MEAL_TYPE_OPTIONS: { label: string; value: MealType }[] = [
  { label: 'Breakfast', value: MealType.BREAKFAST },
  { label: 'Lunch', value: MealType.LUNCH },
  { label: 'Dinner', value: MealType.DINNER },
  { label: 'Snack', value: MealType.SNACK },
];

// Portion editor: quick gram presets shown as chips.
const PORTION_PRESETS = [50, 100, 150, 200, 250, 300];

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

// Correction Modal Component
const CorrectionModal = ({
  visible,
  food,
  onClose,
  onSave,
  onSearch,
}: {
  visible: boolean;
  food: EditableFoodItem | null;
  onClose: () => void;
  onSave: (updatedFood: EditableFoodItem) => void;
  onSearch: (query: string) => any[];
}) => {
  // Hooks must run unconditionally on every render — guard inside, never
  // before a hook, or closing the modal throws "Rendered fewer hooks".
  const theme = useTheme();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFood, setSelectedFood] = useState<any | null>(null);
  const [customName, setCustomName] = useState(food?.name ?? '');
  const [customGrams, setCustomGrams] = useState(food?.estimatedGrams ?? 100);
  const [searchResults, setSearchResults] = useState<any[]>([]);

  useEffect(() => {
    setSelectedFood(null);
    setCustomName(food?.name ?? '');
    setCustomGrams(food?.estimatedGrams ?? 100);
    setSearchResults([]);
    setSearchQuery('');
  }, [visible, food]);

  const handleSearch = (text: string) => {
    setSearchQuery(text);
    if (text.trim()) {
      const results = onSearch(text);
      setSearchResults(results);
    } else {
      setSearchResults([]);
    }
  };

  const handleSelectFood = (entry: any) => {
    setSelectedFood(entry);
    setCustomName(entry.name);
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleSave = () => {
    if (!food) return;

    let updatedFood: EditableFoodItem = { ...food };

    if (selectedFood) {
      // Use database entry. The reference weight lives inside the serving
      // string ("1 plate (250g)"), so parseInt() alone would read "1".
      const refMatch = String(selectedFood.serving ?? '').match(
        /(\d+(?:\.\d+)?)\s*(?:g|gram|grams|ml)\b/i
      );
      const refGrams = refMatch ? parseFloat(refMatch[1]) : 100;
      const scale = customGrams / refGrams;
      const per100g = {
        calories: (selectedFood.calories / refGrams) * 100,
        protein: (selectedFood.protein / refGrams) * 100,
        carbs: (selectedFood.carbs / refGrams) * 100,
        fat: (selectedFood.fat / refGrams) * 100,
      };
      updatedFood = {
        ...food,
        name: selectedFood.name,
        foodName: selectedFood.name,
        estimatedGrams: customGrams,
        estimatedServing: `${customGrams}g`,
        servingSize: `${customGrams}g`,
        calories: Math.round(selectedFood.calories * scale),
        protein: Math.round(selectedFood.protein * scale * 10) / 10,
        carbs: Math.round(selectedFood.carbs * scale * 10) / 10,
        fat: Math.round(selectedFood.fat * scale * 10) / 10,
        per100g,
        dbMatch: true,
        nutritionSource: 'verified',
        nutritionConfidence: 1.0,
        nutritionDetails: `From database: ${selectedFood.name}`,
        ingredients: undefined,
        nutritionLookupFailed: false,
      };
    } else {
      // Custom entry - keep original macros but update name/grams
      updatedFood = {
        ...food,
        name: customName,
        foodName: customName,
        estimatedGrams: customGrams,
        estimatedServing: `${customGrams}g`,
        servingSize: `${customGrams}g`,
        dbMatch: false,
        nutritionSource: 'estimated',
        nutritionConfidence: 0.3,
        nutritionDetails: `Custom entry for "${customName}"`,
      };
    }

    onSave(updatedFood);
  };

  const themedStyles = useThemedStyles((t) => ({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'flex-end',
    },
    modal: {
      backgroundColor: t.colors.surface,
      borderTopLeftRadius: t.borderRadius.xl,
      borderTopRightRadius: t.borderRadius.xl,
      paddingHorizontal: t.layout.screenPaddingHorizontal,
      paddingTop: t.spacing[4],
      paddingBottom: t.spacing[6],
      maxHeight: '85%',
      ...t.shadows.xl,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: t.colors.borderMedium,
      alignSelf: 'center',
      marginBottom: t.spacing[4],
    },
    title: {
      ...t.typography.headlineSmall,
      color: t.colors.textPrimary,
      marginBottom: t.spacing[4],
      textAlign: 'center',
    },
    formContainer: {
      gap: t.spacing[3],
    },
    inputRow: {
      flexDirection: 'row',
      gap: t.spacing[3],
    },
    halfInput: {
      flex: 1,
    },
    buttons: {
      flexDirection: 'row',
      gap: t.spacing[3],
      marginTop: t.spacing[2],
    },
    button: {
      flex: 1,
    },
    searchInput: {
      marginBottom: t.spacing[3],
    },
    resultItem: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      padding: t.spacing[3],
      backgroundColor: t.colors.surface,
      borderRadius: t.borderRadius.md,
      marginBottom: t.spacing[2],
    },
    resultSelected: {
      backgroundColor: t.colors.primaryLight,
      borderWidth: 2,
      borderColor: t.colors.primary,
    },
    resultName: {
      ...t.typography.titleMedium,
      color: t.colors.textPrimary,
    },
    resultServing: {
      ...t.typography.bodySmall,
      color: t.colors.textTertiary,
    },
    gramsInput: {
      marginTop: t.spacing[2],
    },
  }));

  if (!visible || !food) return null;

  return (
    <View style={themedStyles.overlay}>
      <View style={themedStyles.modal}>
        <View style={themedStyles.handle} />
        <Text style={themedStyles.title}>Correct Food</Text>

        <ScrollView contentContainerStyle={themedStyles.formContainer} keyboardShouldPersistTaps="handled">
          <Input
            style={themedStyles.searchInput}
            label="Search Food Database"
            placeholder="Type to search (e.g., chicken, rice, roti)"
            value={searchQuery}
            onChangeText={handleSearch}
            variant="outlined"
          />

          {searchResults.length > 0 && (
            <View style={{ maxHeight: 300 }}>
              {searchResults.map((entry) => (
                <TouchableOpacity
                  key={entry.name}
                  onPress={() => handleSelectFood(entry)}
                  style={[
                    themedStyles.resultItem,
                    selectedFood?.name === entry.name && themedStyles.resultSelected,
                  ]}
                >
                  <View>
                    <Text style={themedStyles.resultName}>{entry.name}</Text>
                    <Text style={themedStyles.resultServing}>
                      {entry.serving} · {entry.calories} cal
                    </Text>
                  </View>
                  {selectedFood?.name === entry.name && (
                    <MaterialCommunityIcons
                      name="check-circle"
                      size={24}
                      color={theme.colors.primary}
                    />
                  )}
                </TouchableOpacity>
              ))}
            </View>
          )}

          <Input
            label="Food Name"
            placeholder="Food name"
            value={customName}
            onChangeText={setCustomName}
            variant="outlined"
          />

          <Input
            style={themedStyles.gramsInput}
            label="Weight (grams)"
            placeholder="e.g., 150"
            value={String(customGrams)}
            onChangeText={(t) => setCustomGrams(parseInt(t.replace(/[^0-9]/g, '')) || 0)}
            keyboardType="number-pad"
            variant="outlined"
          />

          <View style={themedStyles.buttons}>
            <Button
              variant="outline"
              size="md"
              onPress={onClose}
              style={themedStyles.button}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              onPress={handleSave}
              style={themedStyles.button}
            >
              Save Correction
            </Button>
          </View>
        </ScrollView>
      </View>
    </View>
  );
};

export default function CameraFlowScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mealType?: string; pick?: string }>();
  const { addMeal } = useAppContext();

  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<Camera | null>(null);
  const [facing, setFacing] = useState<CameraFacing>('back');
  const [flashMode, setFlashMode] = useState<FlashMode>('off');

  const [hasPicture, setHasPicture] = useState(false);
  const [pictureUri, setPictureUri] = useState<string | null>(null);
  const [pictureBase64, setPictureBase64] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const analyzingRef = useRef(false);
  const [analysisResult, setAnalysisResult] = useState<FoodAnalysisResult | null>(null);
  const [editableFoods, setEditableFoods] = useState<EditableFoodItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [mealType, setMealType] = useState<MealType>(
    (Object.values(MealType) as string[]).includes(params.mealType || '') ? (params.mealType as MealType) : MealType.LUNCH
  );
  const [portionModalIndex, setPortionModalIndex] = useState<number | null>(null);
  const [portionInput, setPortionInput] = useState('');
  const [showCorrectionModal, setShowCorrectionModal] = useState<{ index: number; food: EditableFoodItem } | null>(null);

  const theme = useTheme();

  const takePicture = async () => {
    if (!cameraRef.current) return;
    try {
      // base64 is REQUIRED — the analysis pipeline uploads the exact captured
      // image bytes to the backend. Without it we refuse to analyze rather
      // than send something that isn't the photo.
      const photo = await cameraRef.current.takePictureAsync({ base64: true, quality: 0.7 });
      const uri = photo?.uri ?? null;
      const base64 = photo?.base64 ?? null;
      if (!uri || !base64) {
        setError("Couldn't capture the photo properly. Please try again.");
        return;
      }
      setPictureUri(uri);
      setPictureBase64(base64);
      setHasPicture(true);
      // Clear every trace of a previous analysis so stale results can't leak
      // into a new photo's result.
      setAnalysisResult(null);
      setEditableFoods([]);
      setError(null);
    } catch (err) {
      console.error('Take picture failed', err);
      setError('Failed to capture photo. Please try again.');
    }
  };

  const pickFromLibrary = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        base64: true,
      });
      if (res.canceled || !res.assets?.length) {
        if (params.pick === 'gallery') router.back();
        return;
      }
      const asset = res.assets[0];
      const base64 = asset.base64 ?? null;
      if (!base64) {
        setError("Couldn't read that photo's data. Please pick a different photo or retake it.");
        return;
      }
      setPictureUri(asset.uri);
      setPictureBase64(base64);
      setHasPicture(true);
      setAnalysisResult(null);
      setEditableFoods([]);
      setError(null);
    } catch (err) {
      console.error('Image picker failed', err);
      setError('Could not open photo library.');
    }
  };

  // Auto-open the photo library when navigated via "Choose from Gallery".
  const autoPickedRef = useRef(false);
  useEffect(() => {
    if (params.pick === 'gallery' && !autoPickedRef.current) {
      autoPickedRef.current = true;
      void pickFromLibrary();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.pick]);

  const retakePicture = () => {
    setPictureUri(null);
    setPictureBase64(null);
    setHasPicture(false);
    setAnalysisResult(null);
    setEditableFoods([]);
    setPortionModalIndex(null);
    setError(null);
  };

  const analyzeFood = async () => {
    if (isAnalyzing || analyzingRef.current) return;
    if (!pictureBase64) {
      setError("Could not read the captured photo's data. Please retake the photo.");
      return;
    }
    analyzingRef.current = true;
    setIsAnalyzing(true);
    setError(null);
    try {
      const result = await foodAnalysisService.analyzeFood(pictureBase64);
      setAnalysisResult(result);
      if (result.foods.length > 0) {
        setEditableFoods(result.foods as EditableFoodItem[]);
      }
    } catch (err) {
      console.error('Analysis failed', err);
      setError(err instanceof Error ? err.message : "Couldn't analyze this image. Please try again.");
    } finally {
      analyzingRef.current = false;
      setIsAnalyzing(false);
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
        setEditableFoods((prev) =>
          prev.map((item, idx) => {
            if (idx !== portionModalIndex) return item;
            if (item.nutritionSource === 'unavailable') return item;
            const safeGrams = Math.max(1, Math.min(5000, Math.round(grams)));
            const macros = recalculateForGrams(item, safeGrams);
            return {
              ...item,
              estimatedGrams: safeGrams,
              estimatedServing: `${safeGrams}g`,
              ...macros,
            };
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
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 }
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

    const applyCorrection = (updatedFood: EditableFoodItem) => {
      if (!showCorrectionModal) return;
      setEditableFoods((prev) =>
        prev.map((item, idx) => (idx === showCorrectionModal.index ? updatedFood : item))
      );
      closeCorrectionModal();
    };

    // Search helper for correction modal
    const searchFood = (query: string) => {
      const term = query.toLowerCase().trim();
      if (!term) return [];
      return searchFoods(term);
    };

    const nutritionLookupError = useMemo(() => {
      const failed = editableFoods.filter((food) => food.nutritionSource === 'unavailable');
      if (failed.length === 0) return null;

      const names = failed.map((food) => food.name).join(', ');
      return `Nutrition unavailable for ${names}. Please review ingredients or enter manually.`;
    }, [editableFoods]);

  const addToDiary = () => {
      if (!analysisResult || editableFoods.length === 0 || isSaving) return;
      setIsSaving(true);
      const foods = editableFoods;
      // Allow adding foods with verified, ingredient-based, or estimated nutrition
      // Only block if nutrition is truly unavailable
      if (foods.some((food) => food.nutritionSource === 'unavailable')) {
        setIsSaving(false);
        setError('Some items have unavailable nutrition. Please review or enter manually.');
        return;
      }
      const date = getTodayISO();
      const meals: MealEntry[] = foods.map((food: EditableFoodItem) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        foodName: food.foodName || food.name,
        serving: `${food.estimatedGrams}g`,
        calories: food.calories,
        protein: food.protein,
        carbs: food.carbs,
        fat: food.fat,
        mealType,
        date,
        source: 'analysis',
      }));
      meals.forEach((meal) => addMeal(meal));
      setPictureUri(null);
      setPictureBase64(null);
      setHasPicture(false);
      setAnalysisResult(null);
      setEditableFoods([]);
      setPortionModalIndex(null);
      router.back();
    };

  const handlePermissionChange = () => {
    if (permission !== null && !permission.granted && permission.canAskAgain) {
      requestPermission();
    }
  };

  useEffect(() => {
    handlePermissionChange();
  }, [permission]);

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

  if (!hasPicture && !showLoadingOverlay) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
        <Camera
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing={facing}
          flash={flashMode}
        />
        <SafeAreaView style={styles.overlay} edges={[]}>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={() => router.back()}
            accessibilityLabel="Close camera"
          >
            <MaterialCommunityIcons name="close" size={26} color="#fff" />
          </TouchableOpacity>

          {error && (
            <View style={[styles.banner, { backgroundColor: theme.colors.errorLight }]}>
              <Text style={{ color: theme.colors.error }}>{error}</Text>
            </View>
          )}

          <View style={styles.controlBar}>
            <TouchableOpacity onPress={pickFromLibrary} style={styles.sideButton} accessibilityLabel="Photo library">
              <MaterialCommunityIcons name="image" size={26} color="#fff" />
            </TouchableOpacity>

            <TouchableOpacity onPress={takePicture} style={styles.captureButton} accessibilityLabel="Take photo">
              <View style={styles.captureInner} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
              style={styles.sideButton}
              accessibilityLabel="Flip camera"
            >
              <MaterialCommunityIcons name="camera-flip" size={26} color="#fff" />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </SafeAreaView>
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
          <Text style={[styles.analyzingText, { color: theme.colors.textPrimary }]}>
            Analyzing your food...
          </Text>
        </View>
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
        <View style={styles.captureButtons}>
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
        <View style={styles.captureButtons}>
          {error && (
            <View style={[styles.banner, { backgroundColor: theme.colors.errorLight, marginBottom: 12 }]}>
              <Text style={{ color: theme.colors.error }}>{error}</Text>
            </View>
          )}
          <View style={styles.row}>
            <Button variant="outline" onPress={retakePicture} style={{ flex: 1 }}>
              Retake
            </Button>
            <Button variant="primary" onPress={analyzeFood} style={{ flex: 1 }}>
              Analyze Food
            </Button>
          </View>
        </View>
      </View>
    );
  }

  // ---------------------------------------------------------------------------
  // Analysis result
  // ---------------------------------------------------------------------------
  return (
    <ScrollView style={{ backgroundColor: theme.colors.background, flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={styles.detailHeader}>
          <TouchableOpacity onPress={retakePicture} accessibilityLabel="Close">
            <MaterialCommunityIcons name="close" size={24} color={theme.colors.textSecondary} />
          </TouchableOpacity>
          <Text style={[styles.detailTitle, { color: theme.colors.textPrimary }]}>Estimated Nutrition</Text>
          <View style={{ width: 24 }} />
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
                                {food.nutritionSource === 'unavailable' ? food.estimatedServing : `${food.estimatedGrams}g · tap to edit`}
                              </Text>
                            </TouchableOpacity>
                  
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
                                    .filter(i => i.dbMatch)
                                    .map(i => `${i.name} (${i.grams}g)`)
                                    .join(', ')}
                                  {food.ingredients.some(i => !i.dbMatch) && ' + unmatched ingredients'}
                                </Text>
                              </View>
                            )}
                  
                            {typeof food.confidence === 'number' && (
                              <Text style={[styles.confidenceText, { color: theme.colors.textTertiary }]}>
                                estimate · {Math.round(food.confidence * 100)}% match
                              </Text>
                            )}
                          </View>
                          <Text style={[styles.foodCals, { color: theme.colors.primary }]}>{food.calories} kcal</Text>
                        </View>
                        <View style={styles.macroGrid}>
                          <Macro label="Protein" value={`${food.protein}g`} />
                          <Macro label="Carbs" value={`${food.carbs}g`} />
                          <Macro label="Fat" value={`${food.fat}g`} />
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
            </View>
          </Card>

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
                editableFoods.some((f) => f.nutritionSource === 'unavailable')
              }
            >
              Add to Diary
            </Button>
          </View>
        </View>
      </SafeAreaView>

      {/* Portion editor */}
      {portionModalIndex !== null && editableFoods[portionModalIndex] && (
        <View style={[styles.modalBackdrop, { backgroundColor: 'rgba(0,0,0,0.5)' }]}>
          <View style={[styles.modalCard, { backgroundColor: theme.colors.surface }]}>
            <Text style={[styles.foodName, { color: theme.colors.textPrimary }]}>
              {editableFoods[portionModalIndex].name}
            </Text>
            <Text style={[styles.servingInfo, { color: theme.colors.textSecondary }]}>
              Adjust the portion in grams. Macros recalculate automatically.
            </Text>

            <View style={styles.presetsRow}>
              {PORTION_PRESETS.map((g) => (
                <TouchableOpacity
                  key={g}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor:
                        editableFoods[portionModalIndex!].estimatedGrams === g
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
                        editableFoods[portionModalIndex!].estimatedGrams === g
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

            <View style={styles.portionInputRow}>
              <TextInput
                style={[styles.portionInput, { color: theme.colors.textPrimary, borderColor: theme.colors.borderLight }]}
                value={portionInput}
                onChangeText={(t) => setPortionInput(t.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                maxLength={4}
              />
              <Text style={[styles.portionUnit, { color: theme.colors.textSecondary }]}>grams</Text>
            </View>

            {/* Live preview of recalculated macros */}
                        {(() => {
                          const grams = parseInt(portionInput, 10) || 0;
                          const item = editableFoods[portionModalIndex];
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
          </View>
        </View>
      )}
    </ScrollView>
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
  closeButton: { position: 'absolute', top: 16, left: 16, zIndex: 10, padding: 8 },
  banner: { marginHorizontal: 16, marginTop: 56, padding: 10, borderRadius: 8 },
  controlBar: {
    position: 'absolute',
    bottom: 40,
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
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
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
    paddingVertical: 8,
    fontSize: 16,
    width: 100,
    textAlign: 'center',
  },
  portionUnit: { fontSize: 14 },
});
