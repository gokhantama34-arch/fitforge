import React, { useState } from 'react';
import { Check, ChevronRight, ShieldAlert, Flame, Dumbbell, Sparkles } from 'lucide-react';
import type {
  ActivityLevel,
  EquipmentType,
  ExperienceLevel,
  FastingProtocol,
  Gender,
  GoalMode,
  UserProfile,
} from '../types/domain';
import { calculateRecompTargets } from '../engines/recomp';
import { t } from '../i18n/translations';

interface Props {
  initialProfile: UserProfile;
  onComplete: (profile: UserProfile) => void;
}

const EQUIPMENT_OPTIONS: Array<{ id: EquipmentType; tr: string; en: string }> = [
  { id: 'bodyweight', tr: 'Ekipmansız Ev', en: 'Bodyweight Home' },
  { id: 'dumbbell', tr: 'Dambıl', en: 'Dumbbells' },
  { id: 'band', tr: 'Direnç Bandı', en: 'Resistance Band' },
  { id: 'kettlebell', tr: 'Kettlebell', en: 'Kettlebell' },
  { id: 'pullup_bench', tr: 'Barfiks / Sehpa', en: 'Pull-up / Bench' },
  { id: 'gym', tr: 'Tam Spor Salonu', en: 'Full Gym' },
];

