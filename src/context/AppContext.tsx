import React, { createContext, useContext, useReducer, useEffect, useMemo, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  UserProfile,
  DailyGoal,
  MealEntry,
  WeightEntry,
  ExerciseEntry,
} from '@/models';
import {
  buildDailyGoal,
  calculateDailyCalories,
  getMealsForDate,
  getTotalsForDate,
  buildCalorieHistory,
  buildWeightHistory,
  NutritionTotals,
} from '@/utils/nutrition';
import { foodAnalysisService, resolveBackendApiEndpoint } from '../utils/foodAnalysis';
import { getAuthToken, setAuthToken, clearAuthToken } from '@/utils/authStorage';

// Types for state
export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  /** True for the offline device profile created during onboarding. */
  isGuest?: boolean;
};

type AppState = {
  userProfile: UserProfile | null;
  dailyGoal: DailyGoal | null;
  meals: MealEntry[];
  weightProgress: WeightEntry[];
  exercises: ExerciseEntry[];
  favorites: string[];
  isLoading: boolean;
  isHydrated: boolean;
  currentUser: CurrentUser | null;
  isCheckingAuth: boolean;
};

// Action types
type AppAction =
  | { type: 'SET_USER_PROFILE'; payload: UserProfile | null }
  | { type: 'SET_DAILY_GOAL'; payload: DailyGoal }
  | { type: 'ADD_MEAL'; payload: MealEntry }
  | { type: 'SET_MEALS'; payload: MealEntry[] }
  | { type: 'REMOVE_MEAL'; payload: string }
  | { type: 'UPDATE_MEAL'; payload: MealEntry }
  | { type: 'ADD_WEIGHT'; payload: WeightEntry }
  | { type: 'SET_WEIGHTS'; payload: WeightEntry[] }
  | { type: 'ADD_EXERCISE'; payload: ExerciseEntry }
  | { type: 'REMOVE_EXERCISE'; payload: string }
  | { type: 'SET_EXERCISES'; payload: ExerciseEntry[] }
  | { type: 'SET_FAVORITES'; payload: string[] }
  | { type: 'TOGGLE_FAVORITE'; payload: string }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_HYDRATED'; payload: boolean }
  | { type: 'RESET' }
  | { type: 'CLEAR_USER_DATA' }
  | { type: 'SET_CURRENT_USER'; payload: CurrentUser | null }
  | { type: 'SET_CHECKING_AUTH'; payload: boolean };

const initialState: AppState = {
  userProfile: null,
  dailyGoal: null,
  meals: [],
  weightProgress: [],
  exercises: [],
  favorites: [],
  isLoading: true,
  isHydrated: false,
  currentUser: null,
  isCheckingAuth: true,
};

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_USER_PROFILE':
      return { ...state, userProfile: action.payload };
    case 'SET_DAILY_GOAL':
      return { ...state, dailyGoal: action.payload };
    case 'ADD_MEAL':
      return { ...state, meals: [...state.meals, action.payload] };
    case 'SET_MEALS':
      return { ...state, meals: action.payload };
    case 'REMOVE_MEAL':
      return { ...state, meals: state.meals.filter((meal) => meal.id !== action.payload) };
    case 'UPDATE_MEAL':
      return {
        ...state,
        meals: state.meals.map((meal) => (meal.id === action.payload.id ? action.payload : meal)),
      };
    case 'ADD_WEIGHT':
      return {
        ...state,
        weightProgress: [
          ...state.weightProgress.filter((w) => w.date !== action.payload.date),
          action.payload,
        ],
      };
    case 'SET_WEIGHTS':
      return { ...state, weightProgress: action.payload };
    case 'ADD_EXERCISE':
      return { ...state, exercises: [...state.exercises, action.payload] };
    case 'REMOVE_EXERCISE':
      return { ...state, exercises: state.exercises.filter((e) => e.id !== action.payload) };
    case 'SET_EXERCISES':
      return { ...state, exercises: action.payload };
    case 'SET_FAVORITES':
      return { ...state, favorites: action.payload };
    case 'TOGGLE_FAVORITE':
      return {
        ...state,
        favorites: state.favorites.includes(action.payload)
          ? state.favorites.filter((f) => f !== action.payload)
          : [...state.favorites, action.payload],
      };
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    case 'SET_HYDRATED':
      return { ...state, isHydrated: action.payload };
    case 'RESET':
      return { ...initialState, isHydrated: state.isHydrated };
    case 'CLEAR_USER_DATA':
      return {
        ...state,
        userProfile: null,
        dailyGoal: null,
        meals: [],
        weightProgress: [],
        exercises: [],
        favorites: [],
      };
    case 'SET_CURRENT_USER':
      return { ...state, currentUser: action.payload };
    case 'SET_CHECKING_AUTH':
      return { ...state, isCheckingAuth: action.payload };
    default:
      return state;
  }
}

