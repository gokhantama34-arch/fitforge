import type {
  CoachAdvice,
  CoachContext,
  FoodItem,
  Language,
  MealEntryItem,
  MuscleGroup,
} from '../types/domain';

export interface ParsedMealResult {
  items: MealEntryItem[];
  totals: {
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
  };
  unmatchedSegments: string[];
}

function normalizeTr(text: string): string {
  return text
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeFoodMacros(food: FoodItem, grams: number): MealEntryItem {
  const factor = Math.max(0, grams) / 100;
  return {
    name: food.nameTr,
    grams: Math.round(grams),
    kcal: Math.round(food.kcalPer100g * factor),
    protein: Math.round(food.proteinPer100g * factor * 10) / 10,
    carbs: Math.round(food.carbsPer100g * factor * 10) / 10,
    fat: Math.round(food.fatPer100g * factor * 10) / 10,
  };
}

export function parseNaturalLanguageMeal(
  text: string,
  foods: FoodItem[]
): ParsedMealResult {
  const segments = text
    .split(/[,;\n+]+|\s+ve\s+|\s+and\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: MealEntryItem[] = [];
  const unmatchedSegments: string[] = [];

  for (const rawSeg of segments) {
    const segNorm = normalizeTr(rawSeg);

    // Match explicit gram/ml quantities: "150g", "150 gr", "200 ml"
    const gramMatch = segNorm.match(/(\d+(?:[.,]\d+)?)\s*(g|gr|gram|ml)\b/);
    // Match spoon/cup/slice/piece counts: "2 yumurta", "4 kasik bulgur", "1 tabak mercimek"
    const countMatch = segNorm.match(
      /^(\d+(?:[.,]\d+)?)\s*(adet|tane|dilim|kasik|yemek kasigi|tatli kasigi|tabak|kase|bardak|porsiyon|olcek|scoop|cup|slice|tbsp|piece)?\b/
    );

    let bestFood: FoodItem | null = null;
    let bestScore = 0;

    for (const food of foods) {
      const candidates = [food.nameTr, food.nameEn, ...food.aliases].map(normalizeTr);
      for (const alias of candidates) {
        if (!alias) continue;
        if (segNorm.includes(alias) && alias.length > bestScore) {
          bestScore = alias.length;
          bestFood = food;
        }
      }
    }

    if (!bestFood) {
      unmatchedSegments.push(rawSeg);
      continue;
    }

    let grams = bestFood.gramsPerUnit;
    if (gramMatch) {
      grams = parseFloat(gramMatch[1].replace(',', '.'));
    } else if (countMatch) {
      const qty = parseFloat(countMatch[1].replace(',', '.'));
      const unitWord = countMatch[2] || '';
      if (unitWord === 'kasik' || unitWord === 'yemek kasigi' || unitWord === 'tbsp') {
        grams = qty * 20;
      } else if (unitWord === 'tabak' || unitWord === 'kase' || unitWord === 'porsiyon') {
        grams = qty * Math.max(180, bestFood.gramsPerUnit);
      } else if (unitWord === 'bardak' || unitWord === 'cup') {
        grams = qty * 200;
      } else {
        grams = qty * bestFood.gramsPerUnit;
      }
    }

    items.push(computeFoodMacros(bestFood, Math.max(5, Math.min(2000, grams))));
  }

  const totals = items.reduce(
    (acc, item) => ({
      kcal: acc.kcal + item.kcal,
      protein: Math.round((acc.protein + item.protein) * 10) / 10,
      carbs: Math.round((acc.carbs + item.carbs) * 10) / 10,
      fat: Math.round((acc.fat + item.fat) * 10) / 10,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  );

  return { items, totals, unmatchedSegments };
}

const MUSCLE_TR: Record<MuscleGroup, string> = {
  chest: 'Göğüs',
  back: 'Sırt',
  shoulders: 'Omuz',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Ön Kol',
  core: 'Karın/Core',
  quads: 'Ön Bacak',
  hamstrings: 'Arka Bacak',
  glutes: 'Kalça',
  calves: 'Baldır',
};

export function generateLocalCoachAdvice(
  ctx: CoachContext,
  question?: string,
  lang: Language = ctx.profile.language
): CoachAdvice {
  const tips: string[] = [];
  const proteinGap = ctx.targets.proteinG - ctx.avgProtein7d;

  if (lang === 'en') {
    if (proteinGap > 15) {
      tips.push(
        `Protein gap detected: your 7-day average (${Math.round(ctx.avgProtein7d)}g) is ${Math.round(proteinGap)}g below your ${ctx.targets.proteinG}g target. Add 150g chicken breast, 3 eggs, or a whey shake.`
      );
    } else {
      tips.push(
        `Strong protein adherence (${Math.round(ctx.avgProtein7d)}g / ${ctx.targets.proteinG}g) — ideal for protecting lean muscle in a deficit.`
      );
    }

    if (ctx.readyMuscles.length > 0) {
      tips.push(
        `Recovered & ready today: ${ctx.readyMuscles.slice(0, 3).join(', ')}. Push progressive overload on your primary compound lifts.`
      );
    }

    if (ctx.fatiguedMuscles.length > 0) {
      tips.push(
        `Give ${ctx.fatiguedMuscles.slice(0, 2).join(', ')} 24–48h recovery or swap to light walking / core work.`
      );
    }

    if (ctx.weightDelta7dKg !== null) {
      if (ctx.profile.goalMode !== 'lean_bulk' && ctx.weightDelta7dKg > 0.2) {
        tips.push(
          `7-day weight trend is +${ctx.weightDelta7dKg.toFixed(1)} kg — tighten rest-day calories to ${ctx.targets.restDayKcal} kcal and hit ${ctx.targets.dailySteps} daily steps.`
        );
      } else if (ctx.weightDelta7dKg < -1.0) {
        tips.push(
          `Rapid loss (${ctx.weightDelta7dKg.toFixed(1)} kg/week) — keep protein high to prevent muscle loss.`
        );
      }
    }

    if (question && /belly|fat|cardio|hiit/i.test(question)) {
      tips.push(
        'Spot reduction is a myth: combine your calorie deficit, 8.5k+ daily steps (NEAT), and 2 short low-impact/HIIT finishers per week.'
      );
    }

    return {
      headline: `Recomp Status: ${ctx.workoutsLast7Days}/${ctx.profile.weeklyDays} workouts this week`,
      summary: `Training day target: ${ctx.targets.trainingDayKcal} kcal · Rest day: ${ctx.targets.restDayKcal} kcal · Protein: ${ctx.targets.proteinG}g`,
      tips,
      provider: 'local',
    };
  }

  // Turkish default
  if (proteinGap > 15) {
    tips.push(
      `Protein açığı: 7 günlük ortalaman (${Math.round(ctx.avgProtein7d)}g), ${ctx.targets.proteinG}g hedefinin ${Math.round(proteinGap)}g altında. Günlük 150g tavuk göğsü, lor peyniri veya 1 ölçek whey ekleyebilirsin.`
    );
  } else {
    tips.push(
      `Harika protein uyumu (${Math.round(ctx.avgProtein7d)}g / ${ctx.targets.proteinG}g) — yağ yakarken kas kütleni korumak için ideal aralıktasın.`
    );
  }

  if (ctx.readyMuscles.length > 0) {
    const names = ctx.readyMuscles.slice(0, 3).map((m) => MUSCLE_TR[m]).join(', ');
    tips.push(
      `Tam dinlenmiş kaslar: ${names}. Bugünkü ilk bileşik hareketinde +2,5 kg veya +1 tekrar progresyonu hedefle.`
    );
  }

  if (ctx.fatiguedMuscles.length > 0) {
    const names = ctx.fatiguedMuscles.slice(0, 2).map((m) => MUSCLE_TR[m]).join(', ');
    tips.push(
      `Yorgun kaslar (${names}): 24–48 saat dinlenme ver; bunun yerine düşük darbeli yürüyüş veya core çalışabilirsin.`
    );
  }

  if (ctx.weightDelta7dKg !== null) {
    if (ctx.profile.goalMode !== 'lean_bulk' && ctx.weightDelta7dKg > 0.2) {
      tips.push(
        `7 günlük kilo trendi +${ctx.weightDelta7dKg.toFixed(1)} kg — dinlenme gününde ${ctx.targets.restDayKcal} kcal hedefini koru ve ${ctx.targets.dailySteps.toLocaleString('tr-TR')} adım hedefini tamamla.`
      );
    } else if (ctx.weightDelta7dKg < -1.0) {
      tips.push(
        `Haftalık kayıp hızlı (${ctx.weightDelta7dKg.toFixed(1)} kg) — kas kaybı yaşamamak için protein ve uyku disiplinini sıkı tut.`
      );
    } else {
      tips.push(
        `7 günlük kilo trendi (${ctx.weightDelta7dKg >= 0 ? '+' : ''}${ctx.weightDelta7dKg.toFixed(1)} kg) sağlıklı Body Recomposition hızında.`
      );
    }
  }

  if (question && /göbek|gobek|yağ|yag|kilo|kardiyo/i.test(question)) {
    tips.push(
      'Bölgesel yağ yakımı yoktur; kalori açığı + yüksek protein + haftada 2 kısa HIIT/eğimli yürüyüş ile göbek çevresi istikrarlı biçimde incelir.'
    );
  }

  return {
    headline: `Haftalık Recomp Özeti: ${ctx.workoutsLast7Days}/${ctx.profile.weeklyDays} antrenman`,
    summary: `Antrenman günü ${ctx.targets.trainingDayKcal} kcal · Dinlenme günü ${ctx.targets.restDayKcal} kcal · Protein ${ctx.targets.proteinG}g`,
    tips,
    provider: 'local',
  };
}
