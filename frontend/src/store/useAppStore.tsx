import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import type {
  AuthUser,
  BodyMeasurement,
  CustomRoutine,
  DailyHabits,
  FastingProtocol,
  FastingSession,
  MealLog,
  ProgramDef,
  SyncBundle,
  UserProfile,
  WorkoutLog,
} from '../types/domain';
import { calculateRecompTargets } from '../engines/recomp';
import { detectPersonalRecords } from '../engines/overload';
import { calculateMuscleRecovery } from '../engines/recovery';
import { getProtocolHours, toLocalDateKey } from '../engines/fasting';
import { EXERCISES_BY_ID } from '../data/exercises';
import { apiClient, getStoredToken, setStoredToken } from '../services/apiClient';
import { nativeBridge } from '../services/nativeBridge';

const STATE_STORAGE_KEY = 'fitforge_persisted_state_v1';

export type SyncDomainKey =
  | 'profile'
  | 'workouts'
  | 'customRoutines'
  | 'meals'
  | 'habits'
  | 'fasting'
  | 'measurements';

export interface PersistedAppState {
  profile: UserProfile;
  workouts: WorkoutLog[];
  customRoutines: CustomRoutine[];
  meals: MealLog[];
  habits: Record<string, DailyHabits>;
  fasting: FastingSession[];
  measurements: BodyMeasurement[];
  domainUpdatedAt: Record<SyncDomainKey, string>;
  pendingSync: boolean;
  lastSyncedAt: string | null;
}

export function createInitialPersistedState(): PersistedAppState {
  const epoch = '1970-01-01T00:00:00.000Z';
  return {
    profile: {
      name: '',
      gender: 'male',
      age: 29,
      heightCm: 178,
      weightKg: 82,
      goalWeightKg: 75,
      activityLevel: 'moderate',
      goalMode: 'recomp',
      experienceLevel: 'beginner',
      weeklyDays: 4,
      equipment: ['bodyweight', 'dumbbell'],
      lowImpactOnly: false,
      fastingProtocol: '16:8',
      unitSystem: 'metric',
      language: 'tr',
      healthDisclaimerAccepted: false,
      onboardingCompleted: false,
      activeProgramId: 'home_fat_loss_28',
      updatedAt: epoch,
    },
    workouts: [],
    customRoutines: [],
    meals: [],
    habits: {},
    fasting: [],
    measurements: [],
    domainUpdatedAt: {
      profile: epoch,
      workouts: epoch,
      customRoutines: epoch,
      meals: epoch,
      habits: epoch,
      fasting: epoch,
      measurements: epoch,
    },
    pendingSync: false,
    lastSyncedAt: null,
  };
}

// Entitlement helper rules (single source of truth matching design spec)
export function canAccessProgram(program: ProgramDef, user: AuthUser | null, debugPro = false): boolean {
  if (program.tier === 'free') return true;
  return Boolean(user?.isPro || debugPro);
}

export function canViewDetailedRecovery(user: AuthUser | null, debugPro = false): boolean {
  return Boolean(user?.isPro || debugPro);
}

export function canExportData(user: AuthUser | null, debugPro = false): boolean {
  return Boolean(user?.isPro || debugPro);
}

export function canUseCloudAi(
  user: AuthUser | null,
  debugPro = false
): { allowed: true } | { allowed: false; reason: 'auth_required' | 'quota_exceeded' } {
  if (!user) return { allowed: false, reason: 'auth_required' };
  if (user.isPro || debugPro) return { allowed: true };
  if (user.weeklyAiRemaining <= 0) return { allowed: false, reason: 'quota_exceeded' };
  return { allowed: true };
}

