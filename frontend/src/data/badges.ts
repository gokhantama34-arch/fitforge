import type {
  BadgeDef,
  BodyMeasurement,
  FastingSession,
  MealLog,
  UnlockedBadge,
  WorkoutLog,
} from '../types/domain';
import { calculateLocalStreak } from '../engines/fasting';

export const BADGES: BadgeDef[] = [
  { id: 'first_workout', icon: '🏋️', titleTr: 'İlk Kıvılcım', titleEn: 'First Spark', descTr: 'İlk antrenmanını tamamla', descEn: 'Complete your first workout' },
  { id: 'workouts_5', icon: '🔥', titleTr: 'Alışkanlık Kurucu', titleEn: 'Habit Builder', descTr: '5 antrenman tamamla', descEn: 'Complete 5 workouts' },
  { id: 'workouts_20', icon: '⚡', titleTr: 'Demir Disiplin', titleEn: 'Iron Discipline', descTr: '20 antrenman tamamla', descEn: 'Complete 20 workouts' },
  { id: 'streak_3', icon: '📅', titleTr: '3 Gün Seri', titleEn: '3-Day Streak', descTr: 'Üst üste 3 gün aktif ol', descEn: 'Stay active 3 days in a row' },
  { id: 'streak_7', icon: '👑', titleTr: 'Haftanın Şampiyonu', titleEn: 'Week Champion', descTr: '7 gün kesintisiz seri yakala', descEn: 'Hit a 7-day streak' },
  { id: 'streak_28', icon: '🏆', titleTr: '28 Gün Dönüşüm', titleEn: '28-Day Transformer', descTr: '28 günlük döngüyü fethet', descEn: 'Conquer a 28-day cycle' },
  { id: 'first_pr', icon: '🚀', titleTr: 'Rekor Kırıcı', titleEn: 'Record Breaker', descTr: 'İlk Kişisel Rekorunu (PR) kır', descEn: 'Hit your first Personal Record' },
  { id: 'volume_10t', icon: '🪨', titleTr: '10 Ton Kulübü', titleEn: '10-Ton Club', descTr: 'Toplam 10.000 kg hacim kaldır', descEn: 'Lift 10,000 kg cumulative volume' },
  { id: 'volume_50t', icon: '🏔️', titleTr: '50 Ton Efsanesi', titleEn: '50-Ton Legend', descTr: 'Toplam 50.000 kg hacim kaldır', descEn: 'Lift 50,000 kg cumulative volume' },
  { id: 'first_meal', icon: '🥗', titleTr: 'Bilinçli Beslenme', titleEn: 'Mindful Fuel', descTr: 'İlk öğününü kaydet', descEn: 'Log your first meal' },
  { id: 'protein_target', icon: '🥩', titleTr: 'Kas Koruyucu', titleEn: 'Muscle Guardian', descTr: 'Günlük protein hedefine ulaş', descEn: 'Hit your daily protein target' },
  { id: 'protein_streak_5', icon: '🧬', titleTr: 'Recomp Ustası', titleEn: 'Recomp Master', descTr: '5 farklı günde protein hedefini tuttur', descEn: 'Hit protein target on 5 days' },
  { id: 'first_fast', icon: '⏳', titleTr: 'İlk Oruç', titleEn: 'First Fast', descTr: 'İlk aralıklı oruç seansını tamamla', descEn: 'Complete your first fasting window' },
  { id: 'fast_16h', icon: '🌙', titleTr: '16:8 Ustası', titleEn: '16:8 Master', descTr: 'En az 16 saatlik bir oruç tamamla', descEn: 'Complete a 16h+ fast' },
  { id: 'hydration_hero', icon: '💧', titleTr: 'Su Kahramanı', titleEn: 'Hydration Hero', descTr: 'Günlük su hedefine ulaş', descEn: 'Hit your daily water target' },
  { id: 'body_tracker', icon: '📏', titleTr: 'Veri Odaklı', titleEn: 'Data Driven', descTr: 'En az 3 vücut ölçümü kaydet', descEn: 'Log at least 3 body measurements' },
];

export interface BadgeEvalInput {
  workouts: WorkoutLog[];
  meals: MealLog[];
  fasting: FastingSession[];
  measurements: BodyMeasurement[];
  proteinTargetG: number;
  maxWaterMlLogged: number;
  waterTargetMl: number;
}

export function evaluateBadges(input: BadgeEvalInput): UnlockedBadge[] {
  const totalWorkouts = input.workouts.length;
  const totalVolume = input.workouts.reduce((sum, w) => sum + (w.totalVolumeKg || 0), 0);
  const prCount = input.workouts.reduce((sum, w) => sum + (w.prs?.length || 0), 0);
  const activityDates = [
    ...input.workouts.map((w) => w.finishedAt || w.startedAt),
    ...input.meals.map((m) => m.createdAt),
  ];
  const streak = calculateLocalStreak(activityDates);

  const proteinByDay = new Map<string, number>();
  for (const m of input.meals) {
    proteinByDay.set(m.dateKey, (proteinByDay.get(m.dateKey) ?? 0) + m.totalProtein);
  }
  let proteinHitDays = 0;
  for (const p of proteinByDay.values()) {
    if (p >= input.proteinTargetG * 0.92) proteinHitDays += 1;
  }

  const completedFasts = input.fasting.filter((f) => f.completed);
  const has16hFast = completedFasts.some((f) => f.targetHours >= 16);

  const checks: Record<string, boolean> = {
    first_workout: totalWorkouts >= 1,
    workouts_5: totalWorkouts >= 5,
    workouts_20: totalWorkouts >= 20,
    streak_3: streak >= 3,
    streak_7: streak >= 7,
    streak_28: streak >= 28,
    first_pr: prCount >= 1,
    volume_10t: totalVolume >= 10_000,
    volume_50t: totalVolume >= 50_000,
    first_meal: input.meals.length >= 1,
    protein_target: proteinHitDays >= 1,
    protein_streak_5: proteinHitDays >= 5,
    first_fast: completedFasts.length >= 1,
    fast_16h: has16hFast,
    hydration_hero: input.maxWaterMlLogged >= input.waterTargetMl,
    body_tracker: input.measurements.length >= 3,
  };

  return BADGES.map((b) => ({
    ...b,
    unlocked: Boolean(checks[b.id]),
  }));
}
