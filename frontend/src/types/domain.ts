export type Language = 'tr' | 'en';
export type Gender = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete';
export type GoalMode = 'recomp' | 'cut' | 'lean_bulk';
export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';
export type UnitSystem = 'metric' | 'imperial';
export type FastingProtocol = 'none' | '14:10' | '16:8' | '18:6' | '20:4';
export type EquipmentType = 'bodyweight' | 'dumbbell' | 'band' | 'kettlebell' | 'pullup_bench' | 'gym';

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'core'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves';

export const ALL_MUSCLE_GROUPS: MuscleGroup[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'core',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
];

export type MovementPattern =
  | 'horizontal_push'
  | 'vertical_push'
  | 'horizontal_pull'
  | 'vertical_pull'
  | 'knee_dominant'
  | 'hip_hinge'
  | 'core_stability'
  | 'core_flexion'
  | 'isolation_arm'
  | 'isolation_shoulder'
  | 'isolation_leg'
  | 'metabolic_hiit'
  | 'cardio_mobility';

export type SvgPoseType =
  | 'push'
  | 'pull'
  | 'squat'
  | 'hinge'
  | 'lunge'
  | 'plank'
  | 'crunch'
  | 'press'
  | 'curl'
  | 'hiit'
  | 'cardio'
  | 'calf';

export interface UserProfile {
  name: string;
  gender: Gender;
  age: number;
  heightCm: number;
  weightKg: number;
  goalWeightKg: number;
  activityLevel: ActivityLevel;
  goalMode: GoalMode;
  experienceLevel: ExperienceLevel;
  weeklyDays: number;
  equipment: EquipmentType[];
  lowImpactOnly: boolean;
  fastingProtocol: FastingProtocol;
  unitSystem: UnitSystem;
  language: Language;
  healthDisclaimerAccepted: boolean;
  onboardingCompleted: boolean;
  activeProgramId?: string;
  updatedAt: string;
}

export interface RecompTargets {
  bmr: number;
  tdee: number;
  trainingDayKcal: number;
  restDayKcal: number;
  proteinG: number;
  trainingCarbsG: number;
  restCarbsG: number;
  fatG: number;
  waterMlTraining: number;
  waterMlRest: number;
  dailySteps: number;
}

export interface ExerciseDef {
  id: string;
  nameTr: string;
  nameEn: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  pattern: MovementPattern;
  equipment: EquipmentType[];
  difficulty: ExperienceLevel;
  isHighImpact: boolean;
  isCompound: boolean;
  isLowerBody: boolean;
  isBodyweight: boolean;
  isTimed?: boolean;
  defaultRepMin: number;
  defaultRepMax: number;
  defaultDurationSec?: number;
  defaultSets: number;
  defaultRestSec: number;
  metValue: number;
  svgPose: SvgPoseType;
  equipmentSwapIds: string[];
  lowImpactAlternativeId?: string;
  instructionsTr: string[];
  instructionsEn: string[];
  mistakesTr: string[];
  mistakesEn: string[];
}

export type SetType = 'warmup' | 'normal' | 'drop' | 'superset' | 'failure';

export interface WorkoutSet {
  id: string;
  type: SetType;
  weightKg: number;
  reps: number;
  durationSec?: number;
  rpe?: number;
  completed: boolean;
}

export interface LoggedExercise {
  exerciseId: string;
  sets: WorkoutSet[];
  notes?: string;
}

export interface WorkoutLog {
  id: string;
  programId?: string;
  dayId?: string;
  title: string;
  mode?: 'strength' | 'hiit' | 'emom' | 'amrap' | 'tabata';
  startedAt: string;
  finishedAt: string;
  durationSec: number;
  estimatedKcal: number;
  totalVolumeKg: number;
  exercises: LoggedExercise[];
  prs?: PrHit[];
}

export interface PrHit {
  exerciseId: string;
  type: 'weight' | 'e1rm' | 'volume';
  previousValue: number;
  newValue: number;
}

export interface OverloadSuggestion {
  action: 'increase_weight' | 'increase_reps' | 'maintain' | 'first_time';
  suggestedWeightKg: number;
  suggestedReps: number;
  reasonTr: string;
  reasonEn: string;
}

