import type {
  EquipmentType,
  ProgramDay,
  ProgramDef,
  ProgramExerciseSlot,
} from '../types/domain';
import { EXERCISES, EXERCISES_BY_ID } from './exercises';

export const PROGRAMS: ProgramDef[] = [
  {
    id: 'home_fat_loss_28',
    tier: 'free',
    titleTr: '28 Gün Evde Yağ Yakımı & Sıkılaşma',
    titleEn: '28-Day Home Fat Loss & Tone',
    subtitleTr: 'Ekipmansız · Diz dostu mod destekli · Kademeli HIIT + kas koruma',
    subtitleEn: 'No equipment · Low-impact ready · Progressive HIIT + lean tone',
    daysPerWeek: 4,
    durationDays: 28,
    focus: 'fat_loss',
    recommendedEquipment: ['bodyweight'],
    days: [
      {
        id: 'hfl_d1',
        dayNumber: 1,
        titleTr: 'Gün 1: Tam Vücut Metabolik Başlangıç',
        titleEn: 'Day 1: Full-Body Metabolic Kickstart',
        mode: 'hiit',
        estMinutes: 22,
        exercises: [
          { exerciseId: 'inchworm_walkout', sets: 2, repMin: 8, repMax: 10, durationSec: 40, restSec: 20 },
          { exerciseId: 'bodyweight_squat', sets: 3, repMin: 14, repMax: 18, restSec: 45 },
          { exerciseId: 'push_up', sets: 3, repMin: 8, repMax: 14, restSec: 45 },
          { exerciseId: 'jumping_jack', sets: 3, repMin: 25, repMax: 35, durationSec: 40, restSec: 20 },
          { exerciseId: 'mountain_climber', sets: 3, repMin: 20, repMax: 30, durationSec: 35, restSec: 25 },
          { exerciseId: 'plank', sets: 3, repMin: 1, repMax: 1, durationSec: 45, restSec: 30 },
        ],
      },
      {
        id: 'hfl_d2',
        dayNumber: 2,
        titleTr: 'Gün 2: Alt Vücut & Kalça Yağ Yakımı',
        titleEn: 'Day 2: Lower Body & Glute Burn',
        mode: 'hiit',
        estMinutes: 24,
        exercises: [
          { exerciseId: 'tempo_squat', sets: 3, repMin: 12, repMax: 16, restSec: 45 },
          { exerciseId: 'reverse_lunge', sets: 3, repMin: 10, repMax: 14, restSec: 45 },
          { exerciseId: 'glute_bridge', sets: 3, repMin: 15, repMax: 20, restSec: 45 },
          { exerciseId: 'jump_squat', sets: 3, repMin: 10, repMax: 14, durationSec: 30, restSec: 30 },
          { exerciseId: 'skater_hop', sets: 3, repMin: 16, repMax: 24, durationSec: 35, restSec: 25 },
          { exerciseId: 'standing_calf_raise', sets: 3, repMin: 18, repMax: 25, restSec: 35 },
        ],
      },
      {
        id: 'hfl_d3',
        dayNumber: 3,
        titleTr: 'Gün 3: Üst Vücut Sıkılaşma & Kardiyo',
        titleEn: 'Day 3: Upper Body Tone & Cardio',
        mode: 'hiit',
        estMinutes: 22,
        exercises: [
          { exerciseId: 'incline_push_up', sets: 3, repMin: 10, repMax: 16, restSec: 45 },
          { exerciseId: 'superman_pull', sets: 3, repMin: 12, repMax: 18, restSec: 45 },
          { exerciseId: 'pike_push_up', sets: 3, repMin: 6, repMax: 12, restSec: 60 },
          { exerciseId: 'bench_dip', sets: 3, repMin: 10, repMax: 15, restSec: 45 },
          { exerciseId: 'shadow_boxing', sets: 3, repMin: 1, repMax: 1, durationSec: 45, restSec: 20 },
          { exerciseId: 'plank_shoulder_tap', sets: 3, repMin: 14, repMax: 20, durationSec: 40, restSec: 30 },
        ],
      },
      {
        id: 'hfl_d4',
        dayNumber: 4,
        titleTr: 'Gün 4: Tabata Bitirici & Core',
        titleEn: 'Day 4: Tabata Finisher & Core',
        mode: 'tabata',
        estMinutes: 20,
        exercises: [
          { exerciseId: 'burpee', sets: 3, repMin: 8, repMax: 12, durationSec: 30, restSec: 30 },
          { exerciseId: 'high_knees', sets: 3, repMin: 30, repMax: 45, durationSec: 35, restSec: 25 },
          { exerciseId: 'bicycle_crunch', sets: 3, repMin: 16, repMax: 24, restSec: 35 },
          { exerciseId: 'dead_bug', sets: 3, repMin: 12, repMax: 16, restSec: 35 },
          { exerciseId: 'side_plank', sets: 2, repMin: 1, repMax: 1, durationSec: 35, restSec: 30 },
        ],
      },
    ],
  },
  {
    id: 'home_dumbbell_recomp_28',
    tier: 'free',
    titleTr: '28 Gün Evde Dambıl Body Recomp',
    titleEn: '28-Day Home Dumbbell Recomp',
    subtitleTr: 'Sadece 1 çift dambıl ile yağ yakarken gerçek kas kütlesi inşa et',
    subtitleEn: 'Build real muscle while dropping fat using just dumbbells',
    daysPerWeek: 4,
    durationDays: 28,
    focus: 'recomp',
    recommendedEquipment: ['bodyweight', 'dumbbell'],
    days: [
      {
        id: 'hdr_d1',
        dayNumber: 1,
        titleTr: 'Gün 1: Üst Vücut İtiş & Çekiş A',
        titleEn: 'Day 1: Upper Push & Pull A',
        mode: 'strength',
        estMinutes: 35,
        exercises: [
          { exerciseId: 'dumbbell_floor_press', sets: 4, repMin: 8, repMax: 12, restSec: 75 },
          { exerciseId: 'dumbbell_row', sets: 4, repMin: 8, repMax: 12, restSec: 75 },
          { exerciseId: 'dumbbell_shoulder_press', sets: 3, repMin: 8, repMax: 12, restSec: 75 },
          { exerciseId: 'dumbbell_lateral_raise', sets: 3, repMin: 12, repMax: 16, restSec: 60 },
          { exerciseId: 'dumbbell_bicep_curl', sets: 3, repMin: 10, repMax: 14, restSec: 60 },
          { exerciseId: 'dumbbell_overhead_tricep', sets: 3, repMin: 10, repMax: 14, restSec: 60 },
        ],
      },
      {
        id: 'hdr_d2',
        dayNumber: 2,
        titleTr: 'Gün 2: Alt Vücut Güç & Metabolik',
        titleEn: 'Day 2: Lower Power & Metabolic',
        mode: 'strength',
        estMinutes: 35,
        exercises: [
          { exerciseId: 'goblet_squat', sets: 4, repMin: 8, repMax: 12, restSec: 90 },
          { exerciseId: 'romanian_deadlift', sets: 4, repMin: 8, repMax: 12, restSec: 90 },
          { exerciseId: 'reverse_lunge', sets: 3, repMin: 10, repMax: 14, restSec: 75 },
          { exerciseId: 'glute_bridge', sets: 3, repMin: 12, repMax: 18, restSec: 60 },
          { exerciseId: 'standing_calf_raise', sets: 3, repMin: 15, repMax: 22, restSec: 45 },
          { exerciseId: 'plank', sets: 3, repMin: 1, repMax: 1, durationSec: 45, restSec: 45 },
        ],
      },
      {
        id: 'hdr_d3',
        dayNumber: 3,
        titleTr: 'Gün 3: Üst Vücut Hipertrofi B',
        titleEn: 'Day 3: Upper Hypertrophy B',
        mode: 'strength',
        estMinutes: 35,
        exercises: [
          { exerciseId: 'incline_dumbbell_press', sets: 4, repMin: 8, repMax: 12, restSec: 75 },
          { exerciseId: 'dumbbell_row', sets: 4, repMin: 10, repMax: 14, restSec: 75 },
          { exerciseId: 'dumbbell_fly', sets: 3, repMin: 12, repMax: 15, restSec: 60 },
          { exerciseId: 'dumbbell_rear_delt_fly', sets: 3, repMin: 12, repMax: 18, restSec: 60 },
          { exerciseId: 'hammer_curl', sets: 3, repMin: 10, repMax: 14, restSec: 60 },
          { exerciseId: 'farmer_carry', sets: 3, repMin: 1, repMax: 1, durationSec: 40, restSec: 60 },
        ],
      },
      {
        id: 'hdr_d4',
        dayNumber: 4,
        titleTr: 'Gün 4: Tam Vücut Yağ Yakım Kompleksi',
        titleEn: 'Day 4: Full-Body Fat-Burn Complex',
        mode: 'emom',
        estMinutes: 28,
        exercises: [
          { exerciseId: 'dumbbell_thruster', sets: 4, repMin: 10, repMax: 14, restSec: 60 },
          { exerciseId: 'kettlebell_swing', sets: 4, repMin: 15, repMax: 20, restSec: 60 },
          { exerciseId: 'bulgarian_split_squat', sets: 3, repMin: 8, repMax: 12, restSec: 75 },
          { exerciseId: 'push_up', sets: 3, repMin: 10, repMax: 16, restSec: 45 },
          { exerciseId: 'russian_twist', sets: 3, repMin: 18, repMax: 24, restSec: 45 },
        ],
      },
    ],
  },
  {
    id: 'core_plank_metabolic_28',
    tier: 'free',
    titleTr: '28 Gün Core, Plank & Metabolik Bitirici',
    titleEn: '28-Day Core, Plank & Metabolic Finisher',
    subtitleTr: 'Günde 15 dk · Bel dostu sıkı merkez bölge + yüksek kalori yakımı',
    subtitleEn: '15 min/day · Spine-safe core strength + rapid calorie burn',
    daysPerWeek: 4,
    durationDays: 28,
    focus: 'core',
    recommendedEquipment: ['bodyweight'],
    days: [
      {
        id: 'cpm_d1',
        dayNumber: 1,
        titleTr: 'Gün 1: Temel Plank & Anti-Rotasyon',
        titleEn: 'Day 1: Core Plank & Anti-Rotation',
        mode: 'hiit',
        estMinutes: 14,
        exercises: [
          { exerciseId: 'plank', sets: 3, repMin: 1, repMax: 1, durationSec: 45, restSec: 30 },
          { exerciseId: 'dead_bug', sets: 3, repMin: 12, repMax: 16, restSec: 30 },
          { exerciseId: 'plank_shoulder_tap', sets: 3, repMin: 14, repMax: 20, durationSec: 40, restSec: 30 },
          { exerciseId: 'bird_dog', sets: 3, repMin: 12, repMax: 16, restSec: 30 },
        ],
      },
      {
        id: 'cpm_d2',
        dayNumber: 2,
        titleTr: 'Gün 2: Alt Karın & Oblique Akışı',
        titleEn: 'Day 2: Lower Abs & Obliques Flow',
        mode: 'hiit',
        estMinutes: 15,
        exercises: [
          { exerciseId: 'lying_leg_raise', sets: 3, repMin: 10, repMax: 15, restSec: 35 },
          { exerciseId: 'bicycle_crunch', sets: 3, repMin: 18, repMax: 24, restSec: 35 },
          { exerciseId: 'side_plank', sets: 3, repMin: 1, repMax: 1, durationSec: 35, restSec: 30 },
          { exerciseId: 'russian_twist', sets: 3, repMin: 18, repMax: 24, restSec: 35 },
        ],
      },
      {
        id: 'cpm_d3',
        dayNumber: 3,
        titleTr: 'Gün 3: Metabolik Core & Nabız',
        titleEn: 'Day 3: Metabolic Core & Pulse',
        mode: 'amrap',
        estMinutes: 16,
        exercises: [
          { exerciseId: 'slow_mountain_climber', sets: 3, repMin: 16, repMax: 22, durationSec: 40, restSec: 25 },
          { exerciseId: 'hollow_body_hold', sets: 3, repMin: 1, repMax: 1, durationSec: 30, restSec: 35 },
          { exerciseId: 'step_jack', sets: 3, repMin: 25, repMax: 35, durationSec: 45, restSec: 20 },
          { exerciseId: 'shadow_boxing', sets: 3, repMin: 1, repMax: 1, durationSec: 45, restSec: 20 },
        ],
      },
    ],
  },
  {
    id: 'hybrid_fullbody_hiit_28',
    tier: 'free',
    titleTr: 'Hibrit Tam Vücut + HIIT (3 Gün)',
    titleEn: 'Hybrid Full-Body + HIIT (3 Days)',
    subtitleTr: 'Yoğun çalışanlar için haftada 3 gün kas + yağ yakımı dengesi',
    subtitleEn: '3 days/week muscle & fat-loss balance for busy schedules',
    daysPerWeek: 3,
    durationDays: 28,
    focus: 'recomp',
    recommendedEquipment: ['bodyweight', 'dumbbell', 'gym'],
    days: [
      {
        id: 'hfb_d1',
        dayNumber: 1,
        titleTr: 'Gün 1: Tam Vücut Kuvvet A + Bitirici',
        titleEn: 'Day 1: Full-Body Strength A + Finisher',
        mode: 'strength',
        estMinutes: 40,
        exercises: [
          { exerciseId: 'goblet_squat', sets: 4, repMin: 8, repMax: 12, restSec: 90 },
          { exerciseId: 'dumbbell_bench_press', sets: 4, repMin: 8, repMax: 12, restSec: 90 },
          { exerciseId: 'dumbbell_row', sets: 4, repMin: 8, repMax: 12, restSec: 75 },
          { exerciseId: 'dumbbell_lateral_raise', sets: 3, repMin: 12, repMax: 16, restSec: 60 },
          { exerciseId: 'low_impact_burpee', sets: 3, repMin: 10, repMax: 14, durationSec: 40, restSec: 30 },
        ],
      },
      {
        id: 'hfb_d2',
        dayNumber: 2,
        titleTr: 'Gün 2: Tam Vücut Arka Zincir B + Core',
        titleEn: 'Day 2: Full-Body Posterior B + Core',
        mode: 'strength',
        estMinutes: 40,
        exercises: [
          { exerciseId: 'romanian_deadlift', sets: 4, repMin: 8, repMax: 12, restSec: 90 },
          { exerciseId: 'dumbbell_shoulder_press', sets: 4, repMin: 8, repMax: 12, restSec: 75 },
          { exerciseId: 'reverse_lunge', sets: 3, repMin: 10, repMax: 14, restSec: 75 },
          { exerciseId: 'dumbbell_bicep_curl', sets: 3, repMin: 10, repMax: 14, restSec: 60 },
          { exerciseId: 'plank', sets: 3, repMin: 1, repMax: 1, durationSec: 50, restSec: 40 },
        ],
      },
      {
        id: 'hfb_d3',
        dayNumber: 3,
        titleTr: 'Gün 3: Tam Vücut Hipertrofi C + Zone 2',
        titleEn: 'Day 3: Full-Body Hypertrophy C + Zone 2',
        mode: 'strength',
        estMinutes: 42,
        exercises: [
          { exerciseId: 'bulgarian_split_squat', sets: 3, repMin: 8, repMax: 12, restSec: 90 },
          { exerciseId: 'incline_dumbbell_press', sets: 3, repMin: 8, repMax: 12, restSec: 75 },
          { exerciseId: 'superman_pull', sets: 3, repMin: 12, repMax: 18, restSec: 60 },
          { exerciseId: 'dumbbell_overhead_tricep', sets: 3, repMin: 10, repMax: 14, restSec: 60 },
          { exerciseId: 'incline_walk_cardio', sets: 1, repMin: 1, repMax: 1, durationSec: 600, restSec: 0 },
        ],
      },
    ],
  },
  {
    id: 'salon_ppl_recomp',
    tier: 'pro',
    titleTr: 'Salon Push / Pull / Legs (PPL) Recomp',
    titleEn: 'Gym Push / Pull / Legs Recomp',
    subtitleTr: 'Pro · Haftada 6 gün yüksek hacimli hipertrofi + yağ yakım kardiyosu',
    subtitleEn: 'Pro · High-volume 6-day hypertrophy + fat-loss conditioning',
    daysPerWeek: 6,
    durationDays: 28,
    focus: 'hypertrophy',
    recommendedEquipment: ['gym', 'dumbbell'],
    days: [
      {
        id: 'ppl_push',
        dayNumber: 1,
        titleTr: 'Push (Göğüs · Omuz · Triceps)',
        titleEn: 'Push (Chest · Shoulders · Triceps)',
        mode: 'strength',
        estMinutes: 50,
        exercises: [
          { exerciseId: 'barbell_bench_press', sets: 4, repMin: 6, repMax: 10, restSec: 120 },
          { exerciseId: 'incline_dumbbell_press', sets: 3, repMin: 8, repMax: 12, restSec: 90 },
          { exerciseId: 'overhead_barbell_press', sets: 3, repMin: 6, repMax: 10, restSec: 105 },
          { exerciseId: 'cable_chest_fly', sets: 3, repMin: 12, repMax: 15, restSec: 60 },
          { exerciseId: 'dumbbell_lateral_raise', sets: 4, repMin: 12, repMax: 18, restSec: 60, setType: 'drop' },
          { exerciseId: 'cable_tricep_pushdown', sets: 3, repMin: 10, repMax: 15, restSec: 60 },
        ],
      },
      {
        id: 'ppl_pull',
        dayNumber: 2,
        titleTr: 'Pull (Sırt · Arka Omuz · Biceps)',
        titleEn: 'Pull (Back · Rear Delts · Biceps)',
        mode: 'strength',
        estMinutes: 50,
        exercises: [
          { exerciseId: 'pull_up', sets: 4, repMin: 6, repMax: 10, restSec: 120 },
          { exerciseId: 'barbell_row', sets: 4, repMin: 6, repMax: 10, restSec: 105 },
          { exerciseId: 'seated_cable_row', sets: 3, repMin: 10, repMax: 12, restSec: 75 },
          { exerciseId: 'face_pull', sets: 3, repMin: 15, repMax: 20, restSec: 60 },
          { exerciseId: 'barbell_curl', sets: 3, repMin: 8, repMax: 12, restSec: 60 },
          { exerciseId: 'hammer_curl', sets: 3, repMin: 10, repMax: 14, restSec: 60 },
        ],
      },
      {
        id: 'ppl_legs',
        dayNumber: 3,
        titleTr: 'Legs (Bacak · Kalça · Core)',
        titleEn: 'Legs (Quads · Glutes · Core)',
        mode: 'strength',
        estMinutes: 52,
        exercises: [
          { exerciseId: 'barbell_squat', sets: 4, repMin: 6, repMax: 10, restSec: 150 },
          { exerciseId: 'romanian_deadlift', sets: 4, repMin: 8, repMax: 12, restSec: 120 },
          { exerciseId: 'leg_press', sets: 3, repMin: 10, repMax: 12, restSec: 90 },
          { exerciseId: 'leg_curl', sets: 3, repMin: 10, repMax: 15, restSec: 60 },
          { exerciseId: 'standing_calf_raise', sets: 4, repMin: 15, repMax: 20, restSec: 45 },
          { exerciseId: 'hanging_knee_raise', sets: 3, repMin: 12, repMax: 15, restSec: 60 },
        ],
      },
    ],
  },
  {
    id: 'salon_upper_lower_hypertrophy',
    tier: 'pro',
    titleTr: 'Salon Upper / Lower Güç & Hipertrofi',
    titleEn: 'Gym Upper / Lower Strength & Hypertrophy',
    subtitleTr: 'Pro · Haftada 4 gün bilimsel çift sıklık + maksimum kas iyileşmesi',
    subtitleEn: 'Pro · Science-backed 4-day 2x/week frequency & optimal recovery',
    daysPerWeek: 4,
    durationDays: 28,
    focus: 'hypertrophy',
    recommendedEquipment: ['gym', 'dumbbell'],
    days: [
      {
        id: 'ul_upper_a',
        dayNumber: 1,
        titleTr: 'Upper A (Kuvvet Odaklı)',
        titleEn: 'Upper A (Strength Focus)',
        mode: 'strength',
        estMinutes: 48,
        exercises: [
          { exerciseId: 'barbell_bench_press', sets: 4, repMin: 6, repMax: 8, restSec: 120 },
          { exerciseId: 'barbell_row', sets: 4, repMin: 6, repMax: 8, restSec: 120 },
          { exerciseId: 'dumbbell_shoulder_press', sets: 3, repMin: 8, repMax: 12, restSec: 90 },
          { exerciseId: 'lat_pulldown', sets: 3, repMin: 8, repMax: 12, restSec: 90 },
          { exerciseId: 'dumbbell_bicep_curl', sets: 3, repMin: 10, repMax: 14, restSec: 60 },
          { exerciseId: 'cable_tricep_pushdown', sets: 3, repMin: 10, repMax: 14, restSec: 60 },
        ],
      },
      {
        id: 'ul_lower_a',
        dayNumber: 2,
        titleTr: 'Lower A (Quad & Kalça)',
        titleEn: 'Lower A (Quad & Glutes)',
        mode: 'strength',
        estMinutes: 48,
        exercises: [
          { exerciseId: 'barbell_squat', sets: 4, repMin: 6, repMax: 8, restSec: 150 },
          { exerciseId: 'hip_thrust', sets: 4, repMin: 8, repMax: 12, restSec: 105 },
          { exerciseId: 'leg_extension', sets: 3, repMin: 12, repMax: 15, restSec: 60 },
          { exerciseId: 'leg_curl', sets: 3, repMin: 10, repMax: 15, restSec: 60 },
          { exerciseId: 'standing_calf_raise', sets: 4, repMin: 15, repMax: 20, restSec: 45 },
          { exerciseId: 'plank', sets: 3, repMin: 1, repMax: 1, durationSec: 60, restSec: 45 },
        ],
      },
      {
        id: 'ul_upper_b',
        dayNumber: 3,
        titleTr: 'Upper B (Hipertrofi & Detay)',
        titleEn: 'Upper B (Hypertrophy & Detail)',
        mode: 'strength',
        estMinutes: 46,
        exercises: [
          { exerciseId: 'incline_dumbbell_press', sets: 4, repMin: 8, repMax: 12, restSec: 90 },
          { exerciseId: 'seated_cable_row', sets: 4, repMin: 8, repMax: 12, restSec: 90 },
          { exerciseId: 'cable_chest_fly', sets: 3, repMin: 12, repMax: 15, restSec: 60 },
          { exerciseId: 'face_pull', sets: 3, repMin: 15, repMax: 20, restSec: 60 },
          { exerciseId: 'dumbbell_lateral_raise', sets: 4, repMin: 12, repMax: 18, restSec: 60 },
          { exerciseId: 'hammer_curl', sets: 3, repMin: 10, repMax: 14, restSec: 60 },
        ],
      },
      {
        id: 'ul_lower_b',
        dayNumber: 4,
        titleTr: 'Lower B (Arka Zincir & Kondisyon)',
        titleEn: 'Lower B (Posterior Chain & Conditioning)',
        mode: 'strength',
        estMinutes: 46,
        exercises: [
          { exerciseId: 'romanian_deadlift', sets: 4, repMin: 8, repMax: 12, restSec: 120 },
          { exerciseId: 'bulgarian_split_squat', sets: 3, repMin: 8, repMax: 12, restSec: 90 },
          { exerciseId: 'leg_press', sets: 3, repMin: 10, repMax: 14, restSec: 90 },
          { exerciseId: 'single_leg_calf_raise', sets: 3, repMin: 12, repMax: 18, restSec: 45 },
          { exerciseId: 'hanging_knee_raise', sets: 3, repMin: 12, repMax: 15, restSec: 60 },
          { exerciseId: 'incline_walk_cardio', sets: 1, repMin: 1, repMax: 1, durationSec: 600, restSec: 0 },
        ],
      },
    ],
  },
];

