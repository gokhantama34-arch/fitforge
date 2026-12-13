import { describe, it, expect } from 'vitest';
import { calculateRecompTargets, calculateNavyBodyFat } from '../recomp';
import { calculateEpley1RM, suggestNextTarget, detectPersonalRecords } from '../overload';
import { calculateMuscleRecovery } from '../recovery';
import { getFastingPhase, calculateLocalStreak } from '../fasting';
import { parseNaturalLanguageMeal, generateLocalCoachAdvice } from '../localNutritionAndCoach';
import type { ExerciseDef, FoodItem, UserProfile, WorkoutLog } from '../../types/domain';

const sampleProfile: UserProfile = {
  name: 'Gökhan',
  gender: 'male',
  age: 30,
  heightCm: 178,
  weightKg: 80,
  goalWeightKg: 76,
  activityLevel: 'moderate',
  goalMode: 'recomp',
  experienceLevel: 'intermediate',
  weeklyDays: 4,
  equipment: ['bodyweight', 'dumbbell', 'gym'],
  lowImpactOnly: false,
  fastingProtocol: '16:8',
  unitSystem: 'metric',
  language: 'tr',
  healthDisclaimerAccepted: true,
  onboardingCompleted: true,
  updatedAt: '2026-12-13T10:00:00.000Z',
};

const sampleBench: ExerciseDef = {
  id: 'barbell_bench_press',
  nameTr: 'Barbell Bench Press',
  nameEn: 'Barbell Bench Press',
  primaryMuscle: 'chest',
  secondaryMuscles: ['triceps', 'shoulders'],
  pattern: 'horizontal_push',
  equipment: ['gym'],
  difficulty: 'intermediate',
  isHighImpact: false,
  isCompound: true,
  isLowerBody: false,
  isBodyweight: false,
  defaultRepMin: 8,
  defaultRepMax: 12,
  defaultSets: 3,
  defaultRestSec: 90,
  metValue: 5.5,
  svgPose: 'push',
  equipmentSwapIds: ['dumbbell_bench_press', 'push_up'],
  instructionsTr: ['Sırtını sehpaya sabitle', 'Barı göğüs ortasına indir ve it'],
  instructionsEn: ['Plant feet and arch slightly', 'Lower bar to mid-chest and press'],
  mistakesTr: ['Dirsekleri 90 derece açmak'],
  mistakesEn: ['Flaring elbows to 90 degrees'],
};

const sampleFoods: FoodItem[] = [
  {
    id: 'egg',
    nameTr: 'Haşlanmış Yumurta',
    nameEn: 'Boiled Egg',
    aliases: ['yumurta', 'haşlanmış yumurta', 'egg', 'eggs'],
    category: 'protein',
    unitLabelTr: 'adet',
    unitLabelEn: 'piece',
    gramsPerUnit: 55,
    kcalPer100g: 145,
    proteinPer100g: 12.6,
    carbsPer100g: 1.1,
    fatPer100g: 9.8,
  },
  {
    id: 'oats',
    nameTr: 'Yulaf Ezmesi',
    nameEn: 'Rolled Oats',
    aliases: ['yulaf', 'yulaf ezmesi', 'oats', 'oatmeal'],
    category: 'carb',
    unitLabelTr: 'yemek kaşığı',
    unitLabelEn: 'tbsp',
    gramsPerUnit: 12,
    kcalPer100g: 379,
    proteinPer100g: 13.2,
    carbsPer100g: 67.7,
    fatPer100g: 6.5,
  },
];

