import { describe, it, expect } from 'vitest';
import { EXERCISES, EXERCISES_BY_ID } from '../exercises';
import { PROGRAMS, adaptWorkoutDay } from '../programs';
import { FOODS } from '../foods';
import { BADGES } from '../badges';
import { TRANSLATIONS } from '../../i18n/translations';

describe('Offline Content Dataset Integrity', () => {
  it('contains >=70 unique exercises with valid swap/low-impact references and TR/EN fields', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(70);
    const ids = new Set<string>();
    for (const ex of EXERCISES) {
      expect(ids.has(ex.id)).toBe(false);
      ids.add(ex.id);
      expect(ex.nameTr.trim().length).toBeGreaterThan(1);
      expect(ex.nameEn.trim().length).toBeGreaterThan(1);
      expect(ex.instructionsTr.length).toBeGreaterThanOrEqual(2);
      expect(ex.instructionsEn.length).toBeGreaterThanOrEqual(2);
      expect(ex.svgPose).toBeTruthy();
    }
    for (const ex of EXERCISES) {
      for (const swapId of ex.equipmentSwapIds) {
        expect(EXERCISES_BY_ID[swapId], `Missing swap ${swapId} on ${ex.id}`).toBeDefined();
      }
      if (ex.lowImpactAlternativeId) {
        expect(
          EXERCISES_BY_ID[ex.lowImpactAlternativeId],
          `Missing lowImpact ${ex.lowImpactAlternativeId} on ${ex.id}`
        ).toBeDefined();
        expect(EXERCISES_BY_ID[ex.lowImpactAlternativeId].isHighImpact).toBe(false);
      }
    }
  });

  it('contains 6 structured 28-day programs (4 Free, 2 Pro) with valid exercise IDs', () => {
    expect(PROGRAMS.length).toBe(6);
    const freeCount = PROGRAMS.filter((p) => p.tier === 'free').length;
    const proCount = PROGRAMS.filter((p) => p.tier === 'pro').length;
    expect(freeCount).toBe(4);
    expect(proCount).toBe(2);

    for (const prog of PROGRAMS) {
      expect(prog.days.length).toBeGreaterThanOrEqual(3);
      for (const day of prog.days) {
        for (const item of day.exercises) {
          expect(
            EXERCISES_BY_ID[item.exerciseId],
            `Program ${prog.id} day ${day.id} references unknown exercise ${item.exerciseId}`
          ).toBeDefined();
        }
      }
    }
  });

  it('adaptWorkoutDay swaps gym exercises to bodyweight and high-impact moves to low-impact', () => {
    const gymProgram = PROGRAMS.find((p) => p.id === 'salon_ppl_recomp')!;
    const adaptedHome = adaptWorkoutDay(gymProgram.days[0], ['bodyweight'], false);
    for (const item of adaptedHome) {
      const ex = EXERCISES_BY_ID[item.exerciseId];
      expect(ex.equipment.includes('bodyweight')).toBe(true);
    }

    const hiitProgram = PROGRAMS.find((p) => p.id === 'home_fat_loss_28')!;
    const adaptedLowImpact = adaptWorkoutDay(hiitProgram.days[0], ['bodyweight'], true);
    for (const item of adaptedLowImpact) {
      const ex = EXERCISES_BY_ID[item.exerciseId];
      expect(ex.isHighImpact).toBe(false);
    }
  });

  it('contains >=120 valid TR & Global foods including Turkish home staples', () => {
    expect(FOODS.length).toBeGreaterThanOrEqual(120);
    const ids = new Set<string>();
    for (const f of FOODS) {
      expect(ids.has(f.id)).toBe(false);
      ids.add(f.id);
      expect(f.kcalPer100g).toBeGreaterThanOrEqual(0);
      expect(f.proteinPer100g).toBeGreaterThanOrEqual(0);
      expect(f.carbsPer100g).toBeGreaterThanOrEqual(0);
      expect(f.fatPer100g).toBeGreaterThanOrEqual(0);
      expect(f.gramsPerUnit).toBeGreaterThan(0);
    }
    const allNames = FOODS.map((f) => f.nameTr.toLowerCase()).join(' | ');
    expect(allNames).toContain('mercimek');
    expect(allNames).toContain('menemen');
    expect(allNames).toContain('tavuk');
    expect(allNames).toContain('bulgur');
    expect(allNames).toContain('lor');
  });

  it('contains 16 badges and identical TR/EN i18n key sets', () => {
    expect(BADGES.length).toBe(16);
    const trKeys = Object.keys(TRANSLATIONS.tr).sort();
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    expect(trKeys).toEqual(enKeys);
  });
});
