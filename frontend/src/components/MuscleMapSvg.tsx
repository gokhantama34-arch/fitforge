import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import type { Language, MuscleGroup, MuscleRecoveryStatus } from '../types/domain';
import { t } from '../i18n/translations';

interface Props {
  recoveryMap: Record<MuscleGroup, MuscleRecoveryStatus>;
  lang: Language;
  canViewDetails: boolean;
  onUpgradeClick: () => void;
}

const MUSCLE_LABELS: Record<MuscleGroup, { tr: string; en: string }> = {
  chest: { tr: 'Göğüs', en: 'Chest' },
  back: { tr: 'Sırt & Kanat', en: 'Back & Lats' },
  shoulders: { tr: 'Omuz', en: 'Shoulders' },
  biceps: { tr: 'Biceps', en: 'Biceps' },
  triceps: { tr: 'Triceps', en: 'Triceps' },
  forearms: { tr: 'Ön Kol', en: 'Forearms' },
  core: { tr: 'Karın / Core', en: 'Abs / Core' },
  quads: { tr: 'Ön Bacak (Quads)', en: 'Quadriceps' },
  hamstrings: { tr: 'Arka Bacak', en: 'Hamstrings' },
  glutes: { tr: 'Kalça (Glutes)', en: 'Glutes' },
  calves: { tr: 'Baldır', en: 'Calves' },
};

function statusFill(status: MuscleRecoveryStatus['status']): string {
  if (status === 'fatigued') return '#EF4444';
  if (status === 'recovering') return '#F59E0B';
  return '#10B981';
}

