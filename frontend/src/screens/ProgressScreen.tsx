import React, { useMemo, useState } from 'react';
import { Award, Lock, Plus, Scale, TrendingUp } from 'lucide-react';
import { useAppStore, canViewDetailedRecovery } from '../store/useAppStore';
import { MuscleMapSvg } from '../components/MuscleMapSvg';
import { calculateNavyBodyFat, calculateSevenDayMovingAvg } from '../engines/recomp';
import { calculateEpley1RM } from '../engines/overload';
import { toLocalDateKey } from '../engines/fasting';
import { evaluateBadges } from '../data/badges';
import { EXERCISES_BY_ID } from '../data/exercises';
import { t } from '../i18n/translations';

interface Props {
  onUpgradeClick: () => void;
}

export const ProgressScreen: React.FC<Props> = ({ onUpgradeClick }) => {
  const { state, user, debugProPreview, targets, recoveryMap, addMeasurement } = useAppStore();
  const lang = state.profile.language;
  const isPro = canViewDetailedRecovery(user, debugProPreview);

  const [weightKg, setWeightKg] = useState(String(state.profile.weightKg));
  const [waistCm, setWaistCm] = useState('');
  const [neckCm, setNeckCm] = useState('');
  const [hipCm, setHipCm] = useState('');
  const [selected1rmExercise, setSelected1rmExercise] = useState('barbell_bench_press');

  const weightSeries = useMemo(
    () => calculateSevenDayMovingAvg(state.measurements),
    [state.measurements]
  );

  const maxWater = useMemo(
    () => Math.max(0, ...Object.values(state.habits).map((h) => h.waterMl)),
    [state.habits]
  );

  const badges = useMemo(
    () =>
      evaluateBadges({
        workouts: state.workouts,
        meals: state.meals,
        fasting: state.fasting,
        measurements: state.measurements,
        proteinTargetG: targets.proteinG,
        maxWaterMlLogged: maxWater,
        waterTargetMl: targets.waterMlRest,
      }),
    [state.workouts, state.meals, state.fasting, state.measurements, targets, maxWater]
  );

  const e1rmSeries = useMemo(() => {
    const pts: Array<{ date: string; e1rm: number }> = [];
    for (const w of [...state.workouts].reverse()) {
      const ex = w.exercises.find((e) => e.exerciseId === selected1rmExercise);
      if (!ex) continue;
      let best = 0;
      for (const s of ex.sets) {
        if (!s.completed || s.type === 'warmup') continue;
        best = Math.max(best, calculateEpley1RM(s.weightKg, s.reps));
      }
      if (best > 0) pts.push({ date: toLocalDateKey(w.finishedAt || w.startedAt), e1rm: best });
    }
    return pts;
  }, [state.workouts, selected1rmExercise]);

  const handleLogMeasurement = () => {
    const w = parseFloat(weightKg);
    if (!Number.isFinite(w) || w < 35 || w > 250) return;
    const waist = parseFloat(waistCm) || undefined;
    const neck = parseFloat(neckCm) || undefined;
    const hip = parseFloat(hipCm) || undefined;
    const bf =
      waist && neck
        ? calculateNavyBodyFat(state.profile.gender, state.profile.heightCm, waist, neck, hip)
        : null;

    addMeasurement({
      id: `bm_${Date.now()}`,
      dateKey: toLocalDateKey(new Date()),
      weightKg: w,
      waistCm: waist,
      neckCm: neck,
      hipCm: hip,
      bodyFatPct: bf,
      createdAt: new Date().toISOString(),
    });
    setWaistCm('');
    setNeckCm('');
    setHipCm('');
  };

  const totalVolumeAll = state.workouts.reduce((s, w) => s + w.totalVolumeKg, 0);
  const unlockedCount = badges.filter((b) => b.unlocked).length;

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-black text-white">{t(lang, 'navProgress')}</h1>
        <span className="text-xs text-emerald-400 font-bold">
          {state.workouts.length} {lang === 'tr' ? 'Antrenman' : 'Workouts'} ·{' '}
          {(totalVolumeAll / 1000).toFixed(1)}t
        </span>
      </div>

      {/* Interactive Anatomical Muscle Recovery Map */}
      <MuscleMapSvg
        recoveryMap={recoveryMap}
        lang={lang}
        canViewDetails={isPro}
        onUpgradeClick={onUpgradeClick}
      />

      {/* Weight & Body Fat Logger + 7-Day Moving Average */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <Scale className="w-4 h-4 text-sky-400" />
            {t(lang, 'weightTrend')}
          </h3>
          {weightSeries.length > 0 && (
            <span className="text-xs font-bold text-emerald-400">
              7g Ort: {weightSeries[weightSeries.length - 1].avg7d} kg
            </span>
          )}
        </div>

        {weightSeries.length >= 2 ? (
          <svg viewBox="0 0 300 90" className="w-full h-24 bg-slate-900/70 rounded-xl p-2">
            {(() => {
              const vals = weightSeries.slice(-14).map((p) => p.avg7d);
              const minV = Math.min(...vals) - 0.5;
              const maxV = Math.max(...vals) + 0.5;
              const span = Math.max(0.5, maxV - minV);
              const pts = vals
                .map((v, idx) => {
                  const x = 14 + (idx / Math.max(1, vals.length - 1)) * 272;
                  const y = 76 - ((v - minV) / span) * 62;
                  return `${x},${y}`;
                })
                .join(' ');
              return (
                <>
                  <polyline fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" points={pts} />
                  <text x="10" y="14" fill="#94A3B8" fontSize="9">{maxV.toFixed(1)} kg</text>
                  <text x="10" y="84" fill="#94A3B8" fontSize="9">{minV.toFixed(1)} kg</text>
                </>
              );
            })()}
          </svg>
        ) : (
          <div className="text-xs text-slate-400 bg-slate-900/60 rounded-xl p-3">
            {lang === 'tr'
              ? '7 günlük hareketli ortalama grafiği için en az 2 kilo ölçümü kaydet.'
              : 'Log at least 2 weigh-ins to view your 7-day moving average trend.'}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            step="0.1"
            value={weightKg}
            onChange={(e) => setWeightKg(e.target.value)}
            placeholder={lang === 'tr' ? 'Kilo (kg)' : 'Weight (kg)'}
            className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
          />
          <input
            type="number"
            step="0.5"
            value={waistCm}
            onChange={(e) => setWaistCm(e.target.value)}
            placeholder={lang === 'tr' ? 'Bel (cm - ops.)' : 'Waist (cm - opt.)'}
            className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
          />
          <input
            type="number"
            step="0.5"
            value={neckCm}
            onChange={(e) => setNeckCm(e.target.value)}
            placeholder={lang === 'tr' ? 'Boyun (cm - ops.)' : 'Neck (cm - opt.)'}
            className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
          />
          {state.profile.gender === 'female' ? (
            <input
              type="number"
              step="0.5"
              value={hipCm}
              onChange={(e) => setHipCm(e.target.value)}
              placeholder={lang === 'tr' ? 'Kalça (cm - ops.)' : 'Hip (cm - opt.)'}
              className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
            />
          ) : (
            <button
              type="button"
              onClick={handleLogMeasurement}
              className="rounded-xl bg-emerald-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" /> {t(lang, 'save')}
            </button>
          )}
        </div>
        {state.profile.gender === 'female' && (
          <button
            type="button"
            onClick={handleLogMeasurement}
            className="w-full py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
          >
            {t(lang, 'save')}
          </button>
        )}

        {state.measurements[0]?.bodyFatPct && (
          <div className="text-xs text-sky-300">
            US Navy {lang === 'tr' ? 'Tahmini Yağ Oranı' : 'Est. Body Fat'}:{' '}
            <strong>%{state.measurements[0].bodyFatPct}</strong>
          </div>
        )}
      </div>

      {/* Pro 1RM Strength History */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-orange-400" />
            {lang === 'tr' ? 'Egzersiz Bazlı 1RM Geçmişi' : 'Exercise 1RM History'}
          </h3>
          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-black">
            PRO
          </span>
        </div>

        {isPro ? (
          <>
            <select
              value={selected1rmExercise}
              onChange={(e) => setSelected1rmExercise(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
            >
              {['barbell_bench_press', 'barbell_squat', 'romanian_deadlift', 'dumbbell_bench_press', 'goblet_squat', 'dumbbell_row'].map(
                (id) => (
                  <option key={id} value={id}>
                    {lang === 'tr' ? EXERCISES_BY_ID[id]?.nameTr : EXERCISES_BY_ID[id]?.nameEn}
                  </option>
                )
              )}
            </select>
            {e1rmSeries.length > 0 ? (
              <div className="space-y-1">
                {e1rmSeries.slice(-5).map((pt, i) => (
                  <div key={i} className="flex justify-between text-xs px-2.5 py-1.5 rounded-lg bg-slate-900">
                    <span className="text-slate-400">{pt.date}</span>
                    <span className="font-black text-emerald-400">1RM: {pt.e1rm} kg</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-400">
                {lang === 'tr'
                  ? 'Bu hareket için ağırlık kaydettiğinde tahmini 1RM gelişimin burada çizilir.'
                  : 'Log weighted sets for this lift to plot your estimated 1RM progression.'}
              </div>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={onUpgradeClick}
            className="w-full py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Lock className="w-3.5 h-3.5" />
            {lang === 'tr'
              ? 'Egzersiz bazlı uzun dönem 1RM grafikleri Pro ile açılır'
              : 'Unlock long-term 1RM progression charts with Pro'}
          </button>
        )}
      </div>

      {/* 16 Achievement Badges */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <Award className="w-4 h-4 text-emerald-400" />
            {t(lang, 'badgesTitle')}
          </h3>
          <span className="text-xs text-slate-400">
            {unlockedCount}/{badges.length}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {badges.map((b) => (
            <div
              key={b.id}
              title={lang === 'tr' ? b.descTr : b.descEn}
              className={`p-2 rounded-xl border text-center ${
                b.unlocked
                  ? 'bg-emerald-500/15 border-emerald-500/40'
                  : 'bg-slate-900/60 border-slate-800 opacity-45 grayscale'
              }`}
            >
              <div className="text-xl">{b.icon}</div>
              <div className="text-[10px] font-bold text-slate-200 mt-1 leading-tight">
                {lang === 'tr' ? b.titleTr : b.titleEn}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