describe('Recomp Scientific Engine', () => {
  it('computes Mifflin-St Jeor BMR/TDEE, training/rest cycling, protein, water & steps for standard recomp male', () => {
    const t = calculateRecompTargets(sampleProfile);
    // BMR = 10*80 + 6.25*178 - 5*30 + 5 = 800 + 1112.5 - 150 + 5 = 1767.5 -> 1768
    expect(t.bmr).toBe(1768);
    expect(t.tdee).toBe(Math.round(1767.5 * 1.55));
    expect(t.trainingDayKcal).toBe(t.tdee - 150);
    expect(t.restDayKcal).toBe(t.tdee - 350);
    expect(t.proteinG).toBeGreaterThanOrEqual(144);
    expect(t.proteinG).toBeLessThanOrEqual(176);
    expect(t.waterMlRest).toBe(80 * 35);
    expect(t.waterMlTraining).toBe(80 * 35 + 500);
    expect(t.dailySteps).toBeGreaterThanOrEqual(7500);
  });

  it('Review Focus #1: caps protein via adjusted body weight (<=240g) for 140kg user and enforces calorie safety floors', () => {
    const heavyUser: UserProfile = {
      ...sampleProfile,
      weightKg: 140,
      goalWeightKg: 75,
      activityLevel: 'sedentary',
      goalMode: 'cut',
    };
    const heavyTargets = calculateRecompTargets(heavyUser);
    expect(heavyTargets.proteinG).toBeLessThanOrEqual(240);
    expect(heavyTargets.proteinG).toBeGreaterThanOrEqual(120);

    const smallFemaleCut: UserProfile = {
      ...sampleProfile,
      gender: 'female',
      age: 35,
      heightCm: 155,
      weightKg: 48,
      goalWeightKg: 45,
      activityLevel: 'sedentary',
      goalMode: 'cut',
    };
    const femaleTargets = calculateRecompTargets(smallFemaleCut);
    expect(femaleTargets.trainingDayKcal).toBeGreaterThanOrEqual(1200);
    expect(femaleTargets.restDayKcal).toBeGreaterThanOrEqual(1200);

    const smallMaleCut: UserProfile = {
      ...sampleProfile,
      gender: 'male',
      age: 50,
      heightCm: 162,
      weightKg: 55,
      goalWeightKg: 52,
      activityLevel: 'sedentary',
      goalMode: 'cut',
    };
    const maleTargets = calculateRecompTargets(smallMaleCut);
    expect(maleTargets.restDayKcal).toBeGreaterThanOrEqual(1500);
  });

  it('calculates US Navy body fat % for male and female', () => {
    const maleBf = calculateNavyBodyFat('male', 178, 86, 39);
    expect(maleBf).not.toBeNull();
    expect(maleBf!).toBeGreaterThan(12);
    expect(maleBf!).toBeLessThan(22);

    const femaleBf = calculateNavyBodyFat('female', 165, 72, 33, 96);
    expect(femaleBf).not.toBeNull();
    expect(femaleBf!).toBeGreaterThan(20);
    expect(femaleBf!).toBeLessThan(35);
  });
});

describe('Progressive Overload & PR Engine', () => {
  it('computes Epley 1RM accurately', () => {
    expect(calculateEpley1RM(100, 5)).toBe(116.7);
    expect(calculateEpley1RM(100, 1)).toBe(100);
    expect(calculateEpley1RM(0, 10)).toBe(0);
  });

  it('recommends +2.5kg upper body jump when all working sets hit top rep range with avg RPE <= 8.5', () => {
    const suggestion = suggestNextTarget(
      sampleBench,
      [
        { id: '1', type: 'warmup', weightKg: 40, reps: 10, completed: true, rpe: 5 },
        { id: '2', type: 'normal', weightKg: 70, reps: 12, completed: true, rpe: 8 },
        { id: '3', type: 'normal', weightKg: 70, reps: 12, completed: true, rpe: 8.5 },
        { id: '4', type: 'normal', weightKg: 70, reps: 12, completed: true, rpe: 8.5 },
      ],
      8,
      12
    );
    expect(suggestion.action).toBe('increase_weight');
    expect(suggestion.suggestedWeightKg).toBe(72.5);
    expect(suggestion.suggestedReps).toBe(8);
  });

  it('recommends +1 rep when top rep range is not yet reached across all sets', () => {
    const suggestion = suggestNextTarget(
      sampleBench,
      [
        { id: '1', type: 'normal', weightKg: 70, reps: 10, completed: true, rpe: 8 },
        { id: '2', type: 'normal', weightKg: 70, reps: 9, completed: true, rpe: 8.5 },
      ],
      8,
      12
    );
    expect(suggestion.action).toBe('increase_reps');
    expect(suggestion.suggestedWeightKg).toBe(70);
    expect(suggestion.suggestedReps).toBe(11);
  });

  it('detects new max weight and 1RM personal records', () => {
    const oldLog: WorkoutLog = {
      id: 'w1',
      title: 'Push',
      startedAt: '2026-12-10T10:00:00Z',
      finishedAt: '2026-12-10T10:45:00Z',
      durationSec: 2700,
      estimatedKcal: 260,
      totalVolumeKg: 2100,
      exercises: [
        {
          exerciseId: 'barbell_bench_press',
          sets: [{ id: 's1', type: 'normal', weightKg: 70, reps: 10, completed: true, rpe: 8 }],
        },
      ],
    };
    const newLog: WorkoutLog = {
      ...oldLog,
      id: 'w2',
      startedAt: '2026-12-13T10:00:00Z',
      finishedAt: '2026-12-13T10:45:00Z',
      exercises: [
        {
          exerciseId: 'barbell_bench_press',
          sets: [{ id: 's2', type: 'normal', weightKg: 75, reps: 10, completed: true, rpe: 8.5 }],
        },
      ],
    };
    const prs = detectPersonalRecords([oldLog], newLog);
    expect(prs.length).toBeGreaterThanOrEqual(1);
    expect(prs.some((p) => p.type === 'weight' && p.newValue === 75)).toBe(true);
    expect(prs.some((p) => p.type === 'e1rm')).toBe(true);
  });
});

