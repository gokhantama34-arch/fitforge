import { describe, it, expect, beforeEach } from 'vitest';
import {
  canAccessProgram,
  canViewDetailedRecovery,
  canExportData,
  canUseCloudAi,
  mergeSyncBundleIntoState,
  createInitialPersistedState,
  exportWorkoutsToCsv,
} from '../useAppStore';
import { PROGRAMS } from '../../data/programs';
import type { AuthUser, SyncBundle } from '../../types/domain';

const freeUser: AuthUser = {
  id: 'u1',
  email: 'free@fitforge.app',
  name: 'Free User',
  isPro: false,
  proExpiryMs: null,
  weeklyAiUsed: 1,
  weeklyAiLimit: 3,
  weeklyAiRemaining: 2,
};

const exhaustedFreeUser: AuthUser = {
  ...freeUser,
  weeklyAiUsed: 3,
  weeklyAiRemaining: 0,
};

const proUser: AuthUser = {
  ...freeUser,
  isPro: true,
  proExpiryMs: Date.now() + 30 * 86400_000,
  weeklyAiLimit: 9999,
  weeklyAiRemaining: 9999,
};

describe('Entitlements & Offline-First Sync Reconciliation', () => {
  beforeEach(() => {
    // pure unit functions, no DOM required
  });

  it('enforces exact Free vs Pro program, recovery detail, export, and Cloud AI entitlements', () => {
    const freeProg = PROGRAMS.find((p) => p.tier === 'free')!;
    const proProg = PROGRAMS.find((p) => p.tier === 'pro')!;

    // Guest
    expect(canAccessProgram(freeProg, null)).toBe(true);
    expect(canAccessProgram(proProg, null)).toBe(false);
    expect(canViewDetailedRecovery(null)).toBe(false);
    expect(canExportData(null)).toBe(false);
    expect(canUseCloudAi(null)).toEqual({ allowed: false, reason: 'auth_required' });

    // Free authenticated with quota left
    expect(canAccessProgram(freeProg, freeUser)).toBe(true);
    expect(canAccessProgram(proProg, freeUser)).toBe(false);
    expect(canViewDetailedRecovery(freeUser)).toBe(false);
    expect(canExportData(freeUser)).toBe(false);
    expect(canUseCloudAi(freeUser)).toEqual({ allowed: true });

    // Free authenticated with 0 quota left
    expect(canUseCloudAi(exhaustedFreeUser)).toEqual({ allowed: false, reason: 'quota_exceeded' });

    // Pro user
    expect(canAccessProgram(proProg, proUser)).toBe(true);
    expect(canViewDetailedRecovery(proUser)).toBe(true);
    expect(canExportData(proUser)).toBe(true);
    expect(canUseCloudAi(proUser)).toEqual({ allowed: true });
  });

  it('merges remote cloud sync bundle with last-write-wins without losing newer guest workouts', () => {
    const localState = createInitialPersistedState();
    localState.profile.name = 'Local Newer';
    localState.profile.updatedAt = '2026-12-13T12:00:00.000Z';
    localState.domainUpdatedAt.profile = '2026-12-13T12:00:00.000Z';
    localState.domainUpdatedAt.workouts = '2026-12-13T12:00:00.000Z';
    localState.workouts = [
      {
        id: 'guest_w1',
        title: 'Guest Workout',
        startedAt: '2026-12-13T11:00:00.000Z',
        finishedAt: '2026-12-13T11:40:00.000Z',
        durationSec: 2400,
        estimatedKcal: 260,
        totalVolumeKg: 3000,
        exercises: [],
      },
    ];

    const remoteBundle: SyncBundle = {
      profile: {
        updatedAt: '2026-12-10T10:00:00.000Z', // older than local
        data: { ...localState.profile, name: 'Old Cloud Name' },
      },
      meals: {
        updatedAt: '2026-12-13T13:00:00.000Z', // newer than local
        data: [
          {
            id: 'cloud_m1',
            dateKey: '2026-12-13',
            slot: 'lunch',
            source: 'db',
            items: [{ name: 'Tavuk', grams: 150, kcal: 248, protein: 46.5, carbs: 0, fat: 5.4 }],
            totalKcal: 248,
            totalProtein: 46.5,
            totalCarbs: 0,
            totalFat: 5.4,
            createdAt: '2026-12-13T12:30:00.000Z',
          },
        ],
      },
    };

    const merged = mergeSyncBundleIntoState(localState, remoteBundle);
    expect(merged.profile.name).toBe('Local Newer');
    expect(merged.workouts.length).toBe(1);
    expect(merged.meals.length).toBe(1);
    expect(merged.meals[0].id).toBe('cloud_m1');

    // Important #2: if user logged a new workout while sync was in flight, merging remote into latest preserves it
    const latestDuringFlight = {
      ...localState,
      domainUpdatedAt: { ...localState.domainUpdatedAt, workouts: '2026-12-13T12:05:00.000Z' },
      workouts: [
        ...localState.workouts,
        {
          id: 'inflight_w2',
          title: 'Inflight Workout',
          startedAt: '2026-12-13T12:01:00.000Z',
          finishedAt: '2026-12-13T12:05:00.000Z',
          durationSec: 240,
          estimatedKcal: 40,
          totalVolumeKg: 500,
          exercises: [],
        },
      ],
    };
    const mergedLatest = mergeSyncBundleIntoState(latestDuringFlight, {
      ...remoteBundle,
      workouts: { updatedAt: '2026-12-13T12:00:00.000Z', data: localState.workouts },
    });
    expect(mergedLatest.workouts.map((w) => w.id)).toContain('inflight_w2');
  });

  it('Important #4: exports workout logs as valid RFC-4180 CSV', () => {
    const csv = exportWorkoutsToCsv([
      {
        id: 'w1',
        title: 'Push, Day 1',
        startedAt: '2026-12-13T10:00:00.000Z',
        finishedAt: '2026-12-13T10:45:00.000Z',
        durationSec: 2700,
        estimatedKcal: 310,
        totalVolumeKg: 4200,
        exercises: [],
      },
    ]);
    expect(csv.split('\n')[0]).toBe('date,title,mode,durationMin,volumeKg,estimatedKcal');
    expect(csv).toContain('"Push, Day 1"');
    expect(csv).toContain('4200');
  });
});
