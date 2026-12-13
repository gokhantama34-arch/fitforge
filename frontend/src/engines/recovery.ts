import {
  ALL_MUSCLE_GROUPS,
  type ExerciseDef,
  type MuscleGroup,
  type MuscleRecoveryStatus,
  type WorkoutLog,
} from '../types/domain';

const LARGE_MUSCLES = new Set<MuscleGroup>(['chest', 'back', 'quads', 'hamstrings', 'glutes']);
const SEVEN_DAYS_MS = 7 * 24 * 3600_000;

export function calculateMuscleRecovery(
  logs: WorkoutLog[],
  exercisesById: Record<string, ExerciseDef>,
  nowMs: number = Date.now()
): Record<MuscleGroup, MuscleRecoveryStatus> {
  const fatigueAccum: Record<MuscleGroup, number> = {} as Record<MuscleGroup, number>;
  const weeklySets: Record<MuscleGroup, number> = {} as Record<MuscleGroup, number>;
  const lastTrainedMs: Record<MuscleGroup, number | null> = {} as Record<MuscleGroup, number | null>;

  for (const m of ALL_MUSCLE_GROUPS) {
    fatigueAccum[m] = 0;
    weeklySets[m] = 0;
    lastTrainedMs[m] = null;
  }

  for (const log of logs) {
    const finishedMs = Date.parse(log.finishedAt || log.startedAt);
    if (!Number.isFinite(finishedMs)) continue;
    const elapsedMs = Math.max(0, nowMs - finishedMs);
    const elapsedHours = elapsedMs / 3600_000;
    const isWithin7Days = elapsedMs <= SEVEN_DAYS_MS;

    for (const entry of log.exercises) {
      const def = exercisesById[entry.exerciseId];
      if (!def) continue;

      const workingSets = entry.sets.filter((s) => s.completed && s.type !== 'warmup');
      if (workingSets.length === 0) continue;

      let rawStimulus = 0;
      for (const s of workingSets) {
        const rpe = typeof s.rpe === 'number' && Number.isFinite(s.rpe) ? s.rpe : 8;
        const rpeMult = Math.max(0.6, Math.min(1.6, 1 + (rpe - 6) * 0.12));
        rawStimulus += rpeMult;
      }

      const applyToMuscle = (muscle: MuscleGroup, weightFactor: number) => {
        const recoveryWindowHours = LARGE_MUSCLES.has(muscle) ? 72 : 48;
        if (isWithin7Days) {
          weeklySets[muscle] += Math.round(workingSets.length * weightFactor * 10) / 10;
        }
        if (lastTrainedMs[muscle] === null || finishedMs > lastTrainedMs[muscle]!) {
          lastTrainedMs[muscle] = finishedMs;
        }
        if (elapsedHours >= recoveryWindowHours) return;
        const remainingRatio = Math.pow(1 - elapsedHours / recoveryWindowHours, 1.15);
        // Normalize ~10 effective sets -> 100% immediate fatigue
        const sessionFatiguePct = Math.min(98, rawStimulus * weightFactor * 9.5);
        fatigueAccum[muscle] += sessionFatiguePct * remainingRatio;
      };

      applyToMuscle(def.primaryMuscle, 1.0);
      for (const sec of def.secondaryMuscles) {
        applyToMuscle(sec, 0.4);
      }
    }
  }

  const result = {} as Record<MuscleGroup, MuscleRecoveryStatus>;
  for (const m of ALL_MUSCLE_GROUPS) {
    const clampedFatigue = Math.max(0, Math.min(100, fatigueAccum[m]));
    const recoveryPct = Math.round(Math.max(0, Math.min(100, 100 - clampedFatigue)));
    const status: MuscleRecoveryStatus['status'] =
      recoveryPct <= 40 ? 'fatigued' : recoveryPct < 80 ? 'recovering' : 'ready';

    const windowH = LARGE_MUSCLES.has(m) ? 72 : 48;
    const hoursUntilReady =
      recoveryPct >= 80
        ? 0
        : Math.max(1, Math.round(((80 - recoveryPct) / 100) * windowH));

    result[m] = {
      muscle: m,
      recoveryPct,
      status,
      hoursUntilReady,
      weeklySets: Math.round(weeklySets[m] * 10) / 10,
      lastTrainedAt: lastTrainedMs[m] !== null ? new Date(lastTrainedMs[m]!).toISOString() : null,
    };
  }

  return result;
}
