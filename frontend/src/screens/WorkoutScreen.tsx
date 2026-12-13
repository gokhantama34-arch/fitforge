import React, { useMemo, useState } from 'react';
import { Lock, Play, Plus, Search, Trash2 } from 'lucide-react';
import type { CustomRoutine, ProgramDay } from '../types/domain';
import { useAppStore, canAccessProgram } from '../store/useAppStore';
import { PROGRAMS } from '../data/programs';
import { EXERCISES, EXERCISES_BY_ID } from '../data/exercises';
import { ExerciseDemoSvg } from '../components/ExerciseDemoSvg';
import { t } from '../i18n/translations';

interface Props {
  onStartDay: (programId: string | undefined, day: ProgramDay) => void;
  onUpgradeClick: () => void;
}

export const WorkoutScreen: React.FC<Props> = ({ onStartDay, onUpgradeClick }) => {
  const { state, user, debugProPreview, updateProfile, saveCustomRoutine, deleteCustomRoutine } =
    useAppStore();
  const lang = state.profile.language;

  const [subTab, setSubTab] = useState<'programs' | 'routines' | 'library'>('programs');
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<string>('all');

  // Routine builder state
  const [creatingRoutine, setCreatingRoutine] = useState(false);
  const [routineName, setRoutineName] = useState('');
  const [routineMode, setRoutineMode] = useState<CustomRoutine['mode']>('strength');
  const [pickedIds, setPickedIds] = useState<string[]>(['push_up', 'bodyweight_squat', 'plank']);

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return EXERCISES.filter((ex) => {
      if (muscleFilter !== 'all' && ex.primaryMuscle !== muscleFilter) return false;
      if (!q) return true;
      return ex.nameTr.toLowerCase().includes(q) || ex.nameEn.toLowerCase().includes(q);
    });
  }, [search, muscleFilter]);

  const handleSaveRoutine = () => {
    if (!routineName.trim() || pickedIds.length === 0) return;
    const routine: CustomRoutine = {
      id: `cr_${Date.now()}`,
      name: routineName.trim(),
      mode: routineMode,
      exercises: pickedIds.map((id) => {
        const def = EXERCISES_BY_ID[id];
        return {
          exerciseId: id,
          sets: def?.defaultSets ?? 3,
          repMin: def?.defaultRepMin ?? 10,
          repMax: def?.defaultRepMax ?? 14,
          durationSec: def?.defaultDurationSec,
          restSec: def?.defaultRestSec ?? 60,
        };
      }),
      updatedAt: new Date().toISOString(),
    };
    saveCustomRoutine(routine);
    setRoutineName('');
    setCreatingRoutine(false);
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-black text-white">{t(lang, 'navWorkout')}</h1>
        <label className="flex items-center gap-1.5 text-xs text-sky-300 font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={state.profile.lowImpactOnly}
            onChange={(e) => updateProfile({ lowImpactOnly: e.target.checked })}
            className="accent-sky-400"
          />
          {t(lang, 'lowImpactMode')}
        </label>
      </div>

      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#111827] border border-slate-800">
        {(
          [
            { id: 'programs', label: t(lang, 'programs') },
            { id: 'routines', label: t(lang, 'customRoutines') },
            { id: 'library', label: t(lang, 'exerciseLibrary') },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`py-2 rounded-xl text-[11px] font-bold transition-colors ${
              subTab === tab.id ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'programs' && (
        <div className="space-y-3">
          {PROGRAMS.map((prog) => {
            const unlocked = canAccessProgram(prog, user, debugProPreview);
            const isActive = state.profile.activeProgramId === prog.id;
            return (
              <div
                key={prog.id}
                className={`rounded-2xl bg-[#111827] border p-4 ${
                  isActive ? 'border-emerald-500/60' : 'border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          prog.tier === 'pro'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {prog.tier === 'pro' ? t(lang, 'proBadge') : t(lang, 'freeBadge')}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {prog.daysPerWeek} {lang === 'tr' ? 'gün/hafta' : 'days/wk'} · 28 {lang === 'tr' ? 'gün' : 'days'}
                      </span>
                    </div>
                    <h3 className="text-sm font-black text-white mt-1.5">
                      {lang === 'tr' ? prog.titleTr : prog.titleEn}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {lang === 'tr' ? prog.subtitleTr : prog.subtitleEn}
                    </p>
                  </div>
                  {unlocked && !isActive && (
                    <button
                      type="button"
                      onClick={() => updateProfile({ activeProgramId: prog.id })}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 text-[11px] font-bold text-slate-200 shrink-0"
                    >
                      {lang === 'tr' ? 'Aktif Et' : 'Set Active'}
                    </button>
                  )}
                </div>

                {unlocked ? (
                  <div className="mt-3 space-y-1.5">
                    {prog.days.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-800/80"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-100 truncate">
                            {lang === 'tr' ? d.titleTr : d.titleEn}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {d.exercises.length} {lang === 'tr' ? 'hareket' : 'ex'} · ~{d.estMinutes} dk · {d.mode.toUpperCase()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onStartDay(prog.id, d)}
                          className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 shrink-0"
                        >
                          <Play className="w-4 h-4 fill-current" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onUpgradeClick}
                    className="mt-3 w-full py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-black flex items-center justify-center gap-1.5"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    {t(lang, 'upgradePro')}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'routines' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setCreatingRoutine((v) => !v)}
            className="w-full py-3 rounded-2xl bg-emerald-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            {t(lang, 'createRoutine')} ({lang === 'tr' ? 'Sınırsız & Ücretsiz' : 'Unlimited Free'})
          </button>

          {creatingRoutine && (
            <div className="rounded-2xl bg-[#111827] border border-emerald-500/40 p-4 space-y-3">
              <input
                value={routineName}
                onChange={(e) => setRoutineName(e.target.value)}
                placeholder={lang === 'tr' ? 'Rutin adı (Örn: Göğüs + Core)' : 'Routine name'}
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
              />
              <div className="flex gap-1.5 overflow-x-auto">
                {(['strength', 'hiit', 'emom', 'amrap', 'tabata'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setRoutineMode(m)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase ${
                      routineMode === m ? 'bg-orange-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="max-h-44 overflow-y-auto space-y-1">
                {EXERCISES.map((ex) => {
                  const picked = pickedIds.includes(ex.id);
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() =>
                        setPickedIds((prev) =>
                          picked ? prev.filter((i) => i !== ex.id) : [...prev, ex.id]
                        )
                      }
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex justify-between ${
                        picked ? 'bg-emerald-500/20 text-emerald-200 font-bold' : 'bg-slate-900 text-slate-400'
                      }`}
                    >
                      <span>{lang === 'tr' ? ex.nameTr : ex.nameEn}</span>
                      <span>{picked ? '✓' : '+'}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={handleSaveRoutine}
                className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
              >
                {t(lang, 'save')} ({pickedIds.length})
              </button>
            </div>
          )}

          {state.customRoutines.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400 rounded-2xl bg-[#111827] border border-slate-800">
              {lang === 'tr'
                ? 'Henüz özel rutinin yok. Strive/Hevy tarzı sınırsız özel programını ücretsiz oluştur!'
                : 'No custom routines yet. Create unlimited routines for free!'}
            </div>
          ) : (
            state.customRoutines.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl bg-[#111827] border border-slate-800 p-3.5 flex items-center justify-between"
              >
                <div>
                  <div className="text-sm font-black text-white">{r.name}</div>
                  <div className="text-xs text-slate-400">
                    {r.exercises.length} {lang === 'tr' ? 'hareket' : 'exercises'} · {r.mode.toUpperCase()}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onStartDay(undefined, {
                        id: r.id,
                        dayNumber: 1,
                        titleTr: r.name,
                        titleEn: r.name,
                        mode: r.mode,
                        estMinutes: r.exercises.length * 5,
                        exercises: r.exercises,
                      })
                    }
                    className="p-2.5 rounded-xl bg-emerald-500 text-slate-950"
                  >
                    <Play className="w-4 h-4 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCustomRoutine(r.id)}
                    className="p-2.5 rounded-xl bg-slate-800 text-red-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'library' && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'tr' ? '72 hareket içinde ara...' : 'Search 72 exercises...'}
              className="w-full rounded-xl bg-[#111827] border border-slate-800 pl-9 pr-3 py-2.5 text-sm text-white"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {['all', 'chest', 'back', 'shoulders', 'biceps', 'triceps', 'core', 'quads', 'hamstrings', 'glutes', 'calves'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMuscleFilter(m)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 capitalize ${
                  muscleFilter === m ? 'bg-emerald-500 text-slate-950' : 'bg-[#111827] text-slate-400 border border-slate-800'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            {filteredExercises.map((ex) => (
              <div
                key={ex.id}
                className="rounded-2xl bg-[#111827] border border-slate-800 p-3 flex items-start gap-3"
              >
                <ExerciseDemoSvg pose={ex.svgPose} size={64} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-white">
                    {lang === 'tr' ? ex.nameTr : ex.nameEn}
                  </div>
                  <div className="text-[11px] text-emerald-400 capitalize">
                    {ex.primaryMuscle} · {ex.equipment.join(', ')}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {lang === 'tr' ? ex.instructionsTr[0] : ex.instructionsEn[0]}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
