import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Flame,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Share2,
  SkipForward,
  Trophy,
  Volume2,
  X,
} from 'lucide-react';
import type {
  LoggedExercise,
  ProgramDay,
  SetType,
  WorkoutLog,
  WorkoutSet,
} from '../types/domain';
import { useAppStore } from '../store/useAppStore';
import { EXERCISES_BY_ID } from '../data/exercises';
import { adaptWorkoutDay } from '../data/programs';
import { suggestNextTarget } from '../engines/overload';
import { ExerciseDemoSvg } from '../components/ExerciseDemoSvg';
import { generateAndShareWorkoutCard } from '../components/ShareWorkoutCard';
import { nativeBridge } from '../services/nativeBridge';
import { t } from '../i18n/translations';

interface Props {
  programId?: string;
  day: ProgramDay;
  onClose: () => void;
}

const SET_TYPE_BADGE: Record<SetType, { label: string; cls: string }> = {
  warmup: { label: 'W', cls: 'bg-sky-500/20 text-sky-300' },
  normal: { label: 'N', cls: 'bg-slate-800 text-slate-300' },
  drop: { label: 'D', cls: 'bg-purple-500/20 text-purple-300' },
  superset: { label: 'S', cls: 'bg-orange-500/20 text-orange-300' },
  failure: { label: 'F', cls: 'bg-red-500/20 text-red-300' },
};

const SET_TYPE_ORDER: SetType[] = ['normal', 'warmup', 'drop', 'superset', 'failure'];