export const OnboardingFlow: React.FC<Props> = ({ initialProfile, onComplete }) => {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<UserProfile>(initialProfile);
  const lang = draft.language;

  const toggleEq = (id: EquipmentType) => {
    setDraft((prev) => {
      const has = prev.equipment.includes(id);
      const next = has
        ? prev.equipment.filter((e) => e !== id)
        : [...prev.equipment, id];
      return { ...prev, equipment: next.length ? next : ['bodyweight'] };
    });
  };

  const targets = calculateRecompTargets(draft);

  const recommendedProgramId = draft.equipment.includes('gym')
    ? 'hybrid_fullbody_hiit_28'
    : draft.equipment.includes('dumbbell')
    ? 'home_dumbbell_recomp_28'
    : 'home_fat_loss_28';

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col justify-between p-5 max-w-md mx-auto">
      <div>
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-orange-500 flex items-center justify-center font-black text-slate-950">
              FF
            </div>
            <div>
              <div className="font-black text-lg leading-tight">FitForge</div>
              <div className="text-[11px] text-slate-400">{t(lang, 'tagline')}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setDraft((p) => ({ ...p, language: p.language === 'tr' ? 'en' : 'tr' }))
            }
            className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-bold text-slate-200"
          >
            {lang === 'tr' ? 'EN' : 'TR'}
          </button>
        </div>

        {/* Progress bars */}
        <div className="grid grid-cols-5 gap-1.5 mb-6">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-emerald-500' : 'bg-slate-800'
              }`}
            />
          ))}
        </div>

        {step === 0 && (
          <div className="space-y-4">
            <h1 className="text-2xl font-black">
              {lang === 'tr' ? 'Hedefini Seç' : 'Choose Your Goal'}
            </h1>
            <p className="text-sm text-slate-400">
              {lang === 'tr'
                ? 'Kalori döngün, protein hedefin ve 28 günlük planın buna göre bilimsel olarak hesaplanır.'
                : 'Your calorie cycling, protein target, and 28-day plan are scientifically tailored.'}
            </p>
            {(
              [
                {
                  id: 'recomp' as GoalMode,
                  titleTr: 'Yağ Yak + Kas Yap (Body Recomp)',
                  titleEn: 'Lose Fat + Build Muscle (Recomp)',
                  descTr: 'Önerilen · Kontrollü açık + yüksek protein + progresif ağırlık',
                  descEn: 'Recommended · Smart deficit + high protein + progressive overload',
                  icon: Sparkles,
                },
                {
                  id: 'cut' as GoalMode,
                  titleTr: 'Hızlı & Güvenli Yağ Yakımı (Cut)',
                  titleEn: 'Focused Fat Loss (Cut)',
                  descTr: 'Daha net kalori açığı, kas koruyan direnç + yüksek adım',
                  descEn: 'Stronger deficit with muscle-sparing resistance & steps',
                  icon: Flame,
                },
                {
                  id: 'lean_bulk' as GoalMode,
                  titleTr: 'Temiz Kas Kütlesi (Lean Bulk)',
                  titleEn: 'Lean Muscle Gain (Bulk)',
                  descTr: 'Yağlanmadan güç ve hacim artışı için kontrollü kalori fazlası',
                  descEn: 'Controlled surplus for strength & hypertrophy with minimal fat',
                  icon: Dumbbell,
                },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = draft.goalMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, goalMode: opt.id }))}
                  className={`w-full text-left p-4 rounded-2xl border transition-all ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-500 text-white'
                      : 'bg-[#111827] border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-5 h-5 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                    <div>
                      <div className="font-bold text-sm">{lang === 'tr' ? opt.titleTr : opt.titleEn}</div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {lang === 'tr' ? opt.descTr : opt.descEn}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}

            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 mt-4">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-amber-300">
                    {t(lang, 'healthDisclaimerTitle')}
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                    {t(lang, 'healthDisclaimerText')}
                  </p>
                  <label className="flex items-center gap-2 mt-2.5 text-xs font-semibold text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.healthDisclaimerAccepted}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, healthDisclaimerAccepted: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-500"
                    />
                    {t(lang, 'acceptAndContinue')}
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h1 className="text-2xl font-black">
              {lang === 'tr' ? 'Vücut Bilgilerin' : 'Your Biometrics'}
            </h1>
            <div>
              <label className="text-xs text-slate-400 block mb-1">
                {lang === 'tr' ? 'Adın (İsteğe bağlı)' : 'Your Name (Optional)'}
              </label>
              <input
                value={draft.name}
                onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                placeholder={lang === 'tr' ? 'Örn: Gökhan' : 'e.g. Alex'}
                className="w-full rounded-xl bg-[#111827] border border-slate-800 px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {(['male', 'female'] as Gender[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, gender: g }))}
                  className={`py-2.5 rounded-xl border text-sm font-bold ${
                    draft.gender === g
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                      : 'bg-[#111827] border-slate-800 text-slate-400'
                  }`}
                >
                  {g === 'male'
                    ? lang === 'tr'
                      ? 'Erkek'
                      : 'Male'
                    : lang === 'tr'
                    ? 'Kadın'
                    : 'Female'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">{lang === 'tr' ? 'Yaş' : 'Age'}</label>
                <input
                  type="number"
                  min={14}
                  max={85}
                  value={draft.age}
                  onChange={(e) => setDraft((p) => ({ ...p, age: Number(e.target.value) || 25 }))}
                  className="w-full mt-1 rounded-xl bg-[#111827] border border-slate-800 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">{lang === 'tr' ? 'Boy (cm)' : 'Height (cm)'}</label>
                <input
                  type="number"
                  min={120}
                  max={225}
                  value={draft.heightCm}
                  onChange={(e) => setDraft((p) => ({ ...p, heightCm: Number(e.target.value) || 175 }))}
                  className="w-full mt-1 rounded-xl bg-[#111827] border border-slate-800 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">{lang === 'tr' ? 'Mevcut Kilo (kg)' : 'Current Weight (kg)'}</label>
                <input
                  type="number"
                  min={35}
                  max={240}
                  step="0.5"
                  value={draft.weightKg}
                  onChange={(e) => setDraft((p) => ({ ...p, weightKg: Number(e.target.value) || 75 }))}
                  className="w-full mt-1 rounded-xl bg-[#111827] border border-slate-800 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400">{lang === 'tr' ? 'Hedef Kilo (kg)' : 'Goal Weight (kg)'}</label>
                <input
                  type="number"
                  min={35}
                  max={200}
                  step="0.5"
                  value={draft.goalWeightKg}
                  onChange={(e) => setDraft((p) => ({ ...p, goalWeightKg: Number(e.target.value) || 70 }))}
                  className="w-full mt-1 rounded-xl bg-[#111827] border border-slate-800 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">
                {lang === 'tr' ? 'Günlük Hareketlilik' : 'Activity Level'}
              </label>
              <select
                value={draft.activityLevel}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, activityLevel: e.target.value as ActivityLevel }))
                }
                className="w-full rounded-xl bg-[#111827] border border-slate-800 px-3 py-2.5 text-sm text-white"
              >
                <option value="sedentary">{lang === 'tr' ? 'Masa Başı / Hareketsiz' : 'Sedentary'}</option>
                <option value="light">{lang === 'tr' ? 'Hafif Aktif (1-2 gün)' : 'Lightly Active'}</option>
                <option value="moderate">{lang === 'tr' ? 'Orta Aktif (3-4 gün)' : 'Moderately Active'}</option>
                <option value="active">{lang === 'tr' ? 'Çok Aktif (5+ gün)' : 'Very Active'}</option>
              </select>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h1 className="text-2xl font-black">
              {lang === 'tr' ? 'Ortam & Ekipmanların' : 'Environment & Equipment'}
            </h1>
            <p className="text-xs text-slate-400">
              {lang === 'tr'
                ? 'Seçtiğin ekipmanlara göre tüm programlar otomatik hareket eşleştirir.'
                : 'Every program auto-swaps exercises to match your gear.'}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {EQUIPMENT_OPTIONS.map((eq) => {
                const on = draft.equipment.includes(eq.id);
                return (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => toggleEq(eq.id)}
                    className={`p-3 rounded-xl border text-left text-xs font-bold flex items-center justify-between ${
                      on
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-200'
                        : 'bg-[#111827] border-slate-800 text-slate-400'
                    }`}
                  >
                    <span>{lang === 'tr' ? eq.tr : eq.en}</span>
                    {on && <Check className="w-4 h-4 text-emerald-400" />}
                  </button>
                );
              })}
            </div>

            <label className="flex items-center justify-between p-3.5 rounded-2xl bg-[#111827] border border-slate-800 cursor-pointer">
              <div>
                <div className="text-sm font-bold text-white">{t(lang, 'lowImpactMode')}</div>
                <div className="text-xs text-slate-400">
                  {lang === 'tr'
                    ? 'Zıplamalı hareketleri diz dostu alternatiflerle otomatik değiştir'
                    : 'Auto-swap jumping exercises to knee-safe alternatives'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.lowImpactOnly}
                onChange={(e) => setDraft((p) => ({ ...p, lowImpactOnly: e.target.checked }))}
                className="w-5 h-5 accent-emerald-500"
              />
            </label>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h1 className="text-2xl font-black">
              {lang === 'tr' ? 'Haftalık Ritim & Oruç' : 'Weekly Rhythm & Fasting'}
            </h1>

            <div>
              <label className="text-xs text-slate-400 block mb-2">
                {lang === 'tr' ? `Haftalık Antrenman: ${draft.weeklyDays} gün` : `Weekly Days: ${draft.weeklyDays}`}
              </label>
              <div className="grid grid-cols-4 gap-2">
                {[3, 4, 5, 6].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, weeklyDays: d }))}
                    className={`py-2.5 rounded-xl border font-bold text-sm ${
                      draft.weeklyDays === d
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                        : 'bg-[#111827] border-slate-800 text-slate-400'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-2">
                {lang === 'tr' ? 'Deneyim Seviyesi' : 'Experience'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['beginner', 'intermediate', 'advanced'] as ExperienceLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, experienceLevel: lvl }))}
                    className={`py-2.5 rounded-xl border font-bold text-xs ${
                      draft.experienceLevel === lvl
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                        : 'bg-[#111827] border-slate-800 text-slate-400'
                    }`}
                  >
                    {lvl === 'beginner'
                      ? lang === 'tr' ? 'Başlangıç' : 'Beginner'
                      : lvl === 'intermediate'
                      ? lang === 'tr' ? 'Orta' : 'Intermediate'
                      : lang === 'tr' ? 'İleri' : 'Advanced'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-2">
                {lang === 'tr' ? 'Aralıklı Oruç Protokolü (İsteğe Bağlı)' : 'Intermittent Fasting (Optional)'}
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {(['none', '14:10', '16:8', '18:6', '20:4'] as FastingProtocol[]).map((fp) => (
                  <button
                    key={fp}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, fastingProtocol: fp }))}
                    className={`py-2 rounded-xl border font-bold text-xs ${
                      draft.fastingProtocol === fp
                        ? 'bg-orange-500/20 border-orange-500 text-orange-300'
                        : 'bg-[#111827] border-slate-800 text-slate-400'
                    }`}
                  >
                    {fp === 'none' ? (lang === 'tr' ? 'Yok' : 'Off') : fp}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h1 className="text-2xl font-black text-emerald-400">
              {lang === 'tr' ? 'Kişisel Recomp Planın Hazır!' : 'Your Recomp Plan Is Ready!'}
            </h1>
            <p className="text-xs text-slate-400">
              {lang === 'tr'
                ? 'Hesap açmadan misafir olarak hemen başlayabilir, dilediğin zaman bulut senkronizasyonu açabilirsin.'
                : 'Start immediately in guest mode and connect cloud sync whenever you like.'}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-2xl bg-[#111827] border border-slate-800">
                <div className="text-[11px] text-slate-400">{t(lang, 'trainingDay')}</div>
                <div className="text-2xl font-black text-orange-400">{targets.trainingDayKcal}</div>
                <div className="text-[11px] text-slate-500">kcal / gün</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#111827] border border-slate-800">
                <div className="text-[11px] text-slate-400">{t(lang, 'restDay')}</div>
                <div className="text-2xl font-black text-sky-400">{targets.restDayKcal}</div>
                <div className="text-[11px] text-slate-500">kcal / gün</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#111827] border border-slate-800">
                <div className="text-[11px] text-slate-400">{t(lang, 'protein')}</div>
                <div className="text-2xl font-black text-emerald-400">{targets.proteinG}g</div>
                <div className="text-[11px] text-slate-500">{lang === 'tr' ? 'Kas koruma' : 'Muscle sparing'}</div>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#111827] border border-slate-800">
                <div className="text-[11px] text-slate-400">{t(lang, 'water')} & NEAT</div>
                <div className="text-xl font-black text-white">
                  {(targets.waterMlTraining / 1000).toFixed(1)}L · {(targets.dailySteps / 1000).toFixed(1)}k
                </div>
                <div className="text-[11px] text-slate-500">{lang === 'tr' ? 'Su & Adım' : 'Water & Steps'}</div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-2.5 pt-6 safe-pb">
        {step > 0 && (
          <button
            type="button"
            onClick={() => setStep((s) => s - 1)}
            className="px-4 py-3.5 rounded-2xl bg-slate-800 text-slate-200 font-bold text-sm"
          >
            {lang === 'tr' ? 'Geri' : 'Back'}
          </button>
        )}
        {step < 4 ? (
          <button
            type="button"
            disabled={step === 0 && !draft.healthDisclaimerAccepted}
            onClick={() => setStep((s) => s + 1)}
            className="flex-1 py-3.5 rounded-2xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-black text-sm flex items-center justify-center gap-1.5"
          >
            {lang === 'tr' ? 'Devam Et' : 'Continue'}
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() =>
              onComplete({
                ...draft,
                activeProgramId: recommendedProgramId,
                onboardingCompleted: true,
                updatedAt: new Date().toISOString(),
              })
            }
            className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 font-black text-sm"
          >
            {lang === 'tr' ? 'Hesap Açmadan Hemen Başla' : 'Start Now (Guest Mode)'}
          </button>
        )}
      </div>
    </div>
  );
};
