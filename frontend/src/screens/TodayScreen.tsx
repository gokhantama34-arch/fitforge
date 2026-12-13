import React from 'react';
import {
  Droplets,
  Flame,
  Footprints,
  Play,
  Timer,
  TrendingUp,
  Zap,
} from 'lucide-react';
import type { ProgramDay } from '../types/domain';
import { useAppStore } from '../store/useAppStore';
import { PROGRAMS } from '../data/programs';
import { calculateLocalStreak, getFastingPhase, toLocalDateKey } from '../engines/fasting';
import { nativeBridge } from '../services/nativeBridge';
import { t } from '../i18n/translations';

interface Props {
  onStartWorkoutDay: (programId: string, day: ProgramDay) => void;
  onNavigateTab: (tab: 'today' | 'workout' | 'nutrition' | 'progress' | 'profile') => void;
}

export const TodayScreen: React.FC<Props> = ({ onStartWorkoutDay, onNavigateTab }) => {
  const { state, targets, recoveryMap, addWater, setTodaySteps } = useAppStore();
  const lang = state.profile.language;
  const todayKey = toLocalDateKey(new Date());

  const trainedToday = state.workouts.some(
    (w) => toLocalDateKey(w.finishedAt || w.startedAt) === todayKey
  );
  const kcalTarget = trainedToday ? targets.trainingDayKcal : targets.restDayKcal;
  const waterTarget = trainedToday ? targets.waterMlTraining : targets.waterMlRest;

  const todayMeals = state.meals.filter((m) => m.dateKey === todayKey);
  const eatenKcal = todayMeals.reduce((s, m) => s + m.totalKcal, 0);
  const eatenProtein = Math.round(todayMeals.reduce((s, m) => s + m.totalProtein, 0));
  const eatenCarbs = Math.round(todayMeals.reduce((s, m) => s + m.totalCarbs, 0));
  const eatenFat = Math.round(todayMeals.reduce((s, m) => s + m.totalFat, 0));

  const habit = state.habits[todayKey] || { dateKey: todayKey, waterMl: 0, steps: 0, updatedAt: '' };
  const streak = calculateLocalStreak([
    ...state.workouts.map((w) => w.finishedAt || w.startedAt),
    ...state.meals.map((m) => m.createdAt),
  ]);

  const activeProgram =
    PROGRAMS.find((p) => p.id === state.profile.activeProgramId) || PROGRAMS[0];
  const completedInProg = state.workouts.filter((w) => w.programId === activeProgram.id).length;
  const nextDay = activeProgram.days[completedInProg % activeProgram.days.length];

  const activeFast = state.fasting.find((f) => !f.endedAt);
  const fastElapsedH = activeFast
    ? Math.max(0, (Date.now() - Date.parse(activeFast.startedAt)) / 3600_000)
    : 0;
  const fastPhase = getFastingPhase(fastElapsedH);

  const readyCount = Object.values(recoveryMap).filter((m) => m.status === 'ready').length;
  const kcalPct = Math.min(100, Math.round((eatenKcal / Math.max(1, kcalTarget)) * 100));
  const proteinPct = Math.min(100, Math.round((eatenProtein / Math.max(1, targets.proteinG)) * 100));

  return (
    <div className="space-y-4 pb-6">
      {/* Greeting & Streak */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs text-slate-400">
            {trainedToday ? t(lang, 'trainingDay') : t(lang, 'restDay')}
          </div>
          <h1 className="text-xl font-black text-white">
            {lang === 'tr'
              ? `Merhaba${state.profile.name ? `, ${state.profile.name}` : ''}`
              : `Welcome${state.profile.name ? `, ${state.profile.name}` : ''}`}
          </h1>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-500/15 border border-orange-500/30 text-orange-400 font-black text-xs">
          <Flame className="w-4 h-4" />
          <span>
            {streak} {t(lang, 'streak')}
          </span>
        </div>
      </div>

      {/* Zero-Friction Hero: Today's Workout */}
      <div className="rounded-3xl bg-gradient-to-br from-emerald-500/20 via-[#111827] to-[#111827] border border-emerald-500/35 p-4">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
            {t(lang, 'todaysWorkout')} · {lang === 'tr' ? `Gün ${(completedInProg % 28) + 1}/28` : `Day ${(completedInProg % 28) + 1}/28`}
          </span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-semibold">
            ~{nextDay.estMinutes} dk · {nextDay.mode.toUpperCase()}
          </span>
        </div>
        <div className="text-lg font-black text-white">
          {lang === 'tr' ? nextDay.titleTr : nextDay.titleEn}
        </div>
        <div className="text-xs text-slate-400 mt-0.5">
          {lang === 'tr' ? activeProgram.titleTr : activeProgram.titleEn} · {nextDay.exercises.length}{' '}
          {lang === 'tr' ? 'hareket' : 'exercises'}
        </div>
        <button
          type="button"
          onClick={() => onStartWorkoutDay(activeProgram.id, nextDay)}
          className="mt-4 w-full py-3.5 rounded-2xl bg-emerald-500 active:scale-[0.99] text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"
        >
          <Play className="w-4 h-4 fill-current" />
          {t(lang, 'startWorkout')}
        </button>
      </div>

      {/* Macro Recomp Ring Card */}
      <button
        type="button"
        onClick={() => onNavigateTab('nutrition')}
        className="w-full text-left rounded-2xl bg-[#111827] border border-slate-800 p-4"
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-bold text-white flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-orange-400" />
            {lang === 'tr' ? 'Günlük Recomp Beslenme' : 'Daily Recomp Fuel'}
          </span>
          <span className="text-xs text-slate-400">
            {Math.max(0, kcalTarget - eatenKcal)} kcal {t(lang, 'remaining').toLowerCase()}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-3 items-center">
          <div className="flex flex-col items-center justify-center">
            <svg width="82" height="82" viewBox="0 0 82 82">
              <circle cx="41" cy="41" r="34" fill="none" stroke="#1E293B" strokeWidth="7" />
              <circle
                cx="41"
                cy="41"
                r="34"
                fill="none"
                stroke="#F97316"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={`${(kcalPct / 100) * 213.6} 213.6`}
                transform="rotate(-90 41 41)"
              />
              <text x="41" y="40" textAnchor="middle" fill="#F8FAFC" fontSize="14" fontWeight="800">
                {eatenKcal}
              </text>
              <text x="41" y="54" textAnchor="middle" fill="#94A3B8" fontSize="9">
                /{kcalTarget}
              </text>
            </svg>
          </div>
          <div className="col-span-2 space-y-2">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-emerald-400 font-bold">{t(lang, 'protein')}</span>
                <span className="text-slate-200 font-semibold">
                  {eatenProtein} / {targets.proteinG}g
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${proteinPct}%` }} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400 pt-1">
              <div className="bg-slate-900 rounded-lg px-2.5 py-1.5">
                {t(lang, 'carbs')}: <strong className="text-slate-100">{eatenCarbs}g</strong>
              </div>
              <div className="bg-slate-900 rounded-lg px-2.5 py-1.5">
                {t(lang, 'fat')}: <strong className="text-slate-100">{eatenFat}g</strong>
              </div>
            </div>
          </div>
        </div>
      </button>

      {/* Water & Steps Grid */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-3.5">
          <div className="flex items-center justify-between text-sky-400 mb-1">
            <Droplets className="w-4 h-4" />
            <span className="text-[11px] font-bold">
              {Math.round((habit.waterMl / Math.max(1, waterTarget)) * 100)}%
            </span>
          </div>
          <div className="text-xs text-slate-400">{t(lang, 'water')}</div>
          <div className="text-lg font-black text-white mt-0.5">
            {(habit.waterMl / 1000).toFixed(2)} <span className="text-xs font-normal text-slate-400">/ {(waterTarget / 1000).toFixed(1)}L</span>
          </div>
          <button
            type="button"
            onClick={() => addWater(250)}
            className="mt-2.5 w-full py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-300 text-xs font-bold"
          >
            +250 ml
          </button>
        </div>

        <div className="rounded-2xl bg-[#111827] border border-slate-800 p-3.5">
          <div className="flex items-center justify-between text-emerald-400 mb-1">
            <Footprints className="w-4 h-4" />
            <span className="text-[11px] font-bold">
              {Math.round((habit.steps / Math.max(1, targets.dailySteps)) * 100)}%
            </span>
          </div>
          <div className="text-xs text-slate-400">{t(lang, 'steps')}</div>
          <div className="text-lg font-black text-white mt-0.5">
            {habit.steps.toLocaleString('tr-TR')} <span className="text-xs font-normal text-slate-400">/ {(targets.dailySteps / 1000).toFixed(1)}k</span>
          </div>
          <div className="mt-2.5 flex gap-1.5">
            <button
              type="button"
              onClick={() => setTodaySteps(habit.steps + 1000)}
              className="flex-1 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold"
            >
              +1.000
            </button>
            {nativeBridge.isNativeAndroid() && (
              <button
                type="button"
                onClick={() => {
                  nativeBridge.requestStepPermission();
                  const s = nativeBridge.getTodaySteps();
                  if (s !== null && s > habit.steps) setTodaySteps(s);
                }}
                className="px-2 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-[10px] font-bold"
              >
                {lang === 'tr' ? 'Sensör' : 'Sensor'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Fasting & Muscle Readiness Pills */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab('nutrition')}
          className="text-left rounded-2xl bg-[#111827] border border-slate-800 p-3.5"
        >
          <div className="flex items-center gap-1.5 text-orange-400 text-xs font-bold">
            <Timer className="w-4 h-4" /> {t(lang, 'fasting')}
          </div>
          {activeFast ? (
            <>
              <div className="text-base font-black text-white mt-1">
                {fastElapsedH.toFixed(1)}s / {activeFast.targetHours}s
              </div>
              <div className="text-[11px] text-orange-300 truncate">
                {lang === 'tr' ? fastPhase.titleTr : fastPhase.titleEn}
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-400 mt-1.5">
              {lang === 'tr' ? 'Aktif oruç yok · Başlat' : 'Not fasting · Start'}
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('progress')}
          className="text-left rounded-2xl bg-[#111827] border border-slate-800 p-3.5"
        >
          <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-bold">
            <TrendingUp className="w-4 h-4" /> {lang === 'tr' ? 'Kas İyileşme' : 'Recovery'}
          </div>
          <div className="text-base font-black text-white mt-1">
            {readyCount}/11 {t(lang, 'ready')}
          </div>
          <div className="text-[11px] text-slate-400">
            {lang === 'tr' ? 'Haritayı incele →' : 'Inspect body map →'}
          </div>
        </button>
      </div>
    </div>
  );
};