describe('Muscle Recovery & Fasting/Streak Engine', () => {
  it('Review Focus #2: clamps muscle recovery cleanly to [0, 100] across 0h..500h with no NaN', () => {
    const logTime = Date.parse('2026-12-13T10:00:00Z');
    const log: WorkoutLog = {
      id: 'w1',
      title: 'Heavy Chest',
      startedAt: '2026-12-13T09:00:00Z',
      finishedAt: '2026-12-13T10:00:00Z',
      durationSec: 3600,
      estimatedKcal: 320,
      totalVolumeKg: 5000,
      exercises: [
        {
          exerciseId: 'barbell_bench_press',
          sets: Array.from({ length: 12 }, (_, idx) => ({
            id: `s${idx}`,
            type: 'normal' as const,
            weightKg: 80,
            reps: 10,
            completed: true,
            rpe: 9.5,
          })),
        },
      ],
    };

    const atZero = calculateMuscleRecovery([log], { barbell_bench_press: sampleBench }, logTime);
    expect(atZero.chest.recoveryPct).toBeGreaterThanOrEqual(0);
    expect(atZero.chest.recoveryPct).toBeLessThanOrEqual(40);
    expect(atZero.chest.status).toBe('fatigued');
    expect(Number.isNaN(atZero.chest.recoveryPct)).toBe(false);

    const at36h = calculateMuscleRecovery([log], { barbell_bench_press: sampleBench }, logTime + 36 * 3600_000);
    expect(at36h.chest.recoveryPct).toBeGreaterThan(atZero.chest.recoveryPct);
    expect(at36h.chest.recoveryPct).toBeLessThan(100);

    const at500h = calculateMuscleRecovery([log], { barbell_bench_press: sampleBench }, logTime + 500 * 3600_000);
    expect(at500h.chest.recoveryPct).toBe(100);
    expect(at500h.chest.status).toBe('ready');
  });

  it('Review Focus #2: counts consecutive local calendar days across midnight (23:55 and 00:10) as streak 2', () => {
    const day1 = new Date(2026, 11, 12, 23, 55, 0).toISOString();
    const day2 = new Date(2026, 11, 13, 0, 10, 0).toISOString();
    const now = new Date(2026, 11, 13, 12, 0, 0);
    expect(calculateLocalStreak([day1, day2], now)).toBe(2);
  });

  it('classifies all 4 intermittent fasting metabolic phases', () => {
    expect(getFastingPhase(2).phase).toBe('digestion');
    expect(getFastingPhase(8).phase).toBe('glucose_balance');
    expect(getFastingPhase(14).phase).toBe('fat_burning');
    expect(getFastingPhase(17.5).phase).toBe('deep_fat_burn');
  });
});

describe('Local Natural Language Nutrition & Coach Engine', () => {
  it('parses Turkish natural language meals into itemized macro sums', () => {
    const parsed = parseNaturalLanguageMeal('2 yumurta, 100g yulaf', sampleFoods);
    expect(parsed.items.length).toBe(2);
    expect(parsed.totals.kcal).toBeGreaterThan(500);
    expect(parsed.totals.protein).toBeGreaterThan(25);
  });

  it('generates actionable deterministic recomp coach advice', () => {
    const advice = generateLocalCoachAdvice(
      {
        profile: sampleProfile,
        targets: calculateRecompTargets(sampleProfile),
        workoutsLast7Days: 3,
        avgProtein7d: 110,
        avgKcal7d: 2100,
        weightDelta7dKg: -0.4,
        readyMuscles: ['chest', 'back'],
        fatiguedMuscles: ['quads'],
      },
      'Bugün ne yapmalıyım?',
      'tr'
    );
    expect(advice.headline.length).toBeGreaterThan(5);
    expect(advice.tips.length).toBeGreaterThanOrEqual(2);
    expect(advice.tips.some((tip) => tip.toLowerCase().includes('protein'))).toBe(true);
  });
});
