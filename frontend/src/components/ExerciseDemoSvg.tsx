import React from 'react';
import type { SvgPoseType } from '../types/domain';

interface Props {
  pose: SvgPoseType;
  size?: number;
}

export const ExerciseDemoSvg: React.FC<Props> = ({ pose, size = 84 }) => {
  const accent = pose === 'hiit' || pose === 'cardio' ? '#F97316' : '#10B981';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className="rounded-xl bg-slate-900 border border-slate-800 shrink-0"
    >
      <rect x="4" y="4" width="92" height="92" rx="14" fill="#0B1221" />
      <line x1="14" y1="84" x2="86" y2="84" stroke="#1E293B" strokeWidth="2.5" strokeLinecap="round" />

      {pose === 'push' && (
        <g stroke={accent} strokeWidth="4" strokeLinecap="round" fill="none">
          <circle cx="72" cy="54" r="6" fill={accent} />
          <line x1="66" y1="58" x2="22" y2="74" />
          <line x1="60" y1="60" x2="62" y2="82" />
          <path d="M52 40 L52 48 M48 44 L52 48 L56 44" stroke="#38BDF8" strokeWidth="2.5" />
        </g>
      )}

      {pose === 'pull' && (
        <g stroke={accent} strokeWidth="4" strokeLinecap="round" fill="none">
          <line x1="20" y1="20" x2="80" y2="20" stroke="#64748B" strokeWidth="4" />
          <circle cx="50" cy="40" r="6" fill={accent} />
          <line x1="34" y1="20" x2="40" y2="44" />
          <line x1="66" y1="20" x2="60" y2="44" />
          <line x1="50" y1="46" x2="50" y2="70" />
          <line x1="50" y1="70" x2="44" y2="82" />
          <line x1="50" y1="70" x2="56" y2="82" />
        </g>
      )}

      {(pose === 'squat' || pose === 'lunge') && (
        <g stroke={accent} strokeWidth="4" strokeLinecap="round" fill="none">
          <circle cx="48" cy="28" r="6" fill={accent} />
          <line x1="48" y1="34" x2="42" y2="56" />
          <line x1="42" y1="56" x2="60" y2="62" />
          <line x1="60" y1="62" x2="58" y2="82" />
          <line x1="42" y1="56" x2="30" y2="70" />
          <line x1="30" y1="70" x2="28" y2="82" />
          <line x1="46" y1="40" x2="66" y2="44" />
        </g>
      )}

      {pose === 'hinge' && (
        <g stroke={accent} strokeWidth="4" strokeLinecap="round" fill="none">
          <circle cx="68" cy="38" r="6" fill={accent} />
          <line x1="62" y1="42" x2="38" y2="54" />
          <line x1="38" y1="54" x2="44" y2="82" />
          <line x1="54" y1="46" x2="56" y2="70" />
          <circle cx="56" cy="74" r="5" fill="#F97316" stroke="none" />
        </g>
      )}

      {pose === 'plank' && (
        <g stroke={accent} strokeWidth="4" strokeLinecap="round" fill="none">
          <circle cx="74" cy="54" r="6" fill={accent} />
          <line x1="68" y1="58" x2="20" y2="76" />
          <line x1="64" y1="60" x2="64" y2="78" />
          <line x1="64" y1="78" x2="76" y2="78" />
        </g>
      )}

      {pose === 'crunch' && (
        <g stroke={accent} strokeWidth="4" strokeLinecap="round" fill="none">
          <circle cx="28" cy="56" r="6" fill={accent} />
          <path d="M33 61 Q48 76 62 72" />
          <line x1="62" y1="72" x2="72" y2="56" />
          <line x1="72" y1="56" x2="80" y2="78" />
        </g>
      )}

      {pose === 'press' && (
        <g stroke={accent} strokeWidth="4" strokeLinecap="round" fill="none">
          <circle cx="50" cy="40" r="6" fill={accent} />
          <line x1="50" y1="46" x2="50" y2="68" />
          <line x1="50" y1="68" x2="42" y2="82" />
          <line x1="50" y1="68" x2="58" y2="82" />
          <line x1="50" y1="48" x2="34" y2="26" />
          <line x1="50" y1="48" x2="66" y2="26" />
          <line x1="26" y1="22" x2="74" y2="22" stroke="#F97316" strokeWidth="4" />
        </g>
      )}

      {pose === 'curl' && (
        <g stroke={accent} strokeWidth="4" strokeLinecap="round" fill="none">
          <circle cx="48" cy="28" r="6" fill={accent} />
          <line x1="48" y1="34" x2="48" y2="64" />
          <line x1="48" y1="64" x2="42" y2="82" />
          <line x1="48" y1="64" x2="54" y2="82" />
          <line x1="48" y1="42" x2="48" y2="56" />
          <line x1="48" y1="56" x2="66" y2="48" />
          <circle cx="68" cy="47" r="4" fill="#F97316" stroke="none" />
        </g>
      )}

      {(pose === 'hiit' || pose === 'cardio' || pose === 'calf') && (
        <g stroke={accent} strokeWidth="4" strokeLinecap="round" fill="none">
          <circle cx="50" cy="24" r="6" fill={accent} />
          <line x1="50" y1="30" x2="50" y2="54" />
          <line x1="50" y1="38" x2="30" y2="26" />
          <line x1="50" y1="38" x2="70" y2="26" />
          <line x1="50" y1="54" x2="34" y2="78" />
          <line x1="50" y1="54" x2="66" y2="78" />
          <path d="M22 50 L28 44 L22 38" stroke="#38BDF8" strokeWidth="2.2" />
          <path d="M78 50 L72 44 L78 38" stroke="#38BDF8" strokeWidth="2.2" />
        </g>
      )}
    </svg>
  );
};