export interface AdaptedExerciseSlot extends ProgramExerciseSlot {
  swappedFromId?: string;
  swapReason?: 'equipment' | 'low_impact';
}

export function adaptWorkoutDay(
  day: ProgramDay,
  availableEquipment: EquipmentType[],
  lowImpactOnly: boolean
): AdaptedExerciseSlot[] {
  const eqSet = new Set<EquipmentType>(
    availableEquipment.length > 0 ? availableEquipment : ['bodyweight']
  );
  // Bodyweight is always available
  eqSet.add('bodyweight');

  const fitsEquipment = (id: string) => {
    const def = EXERCISES_BY_ID[id];
    if (!def) return false;
    return def.equipment.some((e) => eqSet.has(e));
  };

  const fitsAll = (id: string) => {
    const def = EXERCISES_BY_ID[id];
    if (!def) return false;
    if (lowImpactOnly && def.isHighImpact) return false;
    return fitsEquipment(id);
  };

  return day.exercises.map((slot) => {
    const original = EXERCISES_BY_ID[slot.exerciseId];
    if (!original) return slot;

    if (fitsAll(original.id)) {
      return slot;
    }

    // 1. Direct low-impact swap if impact is the issue
    if (lowImpactOnly && original.isHighImpact && original.lowImpactAlternativeId) {
      if (fitsAll(original.lowImpactAlternativeId)) {
        return {
          ...slot,
          exerciseId: original.lowImpactAlternativeId,
          swappedFromId: original.id,
          swapReason: 'low_impact',
        };
      }
    }

    // 2. Direct equipmentSwapIds chain
    for (const swapId of original.equipmentSwapIds) {
      if (fitsAll(swapId)) {
        return {
          ...slot,
          exerciseId: swapId,
          swappedFromId: original.id,
          swapReason: lowImpactOnly && original.isHighImpact ? 'low_impact' : 'equipment',
        };
      }
    }

    // 3. Fallback: same primary muscle & pattern that matches equipment + impact
    const fallback =
      EXERCISES.find(
        (cand) =>
          cand.primaryMuscle === original.primaryMuscle &&
          cand.pattern === original.pattern &&
          fitsAll(cand.id)
      ) ||
      EXERCISES.find(
        (cand) => cand.primaryMuscle === original.primaryMuscle && fitsAll(cand.id)
      );

    if (fallback) {
      return {
        ...slot,
        exerciseId: fallback.id,
        swappedFromId: original.id,
        swapReason: lowImpactOnly && original.isHighImpact ? 'low_impact' : 'equipment',
      };
    }

    return slot;
  });
}