export const ActiveSessionModal: React.FC<Props> = ({ programId, day, onClose }) => {
  const { state, addWorkoutLog } = useAppStore();
  const lang = state.profile.language;

  const [lowImpactOverride, setLowImpactOverride] = useState(state.profile.lowImpactOnly);
  const [homeOverride, setHomeOverride] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [startedAt] = useState(() => new Date().toISOString());
  const [elapsedSec, setElapsedSec] = useState(0);

  // Rest countdown timer
  const [restSecLeft, setRestSecLeft] = useState(0);

  // HIIT / Timed active exercise countdown
  const [hiitIdx, setHiitIdx] = useState(0);
  const [hiitPhase, setHiitPhase] = useState<'work' | 'rest'>('work');
  const [hiitRunning, setHiitRunning] = useState(false);
  const [hiitSecLeft, setHiitSecLeft] = useState(() =>
    day.mode === 'tabata' ? 20 : day.exercises[0]?.durationSec ?? 40
  );
  const [confirmExit, setConfirmExit] = useState(false);

  const [finishedLog, setFinishedLog] = useState<WorkoutLog | null>(null);
  const [sharing, setSharing] = useState(false);

  const adaptedSlots = useMemo(
    () =>
      adaptWorkoutDay(
        day,
        homeOverride ? ['bodyweight'] : state.profile.equipment,
        lowImpactOverride
      ),
    [day, homeOverride, lowImpactOverride, state.profile.equipment]
  );

  // Build initial editable workout sets using Progressive Overload history
  const [entries, setEntries] = useState<LoggedExercise[]>(() =>
    adaptedSlots.map((slot) => {
      const def = EXERCISES_BY_ID[slot.exerciseId];
      const prevSets: WorkoutSet[] = [];
      for (const w of state.workouts) {
        const found = w.exercises.find((e) => e.exerciseId === slot.exerciseId);
        if (found) {
          prevSets.push(...found.sets);
          break;
        }
      }
      const suggestion = def
        ? suggestNextTarget(def, prevSets, slot.repMin, slot.repMax)
        : { suggestedWeightKg: 0, suggestedReps: slot.repMin };

      return {
        exerciseId: slot.exerciseId,
        sets: Array.from({ length: slot.sets }, (_, i) => ({
          id: `${slot.exerciseId}_${i}_${Date.now()}`,
          type: slot.setType || 'normal',
          weightKg: suggestion.suggestedWeightKg,
          reps: suggestion.suggestedReps,
          durationSec: slot.durationSec,
          rpe: 8,
          completed: false,
        })),
      };
    })
  );

  // Sync adapted swaps if user toggles Home / Low-impact mid-session
  useEffect(() => {
    setEntries((prev) =>
      adaptedSlots.map((slot, idx) => {
        const existing = prev[idx];
        if (existing && existing.exerciseId === slot.exerciseId) return existing;
        const def = EXERCISES_BY_ID[slot.exerciseId];
        return {
          exerciseId: slot.exerciseId,
          sets: Array.from({ length: slot.sets }, (_, i) => ({
            id: `${slot.exerciseId}_${i}_${Date.now()}`,
            type: slot.setType || 'normal',
            weightKg: def?.isBodyweight ? 0 : existing?.sets[i]?.weightKg ?? 10,
            reps: slot.repMin,
            durationSec: slot.durationSec,
            rpe: 8,
            completed: false,
          })),
        };
      })
    );
  }, [adaptedSlots]);

  // Session elapsed clock
  useEffect(() => {
    if (finishedLog) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [finishedLog]);

  // Rest timer countdown
  useEffect(() => {
    if (restSecLeft <= 0) return;
    const id = window.setInterval(() => {
      setRestSecLeft((prev) => {
        if (prev <= 1) {
          nativeBridge.haptic('success');
          nativeBridge.stopForegroundTimer();
          if (voiceEnabled) {
            nativeBridge.speak(
              lang === 'tr' ? 'Dinlenme bitti, sıradaki sete başla!' : 'Rest complete, start your next set!',
              lang
            );
          }
          return 0;
        }
        if (prev <= 4 && voiceEnabled) {
          nativeBridge.speak(String(prev - 1), lang);
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restSecLeft, voiceEnabled, lang]);

  // HIIT / EMOM / Tabata live timer
  const isTimedMode = day.mode !== 'strength';
  useEffect(() => {
    if (!isTimedMode || !hiitRunning || finishedLog) return;
    const id = window.setInterval(() => {
      setHiitSecLeft((sec) => {
        if (sec <= 4 && sec > 1 && voiceEnabled) {
          nativeBridge.speak(String(sec - 1), lang);
        }
        if (sec <= 1) {
          nativeBridge.haptic('medium');
          if (hiitPhase === 'work') {
            let allDoneAfter = false;
            setEntries((prev) => {
              const updated = prev.map((e, idx) => {
                if (idx !== hiitIdx) return e;
                const firstUnchecked = e.sets.findIndex((s) => !s.completed);
                if (firstUnchecked === -1) return e;
                return {
                  ...e,
                  sets: e.sets.map((s, si) => (si === firstUnchecked ? { ...s, completed: true } : s)),
                };
              });
              allDoneAfter = updated.every((e) => e.sets.every((s) => s.completed));
              return updated;
            });
            if (allDoneAfter) {
              setHiitRunning(false);
              nativeBridge.stopForegroundTimer();
              if (voiceEnabled) {
                nativeBridge.speak(
                  lang === 'tr' ? 'Tüm setler tamamlandı, harikasın!' : 'All sets complete, great work!',
                  lang
                );
              }
              return 0;
            }
            const rest = day.mode === 'tabata' ? 10 : Math.max(15, adaptedSlots[hiitIdx]?.restSec ?? 25);
            setHiitPhase('rest');
            nativeBridge.startForegroundTimer(
              `${day.mode.toUpperCase()} — ${lang === 'tr' ? 'Dinlen' : 'Rest'}`,
              rest
            );
            if (voiceEnabled) nativeBridge.speak(lang === 'tr' ? 'Dinlen' : 'Rest', lang);
            return rest;
          } else {
            const nextIdx = (hiitIdx + 1) % entries.length;
            setHiitIdx(nextIdx);
            setHiitPhase('work');
            const work = day.mode === 'tabata' ? 20 : adaptedSlots[nextIdx]?.durationSec ?? 40;
            const def = EXERCISES_BY_ID[entries[nextIdx]?.exerciseId];
            nativeBridge.startForegroundTimer(
              `${day.mode.toUpperCase()} — ${def ? (lang === 'tr' ? def.nameTr : def.nameEn) : ''}`,
              work
            );
            if (voiceEnabled && def) {
              nativeBridge.speak(
                `${lang === 'tr' ? 'Başla' : 'Go'}: ${lang === 'tr' ? def.nameTr : def.nameEn}`,
                lang
              );
            }
            return work;
          }
        }
        return sec - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isTimedMode, hiitRunning, hiitPhase, hiitIdx, entries, adaptedSlots, day.mode, voiceEnabled, lang, finishedLog]);

  const updateSet = (exIdx: number, setIdx: number, patch: Partial<WorkoutSet>) => {
    setEntries((prev) =>
      prev.map((entry, ei) => {
        if (ei !== exIdx) return entry;
        return {
          ...entry,
          sets: entry.sets.map((s, si) => (si === setIdx ? { ...s, ...patch } : s)),
        };
      })
    );
  };

  const toggleSetComplete = (exIdx: number, setIdx: number) => {
    const current = entries[exIdx].sets[setIdx];
    const nextDone = !current.completed;
    updateSet(exIdx, setIdx, { completed: nextDone });
    if (nextDone) {
      nativeBridge.haptic('light');
      const rest = adaptedSlots[exIdx]?.restSec ?? 60;
      if (rest > 0) {
        setRestSecLeft(rest);
        nativeBridge.startForegroundTimer(
          `${t(lang, 'restTimer')} — ${day.titleTr}`,
          rest
        );
      }
    }
  };

  const addSetToExercise = (exIdx: number) => {
    setEntries((prev) =>
      prev.map((entry, ei) => {
        if (ei !== exIdx) return entry;
        const last = entry.sets[entry.sets.length - 1];
        return {
          ...entry,
          sets: [
            ...entry.sets,
            {
              id: `${entry.exerciseId}_${entry.sets.length}_${Date.now()}`,
              type: 'normal',
              weightKg: last?.weightKg ?? 0,
              reps: last?.reps ?? 10,
              rpe: last?.rpe ?? 8,
              completed: false,
            },
          ],
        };
      })
    );
  };

  const handleFinish = () => {
    nativeBridge.stopForegroundTimer();
    let totalVolumeKg = 0;
    let totalMetWeighted = 0;
    let doneCount = 0;

    for (const ex of entries) {
      const def = EXERCISES_BY_ID[ex.exerciseId];
      for (const s of ex.sets) {
        if (!s.completed) continue;
        doneCount += 1;
        if (s.type !== 'warmup') {
          totalVolumeKg += s.weightKg * s.reps;
        }
        totalMetWeighted += def?.metValue ?? 5;
      }
    }

    const avgMet = doneCount > 0 ? totalMetWeighted / doneCount : 5.5;
    const durationMin = Math.max(1, elapsedSec / 60);
    const estimatedKcal = Math.round(
      ((avgMet * 3.5 * state.profile.weightKg) / 200) * Math.max(durationMin, doneCount * 1.1)
    );

    const saved = addWorkoutLog({
      id: `w_${Date.now()}`,
      programId,
      dayId: day.id,
      title: lang === 'tr' ? day.titleTr : day.titleEn,
      mode: day.mode,
      startedAt,
      finishedAt: new Date().toISOString(),
      durationSec: Math.max(60, elapsedSec),
      estimatedKcal,
      totalVolumeKg: Math.round(totalVolumeKg),
      exercises: entries,
    });

    nativeBridge.haptic('success');
    setFinishedLog(saved);
  };

  const formatMMSS = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  if (finishedLog) {
    return (
      <div className="fixed inset-0 z-50 bg-[#090D16] flex flex-col justify-between p-5 max-w-md mx-auto">
        <div className="space-y-4 pt-6 text-center">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
            <Trophy className="w-8 h-8 text-emerald-400" />
          </div>
          <h2 className="text-2xl font-black text-white">
            {lang === 'tr' ? 'Antrenman Tamamlandı!' : 'Workout Complete!'}
          </h2>
          <p className="text-sm text-slate-400">{finishedLog.title}</p>

          <div className="grid grid-cols-3 gap-2.5 pt-2">
            <div className="p-3 rounded-2xl bg-[#111827] border border-slate-800">
              <div className="text-[11px] text-slate-400">{lang === 'tr' ? 'Süre' : 'Time'}</div>
              <div className="text-lg font-black text-sky-400">{Math.round(finishedLog.durationSec / 60)} dk</div>
            </div>
            <div className="p-3 rounded-2xl bg-[#111827] border border-slate-800">
              <div className="text-[11px] text-slate-400">{lang === 'tr' ? 'Hacim' : 'Volume'}</div>
              <div className="text-lg font-black text-emerald-400">{finishedLog.totalVolumeKg} kg</div>
            </div>
            <div className="p-3 rounded-2xl bg-[#111827] border border-slate-800">
              <div className="text-[11px] text-slate-400">{lang === 'tr' ? 'Yakım' : 'Burn'}</div>
              <div className="text-lg font-black text-orange-400">{finishedLog.estimatedKcal} kcal</div>
            </div>
          </div>

          {finishedLog.prs && finishedLog.prs.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-orange-500/15 border border-orange-500/40 text-left">
              <div className="text-xs font-black text-orange-400 mb-1">
                🏆 {t(lang, 'prUnlocked')} ({finishedLog.prs.length})
              </div>
              {finishedLog.prs.slice(0, 3).map((pr, idx) => {
                const ex = EXERCISES_BY_ID[pr.exerciseId];
                return (
                  <div key={idx} className="text-xs text-slate-200">
                    • {ex ? (lang === 'tr' ? ex.nameTr : ex.nameEn) : pr.exerciseId}:{' '}
                    <strong>{pr.newValue} kg</strong> ({pr.type.toUpperCase()})
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-2.5 safe-pb">
          <button
            type="button"
            disabled={sharing}
            onClick={async () => {
              setSharing(true);
              await generateAndShareWorkoutCard(finishedLog, lang);
              setSharing(false);
            }}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2"
          >
            <Share2 className="w-4 h-4" />
            {t(lang, 'shareCard')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 rounded-2xl bg-slate-800 text-slate-200 font-bold text-sm"
          >
            {t(lang, 'close')}
          </button>
        </div>
      </div>
    );
  }

  const hasProgress =
    elapsedSec > 30 || entries.some((e) => e.sets.some((s) => s.completed));

  const requestClose = () => {
    if (hasProgress && !confirmExit) {
      setConfirmExit(true);
      return;
    }
    nativeBridge.stopForegroundTimer();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#090D16] flex flex-col max-w-md mx-auto">
      {/* Exit confirmation banner */}
      {confirmExit && (
        <div className="bg-red-950/95 border-b border-red-500/50 px-4 py-3 flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-red-100">
            {lang === 'tr'
              ? 'Aktif antrenmandan çıkmak istiyor musun? Kaydedilmemiş setler silinir.'
              : 'Leave active workout? Unsaved sets will be lost.'}
          </span>
          <div className="flex gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmExit(false)}
              className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-bold text-white"
            >
              {lang === 'tr' ? 'Devam Et' : 'Stay'}
            </button>
            <button
              type="button"
              onClick={() => {
                nativeBridge.stopForegroundTimer();
                onClose();
              }}
              className="px-2.5 py-1 rounded-lg bg-red-600 text-xs font-black text-white"
            >
              {lang === 'tr' ? 'Çık' : 'Exit'}
            </button>
          </div>
        </div>
      )}

      {/* Top Bar */}
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-[#0B1221]">
        <button
          type="button"
          onClick={requestClose}
          className="p-2 rounded-xl bg-slate-800 text-slate-300"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="text-center">
          <div className="text-xs font-black text-white truncate max-w-[180px]">
            {lang === 'tr' ? day.titleTr : day.titleEn}
          </div>
          <div className="text-[11px] font-mono text-emerald-400">{formatMMSS(elapsedSec)}</div>
        </div>
        <button
          type="button"
          onClick={handleFinish}
          className="px-3.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
        >
          {t(lang, 'finishWorkout')}
        </button>
      </div>

      {/* Instant Swap Controls */}
      <div className="px-4 py-2 bg-[#0D1424] border-b border-slate-800 flex items-center gap-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setHomeOverride((v) => !v)}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 ${
            homeOverride ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-slate-800 text-slate-400'
          }`}
        >
          <RefreshCw className="w-3 h-3" /> {t(lang, 'homeQuickSwap')}
        </button>
        <button
          type="button"
          onClick={() => setLowImpactOverride((v) => !v)}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
            lowImpactOverride ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40' : 'bg-slate-800 text-slate-400'
          }`}
        >
          {t(lang, 'lowImpactMode')}
        </button>
        <button
          type="button"
          onClick={() => setVoiceEnabled((v) => !v)}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 ${
            voiceEnabled ? 'bg-orange-500/20 text-orange-300' : 'bg-slate-800 text-slate-500'
          }`}
        >
          <Volume2 className="w-3 h-3" /> {lang === 'tr' ? 'Sesli Koç' : 'Voice'}
        </button>
      </div>

      {/* Auto Rest Timer Banner */}
      {restSecLeft > 0 && (
        <div className="mx-4 mt-3 p-3 rounded-2xl bg-sky-500/15 border border-sky-500/40 flex items-center justify-between">
          <div>
            <div className="text-[11px] text-sky-300 font-bold">{t(lang, 'restTimer')}</div>
            <div className="text-2xl font-black font-mono text-white">{formatMMSS(restSecLeft)}</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRestSecLeft((s) => s + 15)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-xs font-bold text-slate-200"
            >
              +15s
            </button>
            <button
              type="button"
              onClick={() => {
                setRestSecLeft(0);
                nativeBridge.stopForegroundTimer();
              }}
              className="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-black"
            >
              {t(lang, 'skipRest')}
            </button>
          </div>
        </div>
      )}

      {/* HIIT / EMOM / AMRAP / Tabata Live Guided Timer */}
      {isTimedMode && entries[hiitIdx] && (
        <div className="mx-4 mt-3 p-4 rounded-2xl bg-gradient-to-br from-orange-500/20 to-[#111827] border border-orange-500/40">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-orange-400 flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" /> {day.mode.toUpperCase()} ·{' '}
              {hiitPhase === 'work' ? (lang === 'tr' ? 'ÇALIŞ!' : 'WORK!') : lang === 'tr' ? 'DİNLEN' : 'REST'}
            </span>
            <span className="text-3xl font-black font-mono text-white">{formatMMSS(hiitSecLeft)}</span>
          </div>
          <div className="flex items-center gap-3 mt-2">
            <ExerciseDemoSvg pose={EXERCISES_BY_ID[entries[hiitIdx].exerciseId]?.svgPose || 'hiit'} size={64} />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-black text-white truncate">
                {lang === 'tr'
                  ? EXERCISES_BY_ID[entries[hiitIdx].exerciseId]?.nameTr
                  : EXERCISES_BY_ID[entries[hiitIdx].exerciseId]?.nameEn}
              </div>
              <div className="flex items-center gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !hiitRunning;
                    setHiitRunning(next);
                    const def = EXERCISES_BY_ID[entries[hiitIdx].exerciseId];
                    if (next && voiceEnabled && def) {
                      nativeBridge.speak(lang === 'tr' ? def.nameTr : def.nameEn, lang);
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-orange-500 text-slate-950 text-xs font-black flex items-center gap-1"
                >
                  {hiitRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {hiitRunning ? (lang === 'tr' ? 'Duraklat' : 'Pause') : lang === 'tr' ? 'Başlat' : 'Start'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (hiitIdx + 1) % entries.length;
                    setHiitIdx(nextIdx);
                    setHiitPhase('work');
                    setHiitSecLeft(adaptedSlots[nextIdx]?.durationSec ?? 40);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1"
                >
                  <SkipForward className="w-3.5 h-3.5" /> {lang === 'tr' ? 'Sonraki' : 'Next'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Exercise Set Logger List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {entries.map((entry, exIdx) => {
          const def = EXERCISES_BY_ID[entry.exerciseId];
          const slot = adaptedSlots[exIdx];
          if (!def) return null;

          const prevSets: WorkoutSet[] = [];
          for (const w of state.workouts) {
            const found = w.exercises.find((e) => e.exerciseId === entry.exerciseId);
            if (found) {
              prevSets.push(...found.sets);
              break;
            }
          }
          const overload = suggestNextTarget(def, prevSets, slot?.repMin, slot?.repMax);

          return (
            <div key={`${entry.exerciseId}_${exIdx}`} className="rounded-2xl bg-[#111827] border border-slate-800 p-3.5">
              <div className="flex items-start gap-3 mb-2.5">
                <ExerciseDemoSvg pose={def.svgPose} size={62} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-black text-white">
                    {lang === 'tr' ? def.nameTr : def.nameEn}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {lang === 'tr' ? def.instructionsTr[0] : def.instructionsEn[0]}
                  </div>
                  {slot?.swappedFromId && (
                    <span className="inline-block mt-1 px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] font-bold">
                      {slot.swapReason === 'low_impact'
                        ? lang === 'tr' ? 'Diz dostu uyarlandı' : 'Low-impact swap'
                        : lang === 'tr' ? 'Ekipmana uyarlandı' : 'Equipment swap'}
                    </span>
                  )}
                </div>
              </div>

              {/* Progressive Overload Chip */}
              <div className="mb-2.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300">
                ⚡ {lang === 'tr' ? overload.reasonTr : overload.reasonEn}
              </div>

              {/* Set rows */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-12 gap-1 text-[10px] uppercase text-slate-500 font-bold px-1">
                  <span className="col-span-2">Set</span>
                  <span className="col-span-3 text-center">kg</span>
                  <span className="col-span-3 text-center">{def.isTimed ? 'sn' : 'Tekrar'}</span>
                  <span className="col-span-2 text-center">RPE</span>
                  <span className="col-span-2 text-center">OK</span>
                </div>
                {entry.sets.map((s, setIdx) => {
                  const badge = SET_TYPE_BADGE[s.type];
                  return (
                    <div
                      key={s.id}
                      className={`grid grid-cols-12 gap-1 items-center p-1 rounded-xl ${
                        s.completed ? 'bg-emerald-500/15 border border-emerald-500/30' : 'bg-slate-900/80'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const nextType =
                            SET_TYPE_ORDER[(SET_TYPE_ORDER.indexOf(s.type) + 1) % SET_TYPE_ORDER.length];
                          updateSet(exIdx, setIdx, { type: nextType });
                        }}
                        className={`col-span-2 py-1.5 rounded-lg text-[11px] font-black ${badge.cls}`}
                      >
                        {setIdx + 1}·{badge.label}
                      </button>

                      <input
                        type="number"
                        step="2.5"
                        min={0}
                        value={s.weightKg}
                        onChange={(e) =>
                          updateSet(exIdx, setIdx, { weightKg: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="col-span-3 bg-slate-950 rounded-lg py-1.5 text-center text-xs font-bold text-white border border-slate-800"
                      />

                      <input
                        type="number"
                        min={1}
                        value={def.isTimed ? s.durationSec ?? 40 : s.reps}
                        onChange={(e) => {
                          const val = Math.max(1, Number(e.target.value) || 1);
                          updateSet(
                            exIdx,
                            setIdx,
                            def.isTimed ? { durationSec: val } : { reps: val }
                          );
                        }}
                        className="col-span-3 bg-slate-950 rounded-lg py-1.5 text-center text-xs font-bold text-white border border-slate-800"
                      />

                      <input
                        type="number"
                        min={5}
                        max={10}
                        step="0.5"
                        value={s.rpe ?? 8}
                        onChange={(e) =>
                          updateSet(exIdx, setIdx, {
                            rpe: Math.min(10, Math.max(5, Number(e.target.value) || 8)),
                          })
                        }
                        className="col-span-2 bg-slate-950 rounded-lg py-1.5 text-center text-xs font-bold text-slate-200 border border-slate-800"
                      />

                      <button
                        type="button"
                        onClick={() => toggleSetComplete(exIdx, setIdx)}
                        className={`col-span-2 py-1.5 rounded-lg flex items-center justify-center ${
                          s.completed
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => addSetToExercise(exIdx)}
                className="mt-2 w-full py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-400 flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> {lang === 'tr' ? 'Set Ekle' : 'Add Set'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