export interface MuscleRecoveryStatus {
  muscle: MuscleGroup;
  recoveryPct: number;
  status: 'fatigued' | 'recovering' | 'ready';
  hoursUntilReady: number;
  weeklySets: number;
  lastTrainedAt: string | null;
}

export interface ProgramExerciseSlot {
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  durationSec?: number;
  restSec: number;
  setType?: SetType;
}

export interface ProgramDay {
  id: string;
  dayNumber: number;
  titleTr: string;
  titleEn: string;
  mode: 'strength' | 'hiit' | 'emom' | 'amrap' | 'tabata';
  estMinutes: number;
  exercises: ProgramExerciseSlot[];
}

export interface ProgramDef {
  id: string;
  tier: 'free' | 'pro';
  titleTr: string;
  titleEn: string;
  subtitleTr: string;
  subtitleEn: string;
  daysPerWeek: number;
  durationDays: number;
  focus: 'recomp' | 'fat_loss' | 'hypertrophy' | 'core';
  recommendedEquipment: EquipmentType[];
  days: ProgramDay[];
}

export interface CustomRoutine {
  id: string;
  name: string;
  mode: 'strength' | 'hiit' | 'emom' | 'amrap' | 'tabata';
  exercises: ProgramExerciseSlot[];
  updatedAt: string;
}

export interface FoodItem {
  id: string;
  nameTr: string;
  nameEn: string;
  aliases: string[];
  category: 'protein' | 'carb' | 'fat' | 'dairy' | 'veggie_fruit' | 'turkish_dish' | 'supplement';
  unitLabelTr: string;
  unitLabelEn: string;
  gramsPerUnit: number;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface MealEntryItem {
  name: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface MealLog {
  id: string;
  dateKey: string; // YYYY-MM-DD local
  slot: MealSlot;
  source: 'db' | 'nl_local' | 'ai_photo' | 'ai_text';
  items: MealEntryItem[];
  totalKcal: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  createdAt: string;
}

export interface DailyHabits {
  dateKey: string; // YYYY-MM-DD local
  waterMl: number;
  steps: number;
  updatedAt: string;
}

export interface FastingSession {
  id: string;
  protocol: Exclude<FastingProtocol, 'none'>;
  targetHours: number;
  startedAt: string;
  endedAt?: string;
  completed: boolean;
}

export interface FastingPhaseInfo {
  phase: 'digestion' | 'glucose_balance' | 'fat_burning' | 'deep_fat_burn';
  titleTr: string;
  titleEn: string;
  descTr: string;
  descEn: string;
}

export interface BodyMeasurement {
  id: string;
  dateKey: string; // YYYY-MM-DD
  weightKg: number;
  waistCm?: number;
  neckCm?: number;
  hipCm?: number;
  chestCm?: number;
  armCm?: number;
  bodyFatPct?: number | null;
  createdAt: string;
}

export interface BadgeDef {
  id: string;
  icon: string;
  titleTr: string;
  titleEn: string;
  descTr: string;
  descEn: string;
}

export interface UnlockedBadge extends BadgeDef {
  unlocked: boolean;
  progressText?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  isPro: boolean;
  proExpiryMs: number | null;
  weeklyAiUsed: number;
  weeklyAiLimit: number;
  weeklyAiRemaining: number;
}

export interface CoachContext {
  profile: UserProfile;
  targets: RecompTargets;
  workoutsLast7Days: number;
  avgProtein7d: number;
  avgKcal7d: number;
  weightDelta7dKg: number | null;
  readyMuscles: MuscleGroup[];
  fatiguedMuscles: MuscleGroup[];
}

export interface CoachAdvice {
  headline: string;
  summary: string;
  tips: string[];
  provider: 'local' | 'workers_ai' | 'gemini';
}

export interface SyncDomainEnvelope<T> {
  updatedAt: string;
  data: T;
}

export interface SyncBundle {
  profile?: SyncDomainEnvelope<UserProfile>;
  workouts?: SyncDomainEnvelope<WorkoutLog[]>;
  customRoutines?: SyncDomainEnvelope<CustomRoutine[]>;
  meals?: SyncDomainEnvelope<MealLog[]>;
  habits?: SyncDomainEnvelope<Record<string, DailyHabits>>;
  fasting?: SyncDomainEnvelope<FastingSession[]>;
  measurements?: SyncDomainEnvelope<BodyMeasurement[]>;
}
