import type { ActivityLevel, Gender, RecompTargets, UserProfile } from '../types/domain';

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  athlete: 1.9,
};

const GOAL_ADJUSTMENTS = {
  recomp: { training: -150, rest: -350, proteinFactor: 2.0 },
  cut: { training: -450, rest: -550, proteinFactor: 2.1 },
  lean_bulk: { training: 200, rest: 50, proteinFactor: 1.9 },
} as const;

export function calculateRecompTargets(profile: UserProfile): RecompTargets {
  const safeWeight = Math.max(35, Math.min(250, profile.weightKg));
  const safeGoalWeight = Math.max(35, Math.min(220, profile.goalWeightKg));
  const safeHeight = Math.max(120, Math.min(230, profile.heightCm));
  const safeAge = Math.max(14, Math.min(90, profile.age));

  const rawBmr =
    10 * safeWeight +
    6.25 * safeHeight -
    5 * safeAge +
    (profile.gender === 'male' ? 5 : -161);

  const bmr = Math.round(rawBmr);
  const multiplier = ACTIVITY_MULTIPLIERS[profile.activityLevel] ?? 1.55;
  const tdee = Math.round(rawBmr * multiplier);

  const adj = GOAL_ADJUSTMENTS[profile.goalMode] ?? GOAL_ADJUSTMENTS.recomp;
  const minSafeKcal = profile.gender === 'male' ? 1500 : 1200;

  const trainingDayKcal = Math.max(minSafeKcal, tdee + adj.training);
  const restDayKcal = Math.max(minSafeKcal, tdee + adj.rest);

  // Adjusted body weight prevents excessive protein targets in high-BMI users
  const proteinBaseKg =
    safeWeight > safeGoalWeight * 1.15
      ? safeGoalWeight + 0.4 * (safeWeight - safeGoalWeight)
      : Math.min(safeWeight, safeGoalWeight * 1.1);

  const minProtein = Math.round(safeGoalWeight * 1.6);
  const rawProtein = Math.round(proteinBaseKg * adj.proteinFactor);
  const proteinG = Math.max(Math.min(minProtein, 240), Math.min(240, rawProtein));

  // Healthy dietary fat floor (~0.8g/kg reference weight, ~25% kcal)
  const fatG = Math.max(45, Math.min(95, Math.round((restDayKcal * 0.25) / 9)));

  const trainingCarbsG = Math.max(
    50,
    Math.round((trainingDayKcal - proteinG * 4 - fatG * 9) / 4)
  );
  const restCarbsG = Math.max(
    40,
    Math.round((restDayKcal - proteinG * 4 - fatG * 9) / 4)
  );

  const waterMlRest = Math.round(safeWeight * 35);
  const waterMlTraining = waterMlRest + 500;

  const dailySteps =
    profile.goalMode === 'cut'
      ? 10000
      : profile.goalMode === 'recomp'
      ? 8500
      : 7500;

  return {
    bmr,
    tdee,
    trainingDayKcal,
    restDayKcal,
    proteinG,
    trainingCarbsG,
    restCarbsG,
    fatG,
    waterMlTraining,
    waterMlRest,
    dailySteps,
  };
}

export function calculateNavyBodyFat(
  gender: Gender,
  heightCm: number,
  waistCm: number,
  neckCm: number,
  hipCm?: number
): number | null {
  if (heightCm <= 100 || waistCm <= 40 || neckCm <= 20) return null;

  if (gender === 'male') {
    const diff = waistCm - neckCm;
    if (diff <= 5) return null;
    const bf =
      495 /
        (1.0324 - 0.19077 * Math.log10(diff) + 0.15456 * Math.log10(heightCm)) -
      450;
    if (!Number.isFinite(bf)) return null;
    return Math.round(Math.max(4, Math.min(55, bf)) * 10) / 10;
  }

  if (!hipCm || hipCm <= 50) return null;
  const sum = waistCm + hipCm - neckCm;
  if (sum <= 10) return null;
  const bf =
    495 /
      (1.29579 - 0.35004 * Math.log10(sum) + 0.221 * Math.log10(heightCm)) -
    450;
  if (!Number.isFinite(bf)) return null;
  return Math.round(Math.max(8, Math.min(60, bf)) * 10) / 10;
}

export function calculateSevenDayMovingAvg(
  measurements: Array<{ dateKey: string; weightKg: number }>
): Array<{ dateKey: string; weightKg: number; avg7d: number }> {
  const sorted = [...measurements].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  return sorted.map((item, idx) => {
    const windowSlice = sorted.slice(Math.max(0, idx - 6), idx + 1);
    const mean =
      windowSlice.reduce((acc, m) => acc + m.weightKg, 0) / windowSlice.length;
    return {
      dateKey: item.dateKey,
      weightKg: item.weightKg,
      avg7d: Math.round(mean * 10) / 10,
    };
  });
}
