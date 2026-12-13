import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Droplets,
  Image as ImageIcon,
  Plus,
  Search,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react';
import type { FastingProtocol, MealEntryItem, MealSlot } from '../types/domain';
import { useAppStore, canUseCloudAi } from '../store/useAppStore';
import { FOODS } from '../data/foods';
import { computeFoodMacros, parseNaturalLanguageMeal } from '../engines/localNutritionAndCoach';
import { getFastingPhase, toLocalDateKey } from '../engines/fasting';
import { nativeBridge } from '../services/nativeBridge';
import { apiClient, ApiError } from '../services/apiClient';
import { t } from '../i18n/translations';

interface Props {
  onUpgradeClick: () => void;
  onGoToLogin: () => void;
}

export const NutritionScreen: React.FC<Props> = ({ onUpgradeClick, onGoToLogin }) => {
  const {
    state,
    user,
    debugProPreview,
    targets,
    addMealLog,
    deleteMealLog,
    addWater,
    startFast,
    endActiveFast,
    updateWeeklyAiRemaining,
  } = useAppStore();
  const lang = state.profile.language;
  const todayKey = toLocalDateKey(new Date());

  const [slot, setSlot] = useState<MealSlot>('lunch');
  const [nlText, setNlText] = useState('');
  const [foodSearch, setFoodSearch] = useState('');
  const [draftItems, setDraftItems] = useState<MealEntryItem[]>([]);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiSource, setAiSource] = useState<'db' | 'nl_local' | 'ai_photo' | 'ai_text'>('db');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [selectedFastProtocol, setSelectedFastProtocol] = useState<Exclude<FastingProtocol, 'none'>>(
    state.profile.fastingProtocol === 'none' ? '16:8' : state.profile.fastingProtocol
  );
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick((v) => v + 1), 10000);
    return () => window.clearInterval(id);
  }, []);

  const trainedToday = state.workouts.some(
    (w) => toLocalDateKey(w.finishedAt || w.startedAt) === todayKey
  );
  const kcalTarget = trainedToday ? targets.trainingDayKcal : targets.restDayKcal;
  const todayMeals = state.meals.filter((m) => m.dateKey === todayKey);
  const eatenKcal = todayMeals.reduce((s, m) => s + m.totalKcal, 0);
  const eatenP = Math.round(todayMeals.reduce((s, m) => s + m.totalProtein, 0));
  const eatenC = Math.round(todayMeals.reduce((s, m) => s + m.totalCarbs, 0));
  const eatenF = Math.round(todayMeals.reduce((s, m) => s + m.totalFat, 0));

  const habit = state.habits[todayKey] || { dateKey: todayKey, waterMl: 0, steps: 0, updatedAt: '' };
  const activeFast = state.fasting.find((f) => !f.endedAt);
  const fastElapsedH = useMemo(() => {
    void tick;
    if (!activeFast) return 0;
    return Math.max(0, (Date.now() - Date.parse(activeFast.startedAt)) / 3600_000);
  }, [activeFast, tick]);
  const fastPhase = getFastingPhase(fastElapsedH);

  const matchedFoods = useMemo(() => {
    const q = foodSearch.trim().toLowerCase();
    if (!q) return FOODS.slice(0, 12);
    return FOODS.filter(
      (f) =>
        f.nameTr.toLowerCase().includes(q) ||
        f.nameEn.toLowerCase().includes(q) ||
        f.aliases.some((a) => a.toLowerCase().includes(q))
    ).slice(0, 20);
  }, [foodSearch]);

  const handleLocalNlParse = () => {
    if (!nlText.trim()) return;
    setAiError(null);
    const parsed = parseNaturalLanguageMeal(nlText, FOODS);
    if (parsed.items.length === 0) {
      setAiError(
        lang === 'tr'
          ? 'Yerel veritabanında eşleşme bulunamadı — Bulut AI ile analiz etmeyi veya aşağıdaki arama listesini dene.'
          : 'No local database match — try Cloud AI or pick from the food list below.'
      );
      return;
    }
    setDraftItems(parsed.items);
    setAiSource('nl_local');
    setAiNote(
      parsed.unmatchedSegments.length
        ? `${lang === 'tr' ? 'Bulunamayan' : 'Unmatched'}: ${parsed.unmatchedSegments.join(', ')}`
        : lang === 'tr'
        ? 'Yerel Türk/global besin motoruyla anında hesaplandı (kotasız).'
        : 'Parsed instantly offline (no quota used).'
    );
  };

  const handleCloudAi = async (mode: 'camera' | 'gallery' | 'text') => {
    const gate = canUseCloudAi(user, debugProPreview);
    if (!gate.allowed) {
      if (gate.reason === 'auth_required') {
        setAiError(
          lang === 'tr'
            ? 'AI Yemek Fotoğrafı analizi için ücretsiz hesapla giriş yapmalısın.'
            : 'Sign in with a free account to use Cloud AI photo analysis.'
        );
        onGoToLogin();
      } else {
        setAiError(
          lang === 'tr'
            ? 'Haftalık 3 ücretsiz Bulut AI hakkın doldu. Pro ile sınırsız açabilirsin.'
            : 'Weekly 3 free Cloud AI scans used. Upgrade to Pro for unlimited scans.'
        );
        onUpgradeClick();
      }
      return;
    }

    setAiError(null);
    setAiBusy(true);
    try {
      let payload: { imageBase64?: string; mimeType?: string; text?: string; lang: 'tr' | 'en' } = {
        lang,
      };
      if (mode === 'text') {
        if (!nlText.trim()) {
          setAiBusy(false);
          return;
        }
        payload.text = nlText.trim();
      } else {
        const photo = await nativeBridge.pickMealPhoto(mode);
        payload = {
          imageBase64: photo.imageBase64,
          mimeType: photo.mimeType,
          text: nlText.trim() || undefined,
          lang,
        };
      }

      const res = await apiClient.analyzeMeal(payload);
      setDraftItems(res.items);
      setAiNote(res.note || null);
      setAiSource(mode === 'text' ? 'ai_text' : 'ai_photo');
      updateWeeklyAiRemaining(res.weeklyAiRemaining);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'QUOTA_EXCEEDED') {
        onUpgradeClick();
      }
      setAiError(err instanceof Error ? err.message : 'AI analizi başarısız.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSaveDraftMeal = () => {
    if (draftItems.length === 0) return;
    const totals = draftItems.reduce(
      (a, x) => ({
        kcal: a.kcal + x.kcal,
        p: Math.round((a.p + x.protein) * 10) / 10,
        c: Math.round((a.c + x.carbs) * 10) / 10,
        f: Math.round((a.f + x.fat) * 10) / 10,
      }),
      { kcal: 0, p: 0, c: 0, f: 0 }
    );
    addMealLog({
      id: `m_${Date.now()}`,
      dateKey: todayKey,
      slot,
      source: aiSource,
      items: draftItems,
      totalKcal: totals.kcal,
      totalProtein: totals.p,
      totalCarbs: totals.c,
      totalFat: totals.f,
      createdAt: new Date().toISOString(),
    });
    nativeBridge.haptic('light');
    setDraftItems([]);
    setNlText('');
    setAiNote(null);
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-black text-white">{t(lang, 'navNutrition')}</h1>
        <span className="text-xs px-2.5 py-1 rounded-full bg-orange-500/15 text-orange-300 font-bold">
          {eatenKcal} / {kcalTarget} kcal
        </span>
      </div>

      {/* Macro Summary */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 grid grid-cols-3 gap-2.5 text-center">
        <div className="p-2.5 rounded-xl bg-slate-900">
          <div className="text-[11px] text-emerald-400 font-bold">{t(lang, 'protein')}</div>
          <div className="text-base font-black text-white">{eatenP}g</div>
          <div className="text-[10px] text-slate-500">/ {targets.proteinG}g</div>
        </div>
        <div className="p-2.5 rounded-xl bg-slate-900">
          <div className="text-[11px] text-sky-400 font-bold">{t(lang, 'carbs')}</div>
          <div className="text-base font-black text-white">{eatenC}g</div>
          <div className="text-[10px] text-slate-500">
            / {trainedToday ? targets.trainingCarbsG : targets.restCarbsG}g
          </div>
        </div>
        <div className="p-2.5 rounded-xl bg-slate-900">
          <div className="text-[11px] text-orange-400 font-bold">{t(lang, 'fat')}</div>
          <div className="text-base font-black text-white">{eatenF}g</div>
          <div className="text-[10px] text-slate-500">/ {targets.fatG}g</div>
        </div>
      </div>

      {/* AI Photo & Natural Language Logger */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-black text-white flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-sky-400" />
            {t(lang, 'aiPhotoScan')} & {lang === 'tr' ? 'Hızlı Öğün' : 'Quick Log'}
          </div>
          {user && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 font-bold">
              {user.isPro ? 'PRO ∞' : `${user.weeklyAiRemaining}/3 AI`}
            </span>
          )}
        </div>

        {/* Meal Slot selector */}
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              { id: 'breakfast', tr: 'Kahvaltı', en: 'Breakfast' },
              { id: 'lunch', tr: 'Öğle', en: 'Lunch' },
              { id: 'dinner', tr: 'Akşam', en: 'Dinner' },
              { id: 'snack', tr: 'Ara', en: 'Snack' },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSlot(s.id)}
              className={`py-1.5 rounded-xl text-[11px] font-bold ${
                slot === s.id ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-400'
              }`}
            >
              {lang === 'tr' ? s.tr : s.en}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={aiBusy}
            onClick={() => handleCloudAi('camera')}
            className="py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-emerald-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
          >
            <Camera className="w-4 h-4" />
            {aiBusy ? '...' : lang === 'tr' ? 'Fotoğraf Çek (AI)' : 'Camera (AI)'}
          </button>
          <button
            type="button"
            disabled={aiBusy}
            onClick={() => handleCloudAi('gallery')}
            className="py-2.5 rounded-xl bg-slate-800 text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <ImageIcon className="w-4 h-4" />
            {lang === 'tr' ? 'Galeriden Seç' : 'From Gallery'}
          </button>
        </div>

        <p className="text-[10px] text-slate-500">{t(lang, 'photoPrivacyNote')}</p>

        <textarea
          rows={2}
          value={nlText}
          onChange={(e) => setNlText(e.target.value)}
          placeholder={t(lang, 'nlMealPlaceholder')}
          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleLocalNlParse}
            className="py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-xs font-bold"
          >
            {t(lang, 'analyzeLocally')}
          </button>
          <button
            type="button"
            disabled={aiBusy}
            onClick={() => handleCloudAi('text')}
            className="py-2 rounded-xl bg-sky-500/20 border border-sky-500/35 text-sky-300 text-xs font-bold"
          >
            {t(lang, 'analyzeWithAi')}
          </button>
        </div>

        {aiError && (
          <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-300">
            {aiError}
          </div>
        )}

        {/* Editable Draft Result */}
        {draftItems.length > 0 && (
          <div className="rounded-xl bg-slate-900 border border-emerald-500/40 p-3 space-y-2">
            {aiNote && <div className="text-[11px] text-sky-300">{aiNote}</div>}
            {draftItems.map((it, idx) => (
              <div key={idx} className="flex items-center justify-between text-xs border-b border-slate-800 pb-1.5">
                <div>
                  <div className="font-bold text-white">{it.name}</div>
                  <div className="text-[10px] text-slate-400">
                    {it.grams}g · P {it.protein}g · K {it.carbs}g · Y {it.fat}g
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-orange-400">{it.kcal} kcal</span>
                  <button
                    type="button"
                    onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-500 hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={handleSaveDraftMeal}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
            >
              {lang === 'tr' ? 'Öğünü Kaydet' : 'Save Meal'}
            </button>
          </div>
        )}
      </div>

      {/* Intermittent Fasting Timer */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-black text-white flex items-center gap-1.5">
            <Timer className="w-4 h-4 text-orange-400" />
            {t(lang, 'fasting')}
          </span>
          <div className="flex gap-1">
            {(['14:10', '16:8', '18:6', '20:4'] as const).map((p) => (
              <button
                key={p}
                type="button"
                disabled={Boolean(activeFast)}
                onClick={() => setSelectedFastProtocol(p)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  selectedFastProtocol === p
                    ? 'bg-orange-500 text-slate-950'
                    : 'bg-slate-900 text-slate-400'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {activeFast ? (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <div className="text-2xl font-black text-white font-mono">
                {Math.floor(fastElapsedH)}s {Math.floor((fastElapsedH % 1) * 60)}dk{' '}
                <span className="text-xs text-slate-400">/ {activeFast.targetHours}s</span>
              </div>
              <span className="text-xs font-bold text-orange-400">
                %{Math.min(100, Math.round((fastElapsedH / activeFast.targetHours) * 100))}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-orange-500 to-emerald-500 rounded-full"
                style={{ width: `${Math.min(100, (fastElapsedH / activeFast.targetHours) * 100)}%` }}
              />
            </div>
            <div className="p-2.5 rounded-xl bg-slate-900 text-xs">
              <div className="font-bold text-emerald-400">
                {lang === 'tr' ? fastPhase.titleTr : fastPhase.titleEn}
              </div>
              <div className="text-slate-400 text-[11px] mt-0.5">
                {lang === 'tr' ? fastPhase.descTr : fastPhase.descEn}
              </div>
            </div>
            <button
              type="button"
              onClick={endActiveFast}
              className="w-full py-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 font-black text-xs"
            >
              {t(lang, 'endFast')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => startFast(selectedFastProtocol)}
            className="w-full py-2.5 rounded-xl bg-orange-500 text-slate-950 font-black text-xs"
          >
            {t(lang, 'startFast')} ({selectedFastProtocol})
          </button>
        )}
      </div>

      {/* Water quick bar */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-3.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Droplets className="w-5 h-5 text-sky-400" />
          <div>
            <div className="text-xs font-bold text-white">{t(lang, 'water')}</div>
            <div className="text-xs text-slate-400">
              {habit.waterMl} / {trainedToday ? targets.waterMlTraining : targets.waterMlRest} ml
            </div>
          </div>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => addWater(250)}
            className="px-3 py-1.5 rounded-xl bg-sky-500/20 text-sky-300 text-xs font-bold"
          >
            +250ml
          </button>
          <button
            type="button"
            onClick={() => addWater(500)}
            className="px-3 py-1.5 rounded-xl bg-sky-500 text-slate-950 text-xs font-black"
          >
            +500ml
          </button>
        </div>
      </div>

      {/* 128 TR/Global Offline Food Database */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-2.5">
        <div className="text-sm font-black text-white">
          {lang === 'tr' ? `Türk & Global Besin Veritabanı (${FOODS.length})` : `Food Database (${FOODS.length})`}
        </div>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={foodSearch}
            onChange={(e) => setFoodSearch(e.target.value)}
            placeholder={lang === 'tr' ? 'Mercimek, tavuk, menemen, yulaf...' : 'Chicken, oats, eggs...'}
            className="w-full rounded-xl bg-slate-900 border border-slate-800 pl-9 pr-3 py-2 text-xs text-white"
          />
        </div>
        <div className="space-y-1.5 max-h-56 overflow-y-auto">
          {matchedFoods.map((f) => {
            const serving = computeFoodMacros(f, f.gramsPerUnit);
            return (
              <div
                key={f.id}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/80"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-100 truncate">
                    {lang === 'tr' ? f.nameTr : f.nameEn}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    1 {lang === 'tr' ? f.unitLabelTr : f.unitLabelEn} ({f.gramsPerUnit}g) ·{' '}
                    <span className="text-orange-300">{serving.kcal} kcal</span> ·{' '}
                    <span className="text-emerald-300">P {serving.protein}g</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAiSource('db');
                    setDraftItems((prev) => [...prev, serving]);
                  }}
                  className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Today's Logged Meals */}
      {todayMeals.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {lang === 'tr' ? 'Bugünkü Öğünlerin' : "Today's Logged Meals"}
          </div>
          {todayMeals.map((m) => (
            <div
              key={m.id}
              className="rounded-2xl bg-[#111827] border border-slate-800 p-3 flex items-center justify-between"
            >
              <div>
                <div className="text-xs font-bold text-white">
                  {m.items.map((i) => i.name).join(', ').slice(0, 48)}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {m.totalKcal} kcal · P {m.totalProtein}g · K {m.totalCarbs}g · Y {m.totalFat}g
                </div>
              </div>
              <button
                type="button"
                onClick={() => deleteMealLog(m.id)}
                className="p-2 rounded-xl bg-slate-900 text-slate-500 hover:text-red-400"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