export function mergeSyncBundleIntoState(
  local: PersistedAppState,
  remote: SyncBundle
): PersistedAppState {
  const next: PersistedAppState = {
    ...local,
    domainUpdatedAt: { ...local.domainUpdatedAt },
  };

  const isRemoteNewer = (key: SyncDomainKey, remoteTs?: string): boolean => {
    if (!remoteTs) return false;
    const rMs = Date.parse(remoteTs);
    const lMs = Date.parse(local.domainUpdatedAt[key] || '1970-01-01T00:00:00.000Z');
    return Number.isFinite(rMs) && (!Number.isFinite(lMs) || rMs > lMs);
  };

  if (remote.profile && isRemoteNewer('profile', remote.profile.updatedAt)) {
    next.profile = remote.profile.data;
    next.domainUpdatedAt.profile = remote.profile.updatedAt;
  }
  if (remote.workouts && isRemoteNewer('workouts', remote.workouts.updatedAt)) {
    next.workouts = remote.workouts.data;
    next.domainUpdatedAt.workouts = remote.workouts.updatedAt;
  }
  if (remote.customRoutines && isRemoteNewer('customRoutines', remote.customRoutines.updatedAt)) {
    next.customRoutines = remote.customRoutines.data;
    next.domainUpdatedAt.customRoutines = remote.customRoutines.updatedAt;
  }
  if (remote.meals && isRemoteNewer('meals', remote.meals.updatedAt)) {
    next.meals = remote.meals.data;
    next.domainUpdatedAt.meals = remote.meals.updatedAt;
  }
  if (remote.habits && isRemoteNewer('habits', remote.habits.updatedAt)) {
    next.habits = remote.habits.data;
    next.domainUpdatedAt.habits = remote.habits.updatedAt;
  }
  if (remote.fasting && isRemoteNewer('fasting', remote.fasting.updatedAt)) {
    next.fasting = remote.fasting.data;
    next.domainUpdatedAt.fasting = remote.fasting.updatedAt;
  }
  if (remote.measurements && isRemoteNewer('measurements', remote.measurements.updatedAt)) {
    next.measurements = remote.measurements.data;
    next.domainUpdatedAt.measurements = remote.measurements.updatedAt;
  }

  return next;
}