export interface AppContextValue {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
  setUserProfile: (profile: UserProfile) => void;
  setDailyGoal: (goal: DailyGoal) => void;
  addMeal: (meal: MealEntry) => void;
  setMeals: (meals: MealEntry[]) => void;
  removeMeal: (id: string) => void;
  updateMeal: (meal: MealEntry) => void;
  addWeight: (entry: WeightEntry) => void;
  setWeights: (entries: WeightEntry[]) => void;
  addExercise: (entry: ExerciseEntry) => void;
  removeExercise: (id: string) => void;
  toggleFavorite: (foodName: string) => void;
  setLoading: (loading: boolean) => void;
  reset: () => void;
  recomputeGoalFromProfile: () => void;
  // Session
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  ensureGuestSession: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string) => Promise<void>;
  signInWithGoogle: (idToken: string) => Promise<void>;
  updateDisplayName: (name: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  // Selectors
  getMealsForDate: (date: string) => MealEntry[];
  getTotalsForDate: (date: string) => NutritionTotals;
  getExercisesForDate: (date: string) => ExerciseEntry[];
  getExerciseCaloriesForDate: (date: string) => number;
  calorieHistory: (days?: number) => { date: string; calories: number }[];
  weightHistory: (limit?: number) => WeightEntry[];
  todayTotals: NutritionTotals;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

const ONBOARDING_KEY = '@onboarding_complete';
const USER_STORAGE_PREFIX = 'user:';
const GUEST_ID = 'local-guest';

type UserDataKey = 'profile' | 'dailyGoal' | 'meals' | 'weightProgress' | 'exercises' | 'favorites';

const userKey = (userId: string, key: UserDataKey) => `${USER_STORAGE_PREFIX}${userId}:${key}`;

async function loadUserValue<T>(userId: string, key: UserDataKey): Promise<T | null> {
  try {
    const json = await AsyncStorage.getItem(userKey(userId, key));
    return json ? (JSON.parse(json) as T) : null;
  } catch {
    return null;
  }
}

async function saveUserValue(userId: string, key: UserDataKey, data: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(userKey(userId, key), JSON.stringify(data));
  } catch (e) {
    console.error(`Failed to save ${key}`, e);
  }
}

async function removeUserValues(userId: string): Promise<void> {
  const keys = ['profile', 'dailyGoal', 'meals', 'weightProgress', 'exercises', 'favorites'] as UserDataKey[];
  await Promise.all(keys.map((k) => AsyncStorage.removeItem(userKey(userId, k)).catch(() => {})));
}

async function loadAllUserData(userId: string) {
  const [profile, dailyGoal, meals, weights, exercises, favorites] = await Promise.all([
    loadUserValue<UserProfile>(userId, 'profile'),
    loadUserValue<DailyGoal>(userId, 'dailyGoal'),
    loadUserValue<MealEntry[]>(userId, 'meals'),
    loadUserValue<WeightEntry[]>(userId, 'weightProgress'),
    loadUserValue<ExerciseEntry[]>(userId, 'exercises'),
    loadUserValue<string[]>(userId, 'favorites'),
  ]);
  return { profile, dailyGoal, meals, weights, exercises, favorites };
}

