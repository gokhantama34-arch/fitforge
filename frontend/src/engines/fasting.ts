import type { FastingPhaseInfo, FastingProtocol } from '../types/domain';

export function getProtocolHours(protocol: FastingProtocol): number {
  switch (protocol) {
    case '14:10':
      return 14;
    case '16:8':
      return 16;
    case '18:6':
      return 18;
    case '20:4':
      return 20;
    default:
      return 16;
  }
}

export function getFastingPhase(elapsedHours: number): FastingPhaseInfo {
  const h = Number.isFinite(elapsedHours) ? Math.max(0, elapsedHours) : 0;
  if (h < 4) {
    return {
      phase: 'digestion',
      titleTr: 'Sindirim Fazı',
      titleEn: 'Digestion Phase',
      descTr: 'Son öğün sindiriliyor, kan şekeri ve insülin yükselişte.',
      descEn: 'Digesting your last meal; blood glucose and insulin are elevated.',
    };
  }
  if (h < 12) {
    return {
      phase: 'glucose_balance',
      titleTr: 'Kan Şekeri Dengesi',
      titleEn: 'Blood Sugar Balance',
      descTr: 'İnsülin düşüyor, vücut karaciğer glikojenini kullanmaya başlıyor.',
      descEn: 'Insulin drops as your body taps into stored glycogen.',
    };
  }
  if (h < 16) {
    return {
      phase: 'fat_burning',
      titleTr: 'Yağ Yakım Başlangıcı',
      titleEn: 'Fat Burning Zone',
      descTr: 'Serbest yağ asitleri enerji için mobilize oluyor; su ve elektrolit alımını koru.',
      descEn: 'Fat mobilization ramps up; stay hydrated with water and electrolytes.',
    };
  }
  return {
    phase: 'deep_fat_burn',
    titleTr: 'Derin Yağ Yakımı & Otofaji',
    titleEn: 'Deep Fat Burn & Autophagy',
    descTr: 'Hücresel yenilenme ve yağ oksidasyonu yüksek; orucu yüksek proteinli öğünle aç.',
    descEn: 'High fat oxidation and cellular renewal; break fast with a high-protein meal.',
  };
}

export function toLocalDateKey(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function calculateLocalStreak(
  isoTimestamps: string[],
  now: Date = new Date()
): number {
  const uniqueDays = new Set<string>();
  for (const ts of isoTimestamps) {
    const key = toLocalDateKey(ts);
    if (key) uniqueDays.add(key);
  }
  if (uniqueDays.size === 0) return 0;

  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  const todayKey = toLocalDateKey(cursor);
  if (!uniqueDays.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!uniqueDays.has(toLocalDateKey(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (uniqueDays.has(toLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