export const MuscleMapSvg: React.FC<Props> = ({
  recoveryMap,
  lang,
  canViewDetails,
  onUpgradeClick,
}) => {
  const [selected, setSelected] = useState<MuscleGroup>('chest');
  const sel = recoveryMap[selected];

  const fillFor = (m: MuscleGroup) => statusFill(recoveryMap[m].status);
  const strokeFor = (m: MuscleGroup) => (selected === m ? '#F8FAFC' : '#090D16');

  return (
    <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold text-slate-100">{t(lang, 'muscleRecoveryMap')}</h3>
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />{t(lang, 'ready')}</span>
          <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-amber-500 inline-block" />{t(lang, 'recovering')}</span>
          <span className="flex items-center gap-1"><i className="w-2 h-2 rounded-full bg-red-500 inline-block" />{t(lang, 'fatigued')}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 items-center">
        {/* FRONT BODY */}
        <div className="flex flex-col items-center">
          <span className="text-[11px] uppercase tracking-wider text-slate-400 mb-1">{t(lang, 'frontBody')}</span>
          <svg viewBox="0 0 180 320" className="w-full max-w-[155px] h-auto select-none">
            <circle cx="90" cy="28" r="18" fill="#1E293B" stroke="#334155" strokeWidth="2" />
            <rect x="81" y="45" width="18" height="14" rx="5" fill="#1E293B" />
            {/* Shoulders */}
            <ellipse cx="49" cy="74" rx="14" ry="12" fill={fillFor('shoulders')} stroke={strokeFor('shoulders')} strokeWidth="2" className="cursor-pointer transition-opacity hover:opacity-90" onClick={() => setSelected('shoulders')} />
            <ellipse cx="131" cy="74" rx="14" ry="12" fill={fillFor('shoulders')} stroke={strokeFor('shoulders')} strokeWidth="2" className="cursor-pointer transition-opacity hover:opacity-90" onClick={() => setSelected('shoulders')} />
            {/* Chest */}
            <path d="M62 63 Q90 58 118 63 L115 95 Q90 100 65 95 Z" fill={fillFor('chest')} stroke={strokeFor('chest')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('chest')} />
            {/* Biceps */}
            <rect x="36" y="88" width="15" height="36" rx="7" fill={fillFor('biceps')} stroke={strokeFor('biceps')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('biceps')} />
            <rect x="129" y="88" width="15" height="36" rx="7" fill={fillFor('biceps')} stroke={strokeFor('biceps')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('biceps')} />
            {/* Forearms */}
            <rect x="32" y="128" width="13" height="38" rx="6" fill={fillFor('forearms')} stroke={strokeFor('forearms')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('forearms')} />
            <rect x="135" y="128" width="13" height="38" rx="6" fill={fillFor('forearms')} stroke={strokeFor('forearms')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('forearms')} />
            {/* Core */}
            <rect x="68" y="100" width="44" height="58" rx="10" fill={fillFor('core')} stroke={strokeFor('core')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('core')} />
            <line x1="90" y1="104" x2="90" y2="154" stroke="#090D16" strokeWidth="1.5" opacity="0.55" />
            <line x1="72" y1="119" x2="108" y2="119" stroke="#090D16" strokeWidth="1.5" opacity="0.55" />
            <line x1="72" y1="137" x2="108" y2="137" stroke="#090D16" strokeWidth="1.5" opacity="0.55" />
            {/* Quads */}
            <path d="M62 164 L87 164 L84 236 L62 234 Z" fill={fillFor('quads')} stroke={strokeFor('quads')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('quads')} />
            <path d="M93 164 L118 164 L118 234 L96 236 Z" fill={fillFor('quads')} stroke={strokeFor('quads')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('quads')} />
            {/* Calves (front lower legs) */}
            <rect x="65" y="242" width="17" height="56" rx="8" fill={fillFor('calves')} stroke={strokeFor('calves')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('calves')} />
            <rect x="98" y="242" width="17" height="56" rx="8" fill={fillFor('calves')} stroke={strokeFor('calves')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('calves')} />
          </svg>
        </div>

        {/* BACK BODY */}
        <div className="flex flex-col items-center">
          <span className="text-[11px] uppercase tracking-wider text-slate-400 mb-1">{t(lang, 'backBody')}</span>
          <svg viewBox="0 0 180 320" className="w-full max-w-[155px] h-auto select-none">
            <circle cx="90" cy="28" r="18" fill="#1E293B" stroke="#334155" strokeWidth="2" />
            <rect x="81" y="45" width="18" height="14" rx="5" fill="#1E293B" />
            {/* Rear Shoulders */}
            <ellipse cx="49" cy="74" rx="14" ry="12" fill={fillFor('shoulders')} stroke={strokeFor('shoulders')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('shoulders')} />
            <ellipse cx="131" cy="74" rx="14" ry="12" fill={fillFor('shoulders')} stroke={strokeFor('shoulders')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('shoulders')} />
            {/* Back / Lats */}
            <path d="M60 60 L120 60 L110 144 L70 144 Z" fill={fillFor('back')} stroke={strokeFor('back')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('back')} />
            {/* Triceps */}
            <rect x="36" y="88" width="15" height="36" rx="7" fill={fillFor('triceps')} stroke={strokeFor('triceps')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('triceps')} />
            <rect x="129" y="88" width="15" height="36" rx="7" fill={fillFor('triceps')} stroke={strokeFor('triceps')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('triceps')} />
            {/* Forearms */}
            <rect x="32" y="128" width="13" height="38" rx="6" fill={fillFor('forearms')} stroke={strokeFor('forearms')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('forearms')} />
            <rect x="135" y="128" width="13" height="38" rx="6" fill={fillFor('forearms')} stroke={strokeFor('forearms')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('forearms')} />
            {/* Glutes */}
            <path d="M62 148 L118 148 L120 184 Q90 192 60 184 Z" fill={fillFor('glutes')} stroke={strokeFor('glutes')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('glutes')} />
            {/* Hamstrings */}
            <rect x="63" y="188" width="23" height="50" rx="9" fill={fillFor('hamstrings')} stroke={strokeFor('hamstrings')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('hamstrings')} />
            <rect x="94" y="188" width="23" height="50" rx="9" fill={fillFor('hamstrings')} stroke={strokeFor('hamstrings')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('hamstrings')} />
            {/* Calves */}
            <rect x="65" y="244" width="18" height="54" rx="9" fill={fillFor('calves')} stroke={strokeFor('calves')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('calves')} />
            <rect x="97" y="244" width="18" height="54" rx="9" fill={fillFor('calves')} stroke={strokeFor('calves')} strokeWidth="2" className="cursor-pointer" onClick={() => setSelected('calves')} />
          </svg>
        </div>
      </div>

      {/* Selected Muscle Inspector */}
      <div className="mt-3 rounded-xl bg-slate-900/90 border border-slate-800 p-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-bold text-white">{MUSCLE_LABELS[selected][lang]}</div>
            <div className="text-xs text-slate-400">
              {lang === 'tr' ? `Haftalık hacim: ${sel.weeklySets} set` : `Weekly volume: ${sel.weeklySets} sets`}
            </div>
          </div>
          <span
            className="px-2.5 py-1 rounded-full text-xs font-bold"
            style={{ backgroundColor: `${statusFill(sel.status)}22`, color: statusFill(sel.status) }}
          >
            {sel.status === 'ready'
              ? t(lang, 'ready')
              : sel.status === 'recovering'
              ? t(lang, 'recovering')
              : t(lang, 'fatigued')}
          </span>
        </div>

        {canViewDetails ? (
          <div className="mt-2.5">
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">{lang === 'tr' ? 'İyileşme Skoru' : 'Recovery Score'}</span>
              <span className="font-bold text-slate-100">
                %{sel.recoveryPct}{' '}
                {sel.hoursUntilReady > 0
                  ? lang === 'tr'
                    ? `(~${sel.hoursUntilReady}s kaldı)`
                    : `(~${sel.hoursUntilReady}h left)`
                  : ''}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${sel.recoveryPct}%`, backgroundColor: statusFill(sel.status) }}
              />
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onUpgradeClick}
            className="mt-2.5 w-full flex items-center justify-between px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold"
          >
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              {lang === 'tr'
                ? '72s detaylı iyileşme % ve kalan saat analizi Pro ile açılır'
                : 'Unlock exact 72h recovery % & hours remaining with Pro'}
            </span>
            <span className="underline">{t(lang, 'proBadge')}</span>
          </button>
        )}
      </div>
    </div>
  );
};