// ---------------------------------------------------------------------------
// Backend API helpers
// ---------------------------------------------------------------------------
const BACKEND = resolveBackendApiEndpoint();

async function apiRequest<T>(
  path: string,
  init: { method?: string; body?: unknown; token?: string | null } = {}
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  let res: Response;
  try {
    res = await fetch(`${BACKEND}${path}`, {
      method: init.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('The server took too long to respond. Please try again.');
    }
    throw new Error('Cannot reach the MacroSnap server. Check your connection and try again.');
  }
  clearTimeout(timer);
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || 'Something went wrong. Please try again.');
  }
  return data as T;
}

// Standalone password reset API (no session required)
export async function requestPasswordReset(email: string): Promise<{ message: string; devCode?: string }> {
  const data = await apiRequest<{ message?: string; devCode?: string }>('/api/auth/forgot-password', {
    method: 'POST',
    body: { email },
  });
  return { message: data.message || 'Reset code created.', devCode: data.devCode };
}

export async function resetPassword(email: string, code: string, newPassword: string): Promise<string> {
  const data = await apiRequest<{ message?: string }>('/api/auth/reset-password', {
    method: 'POST',
    body: { email, code, newPassword },
  });
  return data.message || 'Password reset.';
}

export const AppProvider = ({ children }: { children: React.ReactNode }) => {
  const [state, dispatch] = useReducer(appReducer, initialState);
  // Latest user id, so async auth handlers can use it without stale closures.
  const currentUserIdRef = useRef<string | null>(null);

  // Load session + user data on mount
  useEffect(() => {
    let alive = true;
    const loadData = async () => {
      try {
        const sessionJson = await AsyncStorage.getItem('currentUser');
        let user: CurrentUser | null = sessionJson ? JSON.parse(sessionJson) : null;

        // If a real (non-guest) session exists, verify the token when online.
        const token = await getAuthToken();
        if (token && user && !user.isGuest) {
          try {
            const me = await apiRequest<{ user: { id: string; email: string; name: string } }>(
              '/api/auth/me',
              { token }
            );
            if (me?.user) {
              user = { id: me.user.id, email: me.user.email, name: me.user.name };
            }
          } catch {
            // Offline or expired: keep the cached session so the app still opens.
          }
        }

        if (alive && user) {
          currentUserIdRef.current = user.id;
          dispatch({ type: 'SET_CURRENT_USER', payload: user });
          const data = await loadAllUserData(user.id);
          if (!alive) return;
          if (data.profile) dispatch({ type: 'SET_USER_PROFILE', payload: data.profile });
          if (data.dailyGoal) dispatch({ type: 'SET_DAILY_GOAL', payload: data.dailyGoal });
          if (data.meals) dispatch({ type: 'SET_MEALS', payload: data.meals });
          if (data.weights) dispatch({ type: 'SET_WEIGHTS', payload: data.weights });
          if (data.exercises) dispatch({ type: 'SET_EXERCISES', payload: data.exercises });
          if (data.favorites) dispatch({ type: 'SET_FAVORITES', payload: data.favorites });
        }
      } catch (e) {
        console.error('Failed to load data', e);
      } finally {
        if (alive) {
          dispatch({ type: 'SET_CHECKING_AUTH', payload: false });
          dispatch({ type: 'SET_LOADING', payload: false });
          dispatch({ type: 'SET_HYDRATED', payload: true });
        }
      }
    };
    loadData();
    return () => {
      alive = false;
    };
  }, []);

  // Persist user data whenever it changes (after hydration, debounced)
  useEffect(() => {
    if (!state.isHydrated || !state.currentUser) return;
    const userId = state.currentUser.id;
    const timeoutId = setTimeout(() => {
      void Promise.all([
        saveUserValue(userId, 'profile', state.userProfile),
        saveUserValue(userId, 'dailyGoal', state.dailyGoal),
        saveUserValue(userId, 'meals', state.meals),
        saveUserValue(userId, 'weightProgress', state.weightProgress),
        saveUserValue(userId, 'exercises', state.exercises),
        saveUserValue(userId, 'favorites', state.favorites),
      ]);
    }, 400);
    return () => clearTimeout(timeoutId);
  }, [
    state.isHydrated,
    state.currentUser?.id,
    state.userProfile,
    state.dailyGoal,
    state.meals,
    state.weightProgress,
    state.exercises,
    state.favorites,
  ]);

  // Action creators ------------------------------------------------------------
  const setUserProfile = useCallback((profile: UserProfile) => {
    dispatch({ type: 'SET_USER_PROFILE', payload: profile });
  }, []);

  const setDailyGoal = useCallback((goal: DailyGoal) => {
    dispatch({ type: 'SET_DAILY_GOAL', payload: goal });
  }, []);

  const addMeal = useCallback((meal: MealEntry) => {
    dispatch({ type: 'ADD_MEAL', payload: meal });
  }, []);

  const setMeals = useCallback((meals: MealEntry[]) => {
    dispatch({ type: 'SET_MEALS', payload: meals });
  }, []);

  const removeMeal = useCallback((id: string) => {
    dispatch({ type: 'REMOVE_MEAL', payload: id });
  }, []);

  const updateMeal = useCallback((meal: MealEntry) => {
    dispatch({ type: 'UPDATE_MEAL', payload: meal });
  }, []);

  const addWeight = useCallback((entry: WeightEntry) => {
    dispatch({ type: 'ADD_WEIGHT', payload: entry });
  }, []);

  const setWeights = useCallback((entries: WeightEntry[]) => {
    dispatch({ type: 'SET_WEIGHTS', payload: entries });
  }, []);

  const addExercise = useCallback((entry: ExerciseEntry) => {
    dispatch({ type: 'ADD_EXERCISE', payload: entry });
  }, []);

  const removeExercise = useCallback((id: string) => {
    dispatch({ type: 'REMOVE_EXERCISE', payload: id });
  }, []);

  const toggleFavorite = useCallback((foodName: string) => {
    dispatch({ type: 'TOGGLE_FAVORITE', payload: foodName });
  }, []);

  const setLoading = useCallback((loading: boolean) => {
    dispatch({ type: 'SET_LOADING', payload: loading });
  }, []);

  const reset = useCallback(() => {
    dispatch({ type: 'CLEAR_USER_DATA' });
  }, []);

  // Derived helpers ------------------------------------------------------------
  const recomputeGoalFromProfile = useCallback(() => {
    if (!state.userProfile) return;
    const calories = calculateDailyCalories(state.userProfile);
    const goal = buildDailyGoal(calories);
    dispatch({ type: 'SET_DAILY_GOAL', payload: goal });
    dispatch({
      type: 'SET_USER_PROFILE',
      payload: {
        ...state.userProfile,
        dailyCalories: calories,
        dailyProtein: goal.protein,
        dailyCarbs: goal.carbs,
        dailyFat: goal.fat,
      },
    });
  }, [state.userProfile]);

  // Apply a signed-in session and load (or migrate) its local data.
  const applySession = useCallback(async (token: string, user: { id: string; email: string; name: string }) => {
    await setAuthToken(token);
    const nextUser: CurrentUser = { id: user.id, email: user.email, name: user.name };
    await AsyncStorage.setItem('currentUser', JSON.stringify(nextUser));
    currentUserIdRef.current = nextUser.id;

    let data = await loadAllUserData(nextUser.id);

    // First sign-in on this device: migrate guest profile/meals so data is not lost.
    const hasExistingData =
      !!data.profile || (data.meals?.length ?? 0) > 0 || (data.weights?.length ?? 0) > 0;
    if (!hasExistingData) {
      const guest = await loadAllUserData(GUEST_ID);
      const guestHasData =
        !!guest.profile || (guest.meals?.length ?? 0) > 0 || (guest.weights?.length ?? 0) > 0;
      if (guestHasData) {
        data = guest;
        await Promise.all([
          saveUserValue(nextUser.id, 'profile', guest.profile),
          saveUserValue(nextUser.id, 'dailyGoal', guest.dailyGoal),
          saveUserValue(nextUser.id, 'meals', guest.meals ?? []),
          saveUserValue(nextUser.id, 'weightProgress', guest.weights ?? []),
          saveUserValue(nextUser.id, 'exercises', guest.exercises ?? []),
          saveUserValue(nextUser.id, 'favorites', guest.favorites ?? []),
        ]);
      }
    }

    dispatch({ type: 'SET_CURRENT_USER', payload: nextUser });
    dispatch({ type: 'SET_USER_PROFILE', payload: data.profile ?? null });
    dispatch({ type: 'SET_DAILY_GOAL', payload: data.dailyGoal as DailyGoal });
    dispatch({ type: 'SET_MEALS', payload: data.meals ?? [] });
    dispatch({ type: 'SET_WEIGHTS', payload: data.weights ?? [] });
    dispatch({ type: 'SET_EXERCISES', payload: data.exercises ?? [] });
    dispatch({ type: 'SET_FAVORITES', payload: data.favorites ?? [] });
  }, []);

  const ensureGuestSession = useCallback(async () => {
    if (currentUserIdRef.current) return;
    const guest: CurrentUser = { id: GUEST_ID, email: '', name: 'Guest', isGuest: true };
    currentUserIdRef.current = guest.id;
    await AsyncStorage.setItem('currentUser', JSON.stringify(guest));
    dispatch({ type: 'SET_CURRENT_USER', payload: guest });
    const data = await loadAllUserData(GUEST_ID);
    if (data.profile) dispatch({ type: 'SET_USER_PROFILE', payload: data.profile });
    if (data.dailyGoal) dispatch({ type: 'SET_DAILY_GOAL', payload: data.dailyGoal });
    if (data.meals) dispatch({ type: 'SET_MEALS', payload: data.meals });
    if (data.weights) dispatch({ type: 'SET_WEIGHTS', payload: data.weights });
    if (data.exercises) dispatch({ type: 'SET_EXERCISES', payload: data.exercises });
    if (data.favorites) dispatch({ type: 'SET_FAVORITES', payload: data.favorites });
  }, []);

  // Sign out: clears only the session. Local diary data stays on the device.
  const logout = useCallback(async () => {
    await clearAuthToken();
    await AsyncStorage.removeItem('currentUser');
    currentUserIdRef.current = null;
    dispatch({ type: 'SET_CURRENT_USER', payload: null });
    dispatch({ type: 'CLEAR_USER_DATA' });
  }, []);

  // Permanently delete the account and its local data.
  const deleteAccount = useCallback(async () => {
    const userId = currentUserIdRef.current;
    const user = state.currentUser;
    if (!userId) return;
    if (user && !user.isGuest) {
      const token = await getAuthToken();
      await apiRequest('/api/auth/me', { method: 'DELETE', token });
    }
    await removeUserValues(userId);
    // Also clear guest data when a guest deletes their profile.
    if (user?.isGuest) await AsyncStorage.removeItem(ONBOARDING_KEY);
    await logout();
  }, [state.currentUser, logout]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const data = await apiRequest<{ token: string; user: { id: string; email: string; name: string } }>(
        '/api/auth/login',
        { method: 'POST', body: { email, password } }
      );
      await applySession(data.token, data.user);
    },
    [applySession]
  );

  const signUp = useCallback(
    async (email: string, password: string, name: string) => {
      const data = await apiRequest<{ token: string; user: { id: string; email: string; name: string } }>(
        '/api/auth/register',
        { method: 'POST', body: { email, password, name } }
      );
      await applySession(data.token, data.user);
    },
    [applySession]
  );

  const signInWithGoogle = useCallback(
    async (idToken: string) => {
      const data = await apiRequest<{ token: string; user: { id: string; email: string; name: string } }>(
        '/api/auth/google',
        { method: 'POST', body: { idToken } }
      );
      await applySession(data.token, data.user);
    },
    [applySession]
  );

  const updateDisplayName = useCallback(
    async (name: string) => {
      const user = state.currentUser;
      if (!user) return;
      let nextName = name.trim();
      if (!nextName) throw new Error('Name is required.');
      if (!user.isGuest) {
        const token = await getAuthToken();
        const data = await apiRequest<{ user: { id: string; email: string; name: string } }>(
          '/api/auth/me',
          { method: 'PATCH', body: { name: nextName }, token }
        );
        nextName = data.user.name;
      }
      const nextUser = { ...user, name: nextName };
      await AsyncStorage.setItem('currentUser', JSON.stringify(nextUser));
      dispatch({ type: 'SET_CURRENT_USER', payload: nextUser });
    },
    [state.currentUser]
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!state.currentUser || state.currentUser.isGuest) {
        throw new Error('Create an account or sign in to change your password.');
      }
      const token = await getAuthToken();
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
        token,
      });
    },
    [state.currentUser]
  );

  const getMealsForDateFn = useCallback(
    (date: string) => getMealsForDate(state.meals, date),
    [state.meals]
  );
  const getTotalsForDateFn = useCallback(
    (date: string): NutritionTotals => getTotalsForDate(state.meals, date),
    [state.meals]
  );
  const getExercisesForDateFn = useCallback(
    (date: string) => state.exercises.filter((e) => (e.date || '').slice(0, 10) === date),
    [state.exercises]
  );
  const getExerciseCaloriesForDateFn = useCallback(
    (date: string) =>
      state.exercises
        .filter((e) => (e.date || '').slice(0, 10) === date)
        .reduce((sum, e) => sum + (e.caloriesBurned || 0), 0),
    [state.exercises]
  );

  const calorieHistory = useCallback(
    (days = 7) => buildCalorieHistory(state.meals, days),
    [state.meals]
  );
  const weightHistory = useCallback(
    (limit?: number) => buildWeightHistory(state.weightProgress, limit),
    [state.weightProgress]
  );
  const todayTotals = useMemo(() => getTotalsForDate(state.meals, undefined), [state.meals]);

  const value = useMemo(
    () => ({
      state,
      dispatch,
      setUserProfile,
      setDailyGoal,
      addMeal,
      setMeals,
      removeMeal,
      updateMeal,
      addWeight,
      setWeights,
      addExercise,
      removeExercise,
      toggleFavorite,
      setLoading,
      reset,
      recomputeGoalFromProfile,
      logout,
      deleteAccount,
      ensureGuestSession,
      signIn,
      signUp,
      signInWithGoogle,
      updateDisplayName,
      changePassword,
      getMealsForDate: getMealsForDateFn,
      getTotalsForDate: getTotalsForDateFn,
      getExercisesForDate: getExercisesForDateFn,
      getExerciseCaloriesForDate: getExerciseCaloriesForDateFn,
      calorieHistory,
      weightHistory,
      todayTotals,
    }),
    [
      state,
      setUserProfile,
      setDailyGoal,
      addMeal,
      setMeals,
      removeMeal,
      updateMeal,
      addWeight,
      setWeights,
      addExercise,
      removeExercise,
      toggleFavorite,
      setLoading,
      reset,
      recomputeGoalFromProfile,
      logout,
      deleteAccount,
      ensureGuestSession,
      signIn,
      signUp,
      signInWithGoogle,
      updateDisplayName,
      changePassword,
      getMealsForDateFn,
      getTotalsForDateFn,
      getExercisesForDateFn,
      getExerciseCaloriesForDateFn,
      calorieHistory,
      weightHistory,
      todayTotals,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useAppContext() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
}

export { foodAnalysisService };