export function exportWorkoutsToCsv(workouts: WorkoutLog[]): string {
  const escapeCsv = (val: string | number) => {
    const s = String(val ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = 'date,title,mode,durationMin,volumeKg,estimatedKcal';
  const rows = workouts.map((w) =>
    [
      (w.finishedAt || w.startedAt || '').slice(0, 10),
      w.title,
      w.mode || 'strength',
      Math.max(1, Math.round((w.durationSec || 60) / 60)),
      Math.round(w.totalVolumeKg || 0),
      Math.round(w.estimatedKcal || 0),
    ]
      .map(escapeCsv)
      .join(',')
  );
  return [header, ...rows].join('\n');
}

export function buildSyncBundle(state: PersistedAppState): SyncBundle {
  return {
    profile: { updatedAt: state.domainUpdatedAt.profile, data: state.profile },
    workouts: { updatedAt: state.domainUpdatedAt.workouts, data: state.workouts },
    customRoutines: { updatedAt: state.domainUpdatedAt.customRoutines, data: state.customRoutines },
    meals: { updatedAt: state.domainUpdatedAt.meals, data: state.meals },
    habits: { updatedAt: state.domainUpdatedAt.habits, data: state.habits },
    fasting: { updatedAt: state.domainUpdatedAt.fasting, data: state.fasting },
    measurements: { updatedAt: state.domainUpdatedAt.measurements, data: state.measurements },
  };
}

function loadInitialState(): PersistedAppState {
  const base = createInitialPersistedState();
  try {
    if (typeof localStorage === 'undefined') return base;
    const raw = localStorage.getItem(STATE_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    return {
      ...base,
      ...parsed,
      profile: { ...base.profile, ...(parsed.profile || {}) },
      domainUpdatedAt: { ...base.domainUpdatedAt, ...(parsed.domainUpdatedAt || {}) },
    };
  } catch {
    return base;
  }
}

interface AppContextValue {
  state: PersistedAppState;
  user: AuthUser | null;
  debugProPreview: boolean;
  setDebugProPreview: (v: boolean) => void;
  isProEffective: boolean;
  syncing: boolean;
  targets: ReturnType<typeof calculateRecompTargets>;
  recoveryMap: ReturnType<typeof calculateMuscleRecovery>;
  updateProfile: (patch: Partial<UserProfile>) => void;
  addWorkoutLog: (log: Omit<WorkoutLog, 'prs'>) => WorkoutLog;
  saveCustomRoutine: (routine: CustomRoutine) => void;
  deleteCustomRoutine: (id: string) => void;
  addMealLog: (meal: MealLog) => void;
  deleteMealLog: (id: string) => void;
  addWater: (deltaMl: number) => void;
  setTodaySteps: (steps: number) => void;
  startFast: (protocol: Exclude<FastingProtocol, 'none'>) => void;
  endActiveFast: () => void;
  addMeasurement: (m: BodyMeasurement) => void;
  registerAccount: (name: string, email: string, password: string) => Promise<void>;
  loginAccount: (email: string, password: string) => Promise<void>;
  logoutAccount: () => void;
  deleteAccountPermanently: (password: string) => Promise<void>;
  syncNow: () => Promise<{ ok: boolean; message: string }>;
  refreshAuthMe: () => Promise<void>;
  redeemGiftCode: (code: string) => Promise<{
    ok: boolean;
    message: string;
    durationDays?: number;
    grantedUntilMs?: number;
  }>;
  updateWeeklyAiRemaining: (remaining: number) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedAppState>(() => loadInitialState());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [debugProPreview, setDebugProPreviewState] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const setDebugProPreview = useCallback((v: boolean) => {
    if (!nativeBridge.isDebugBuild()) return;
    setDebugProPreviewState(v);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [state]);

  const touchDomain = useCallback(
    (updater: (prev: PersistedAppState, now: string) => PersistedAppState, domain: SyncDomainKey) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const updated = updater(prev, now);
        return {
          ...updated,
          domainUpdatedAt: { ...updated.domainUpdatedAt, [domain]: now },
          pendingSync: true,
        };
      });
    },
    []
  );

  const syncWithServer = useCallback(
    async (snapshotState: PersistedAppState) => {
      if (!getStoredToken()) return { ok: false, message: 'Giriş yapılmadı.' };
      setSyncing(true);
      try {
        const pushed = await apiClient.syncPush(buildSyncBundle(snapshotState));
        // Functional update prevents clobbering local edits made while syncPush was in flight
        setState((latest) => {
          const merged = mergeSyncBundleIntoState(latest, pushed.bundle);
          const changedDuringFlight = (Object.keys(latest.domainUpdatedAt) as SyncDomainKey[]).some(
            (k) => latest.domainUpdatedAt[k] !== snapshotState.domainUpdatedAt[k]
          );
          return {
            ...merged,
            pendingSync: changedDuringFlight,
            lastSyncedAt: pushed.syncedAt,
          };
        });
        const meRes = await apiClient.me();
        setUser(meRes.user);
        return { ok: true, message: 'Bulut senkronizasyonu tamamlandı.' };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Senkronizasyon başarısız.',
        };
      } finally {
        setSyncing(false);
      }
    },
    []
  );

  const refreshAuthMe = useCallback(async () => {
    if (!getStoredToken()) return;
    try {
      const res = await apiClient.me();
      setUser(res.user);
    } catch {
      // Keep working offline if network unavailable
    }
  }, []);

  // Hydrate auth & steps on startup (also flushes leftover offline pendingSync edits)
  useEffect(() => {
    void (async () => {
      if (getStoredToken()) {
        try {
          if (state.pendingSync) {
            await syncWithServer(state);
          } else {
            const pull = await apiClient.syncPull();
            setUser(pull.user);
            setState((prev) => ({
              ...mergeSyncBundleIntoState(prev, pull.bundle),
              lastSyncedAt: pull.syncedAt,
            }));
          }
        } catch {
          // Offline mode gracefully continues
        }
      }
      const nativeSteps = nativeBridge.getTodaySteps();
      if (nativeSteps !== null && nativeSteps > 0) {
        const today = toLocalDateKey(new Date());
        setState((prev) => {
          const existing = prev.habits[today];
          if (existing && existing.steps >= nativeSteps) return prev;
          const now = new Date().toISOString();
          return {
            ...prev,
            habits: {
              ...prev.habits,
              [today]: {
                dateKey: today,
                waterMl: existing?.waterMl ?? 0,
                steps: nativeSteps,
                updatedAt: now,
              },
            },
            domainUpdatedAt: { ...prev.domainUpdatedAt, habits: now },
            pendingSync: true,
          };
        });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-sync on reconnect when pending
  useEffect(() => {
    const onOnline = () => {
      if (state.pendingSync && getStoredToken()) {
        void syncWithServer(state);
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [state, syncWithServer]);

  const updateProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      touchDomain(
        (prev, now) => ({
          ...prev,
          profile: { ...prev.profile, ...patch, updatedAt: now },
        }),
        'profile'
      );
    },
    [touchDomain]
  );

  const addWorkoutLog = useCallback(
    (logInput: Omit<WorkoutLog, 'prs'>): WorkoutLog => {
      const prs = detectPersonalRecords(state.workouts, logInput);
      const completeLog: WorkoutLog = { ...logInput, prs };
      touchDomain(
        (prev) => ({ ...prev, workouts: [completeLog, ...prev.workouts] }),
        'workouts'
      );
      return completeLog;
    },
    [state.workouts, touchDomain]
  );

  const saveCustomRoutine = useCallback(
    (routine: CustomRoutine) => {
      touchDomain((prev) => {
        const exists = prev.customRoutines.some((r) => r.id === routine.id);
        return {
          ...prev,
          customRoutines: exists
            ? prev.customRoutines.map((r) => (r.id === routine.id ? routine : r))
            : [routine, ...prev.customRoutines],
        };
      }, 'customRoutines');
    },
    [touchDomain]
  );

  const deleteCustomRoutine = useCallback(
    (id: string) => {
      touchDomain(
        (prev) => ({
          ...prev,
          customRoutines: prev.customRoutines.filter((r) => r.id !== id),
        }),
        'customRoutines'
      );
    },
    [touchDomain]
  );

  const addMealLog = useCallback(
    (meal: MealLog) => {
      touchDomain((prev) => ({ ...prev, meals: [meal, ...prev.meals] }), 'meals');
    },
    [touchDomain]
  );

  const deleteMealLog = useCallback(
    (id: string) => {
      touchDomain(
        (prev) => ({ ...prev, meals: prev.meals.filter((m) => m.id !== id) }),
        'meals'
      );
    },
    [touchDomain]
  );

  const addWater = useCallback(
    (deltaMl: number) => {
      const today = toLocalDateKey(new Date());
      touchDomain((prev, now) => {
        const cur = prev.habits[today] || { dateKey: today, waterMl: 0, steps: 0, updatedAt: now };
        return {
          ...prev,
          habits: {
            ...prev.habits,
            [today]: { ...cur, waterMl: Math.max(0, cur.waterMl + deltaMl), updatedAt: now },
          },
        };
      }, 'habits');
    },
    [touchDomain]
  );

  const setTodaySteps = useCallback(
    (steps: number) => {
      const today = toLocalDateKey(new Date());
      touchDomain((prev, now) => {
        const cur = prev.habits[today] || { dateKey: today, waterMl: 0, steps: 0, updatedAt: now };
        return {
          ...prev,
          habits: {
            ...prev.habits,
            [today]: { ...cur, steps: Math.max(0, Math.round(steps)), updatedAt: now },
          },
        };
      }, 'habits');
    },
    [touchDomain]
  );

  const startFast = useCallback(
    (protocol: Exclude<FastingProtocol, 'none'>) => {
      const now = new Date().toISOString();
      const session: FastingSession = {
        id: `fast_${Date.now()}`,
        protocol,
        targetHours: getProtocolHours(protocol),
        startedAt: now,
        completed: false,
      };
      touchDomain(
        (prev) => ({
          ...prev,
          fasting: [
            session,
            ...prev.fasting.map((f) => (!f.endedAt ? { ...f, endedAt: now } : f)),
          ],
        }),
        'fasting'
      );
    },
    [touchDomain]
  );

  const endActiveFast = useCallback(() => {
    const now = new Date().toISOString();
    touchDomain((prev) => {
      const updated = prev.fasting.map((f) => {
        if (f.endedAt) return f;
        const elapsedH = (Date.parse(now) - Date.parse(f.startedAt)) / 3600_000;
        return { ...f, endedAt: now, completed: elapsedH >= f.targetHours * 0.9 };
      });
      return { ...prev, fasting: updated };
    }, 'fasting');
  }, [touchDomain]);

  const addMeasurement = useCallback(
    (m: BodyMeasurement) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        profile: { ...prev.profile, weightKg: m.weightKg, updatedAt: now },
        measurements: [m, ...prev.measurements.filter((x) => x.dateKey !== m.dateKey)],
        domainUpdatedAt: {
          ...prev.domainUpdatedAt,
          profile: now,
          measurements: now,
        },
        pendingSync: true,
      }));
    },
    []
  );

  const registerAccount = useCallback(
    async (name: string, email: string, password: string) => {
      const res = await apiClient.register(name, email, password);
      setStoredToken(res.token);
      setUser(res.user);
      const nextState: PersistedAppState = {
        ...state,
        profile: {
          ...state.profile,
          name: state.profile.name || name,
          updatedAt: new Date().toISOString(),
        },
        domainUpdatedAt: {
          ...state.domainUpdatedAt,
          profile: new Date().toISOString(),
        },
      };
      await syncWithServer(nextState);
    },
    [state, syncWithServer]
  );

  const loginAccount = useCallback(
    async (email: string, password: string) => {
      const res = await apiClient.login(email, password);
      setStoredToken(res.token);
      setUser(res.user);
      await syncWithServer(state);
    },
    [state, syncWithServer]
  );

  const logoutAccount = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  const deleteAccountPermanently = useCallback(async (password: string) => {
    await apiClient.deleteAccount(password);
    setStoredToken(null);
    setUser(null);
    const fresh = createInitialPersistedState();
    setState(fresh);
    try {
      localStorage.removeItem(STATE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const syncNow = useCallback(() => syncWithServer(state), [state, syncWithServer]);

  const redeemGiftCode = useCallback(async (rawCode: string) => {
    const res = await apiClient.redeemGiftCode(rawCode.trim().toUpperCase());
    if (res.user) {
      setUser(res.user);
    }
    return {
      ok: res.ok,
      message: res.message,
      durationDays: res.durationDays,
      grantedUntilMs: res.grantedUntilMs,
    };
  }, []);

  const updateWeeklyAiRemaining = useCallback((remaining: number) => {
    setUser((prev) =>
      prev
        ? {
            ...prev,
            weeklyAiRemaining: remaining,
            weeklyAiUsed: Math.max(0, prev.weeklyAiLimit - remaining),
          }
        : prev
    );
  }, []);

  const targets = useMemo(() => calculateRecompTargets(state.profile), [state.profile]);
  const recoveryMap = useMemo(
    () => calculateMuscleRecovery(state.workouts, EXERCISES_BY_ID),
    [state.workouts]
  );
  const isProEffective = Boolean(user?.isPro || (nativeBridge.isDebugBuild() && debugProPreview));

  const value: AppContextValue = {
    state,
    user,
    debugProPreview,
    setDebugProPreview,
    isProEffective,
    syncing,
    targets,
    recoveryMap,
    updateProfile,
    addWorkoutLog,
    saveCustomRoutine,
    deleteCustomRoutine,
    addMealLog,
    deleteMealLog,
    addWater,
    setTodaySteps,
    startFast,
    endActiveFast,
    addMeasurement,
    registerAccount,
    loginAccount,
    logoutAccount,
    deleteAccountPermanently,
    syncNow,
    refreshAuthMe,
    redeemGiftCode,
    updateWeeklyAiRemaining,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
