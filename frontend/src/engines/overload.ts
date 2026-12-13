import type {
  ExerciseDef,
  OverloadSuggestion,
  PrHit,
  WorkoutLog,
  WorkoutSet,
} from '../types/domain';

export function calculateEpley1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  const clampedReps = Math.min(reps, 30);
  return Math.round(weightKg * (1 + clampedReps / 30) * 10) / 10;
}

export function suggestNextTarget(
  exercise: ExerciseDef,
  recentSets: WorkoutSet[],
  targetMinReps = exercise.defaultRepMin,
  targetMaxReps = exercise.defaultRepMax
): OverloadSuggestion {
  const working = recentSets.filter((s) => s.completed && s.type !== 'warmup');
  if (working.length === 0) {
    return {
      action: 'first_time',
      suggestedWeightKg: exercise.isBodyweight ? 0 : exercise.isLowerBody ? 20 : 10,
      suggestedReps: targetMinReps,
      reasonTr: 'İlk kayıt: kontrollü formda hedef tekrar aralığına odaklan.',
      reasonEn: 'First session: establish clean form within the target rep range.',
    };
  }

  const maxWeight = Math.max(...working.map((s) => s.weightKg));
  const topWeightSets = working.filter((s) => s.weightKg >= maxWeight - 0.01);
  const allHitTop = topWeightSets.every((s) => s.reps >= targetMaxReps);
  const rpes = topWeightSets
    .map((s) => s.rpe)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const avgRpe = rpes.length > 0 ? rpes.reduce((a, b) => a + b, 0) / rpes.length : 8;
  const avgReps = Math.round(
    topWeightSets.reduce((a, s) => a + s.reps, 0) / topWeightSets.length
  );

  if (exercise.isBodyweight && maxWeight === 0) {
    if (allHitTop && avgRpe <= 8.5) {
      const nextReps = targetMaxReps + 2;
      return {
        action: 'increase_reps',
        suggestedWeightKg: 0,
        suggestedReps: nextReps,
        reasonTr: `Tüm setlerde ${targetMaxReps} tekrarı rahat tamamladın → +2 tekrar (${nextReps}) veya tempo yavaşlat.`,
        reasonEn: `Cleared ${targetMaxReps} reps cleanly → aim for ${nextReps} reps or slower tempo.`,
      };
    }
    const nextReps = Math.min(targetMaxReps, avgReps + 1);
    return {
      action: 'increase_reps',
      suggestedWeightKg: 0,
      suggestedReps: nextReps,
      reasonTr: `Aynı varyasyonda set başına ${nextReps} tekrarı hedefle.`,
      reasonEn: `Aim for ${nextReps} reps per set with controlled form.`,
    };
  }

  if (allHitTop && avgRpe <= 8.5) {
    const usesDumbbellOnly =
      exercise.equipment.includes('dumbbell') && !exercise.equipment.includes('gym');
    const increment = usesDumbbellOnly ? 2 : exercise.isLowerBody ? 5 : 2.5;
    const nextWeight = Math.round((maxWeight + increment) * 2) / 2;
    return {
      action: 'increase_weight',
      suggestedWeightKg: nextWeight,
      suggestedReps: targetMinReps,
      reasonTr: `Önceki seansta ${maxWeight} kg × ${targetMaxReps} (RPE ${avgRpe.toFixed(1)}) tamamlandı → ${nextWeight} kg × ${targetMinReps} dene!`,
      reasonEn: `Hit ${maxWeight} kg × ${targetMaxReps} (RPE ${avgRpe.toFixed(1)}) → jump to ${nextWeight} kg × ${targetMinReps}!`,
    };
  }

  if (avgRpe > 9.3) {
    return {
      action: 'maintain',
      suggestedWeightKg: maxWeight,
      suggestedReps: Math.max(targetMinReps, avgReps),
      reasonTr: `Önceki seans yüksek efordaydı (RPE ${avgRpe.toFixed(1)}) → ${maxWeight} kg ile formu pekiştir.`,
      reasonEn: `Last session was very hard (RPE ${avgRpe.toFixed(1)}) → consolidate ${maxWeight} kg cleanly.`,
    };
  }

  const nextReps = Math.min(targetMaxReps, Math.max(targetMinReps, avgReps + 1));
  return {
    action: 'increase_reps',
    suggestedWeightKg: maxWeight,
    suggestedReps: nextReps,
    reasonTr: `Çift progresyon: ${maxWeight} kg ile ${nextReps} tekrara çık.`,
    reasonEn: `Double progression: push to ${nextReps} reps at ${maxWeight} kg.`,
  };
}

export function detectPersonalRecords(
  history: WorkoutLog[],
  current: WorkoutLog
): PrHit[] {
  const bestWeight = new Map<string, number>();
  const best1rm = new Map<string, number>();
  const bestVolume = new Map<string, number>();

  for (const log of history) {
    if (log.id === current.id) continue;
    for (const ex of log.exercises) {
      let exVol = 0;
      for (const s of ex.sets) {
        if (!s.completed || s.type === 'warmup') continue;
        if (s.weightKg > (bestWeight.get(ex.exerciseId) ?? 0)) {
          bestWeight.set(ex.exerciseId, s.weightKg);
        }
        const e1rm = calculateEpley1RM(s.weightKg, s.reps);
        if (e1rm > (best1rm.get(ex.exerciseId) ?? 0)) {
          best1rm.set(ex.exerciseId, e1rm);
        }
        exVol += s.weightKg * s.reps;
      }
      if (exVol > (bestVolume.get(ex.exerciseId) ?? 0)) {
        bestVolume.set(ex.exerciseId, exVol);
      }
    }
  }

  const hits: PrHit[] = [];
  for (const ex of current.exercises) {
    let curMaxW = 0;
    let curMax1rm = 0;
    let curVol = 0;
    for (const s of ex.sets) {
      if (!s.completed || s.type === 'warmup') continue;
      if (s.weightKg > curMaxW) curMaxW = s.weightKg;
      const e1rm = calculateEpley1RM(s.weightKg, s.reps);
      if (e1rm > curMax1rm) curMax1rm = e1rm;
      curVol += s.weightKg * s.reps;
    }

    const prevW = bestWeight.get(ex.exerciseId) ?? 0;
    if (curMaxW > 0 && curMaxW > prevW) {
      hits.push({
        exerciseId: ex.exerciseId,
        type: 'weight',
        previousValue: prevW,
        newValue: curMaxW,
      });
    }
    const prev1rm = best1rm.get(ex.exerciseId) ?? 0;
    if (curMax1rm > 0 && curMax1rm > prev1rm) {
      hits.push({
        exerciseId: ex.exerciseId,
        type: 'e1rm',
        previousValue: prev1rm,
        newValue: curMax1rm,
      });
    }
    const prevVol = bestVolume.get(ex.exerciseId) ?? 0;
    if (curVol > 0 && prevVol > 0 && curVol > prevVol) {
      hits.push({
        exerciseId: ex.exerciseId,
        type: 'volume',
        previousValue: Math.round(prevVol),
        newValue: Math.round(curVol),
      });
    }
  }

  return hits;
}
