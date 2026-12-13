import React, { useMemo, useState } from 'react';
import {
  Bot,
  Cloud,
  Crown,
  Download,
  ExternalLink,
  Gift,
  LogOut,
  Send,
  Shield,
  Trash2,
} from 'lucide-react';
import type { CoachAdvice, EquipmentType, GoalMode } from '../types/domain';
import { useAppStore, canExportData, canUseCloudAi, exportWorkoutsToCsv } from '../store/useAppStore';
import { generateLocalCoachAdvice } from '../engines/localNutritionAndCoach';
import { nativeBridge } from '../services/nativeBridge';
import { apiClient, ApiError } from '../services/apiClient';
import { t } from '../i18n/translations';

interface Props {
  onUpgradeClick: () => void;
}

export const ProfileCoachScreen: React.FC<Props> = ({ onUpgradeClick }) => {
  const {
    state,
    user,
    debugProPreview,
    isProEffective,
    syncing,
    targets,
    recoveryMap,
    updateProfile,
    registerAccount,
    loginAccount,
    logoutAccount,
    deleteAccountPermanently,
    syncNow,
    redeemGiftCode,
    updateWeeklyAiRemaining,
  } = useAppStore();
  const lang = state.profile.language;

  // Coach state
  const [coachQuestion, setCoachQuestion] = useState('');
  const [coachResult, setCoachResult] = useState<CoachAdvice | null>(null);
  const [coachBusy, setCoachBusy] = useState(false);

  // Auth form state
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot'>('register');
  const [nameInput, setNameInput] = useState(state.profile.name || '');
  const [emailInput, setEmailInput] = useState('');
  const [passInput, setPassInput] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Account delete confirmation & password change
  const [showDeleteBox, setShowDeleteBox] = useState(false);
  const [deletePass, setDeletePass] = useState('');
  const [showChangePw, setShowChangePw] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [showProfileEdit, setShowProfileEdit] = useState(false);

  // Gift / VIP code redemption state
  const [giftCodeInput, setGiftCodeInput] = useState('');
  const [giftBusy, setGiftBusy] = useState(false);
  const [giftMsg, setGiftMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const coachContext = useMemo(() => {
    const weekAgo = Date.now() - 7 * 86400_000;
    const recentWorkouts = state.workouts.filter(
      (w) => Date.parse(w.finishedAt || w.startedAt) >= weekAgo
    );
    const recentMeals = state.meals.filter((m) => Date.parse(m.createdAt) >= weekAgo);
    const mealDays = new Set(recentMeals.map((m) => m.dateKey)).size || 1;
    const avgProtein7d = recentMeals.reduce((s, m) => s + m.totalProtein, 0) / mealDays;
    const avgKcal7d = recentMeals.reduce((s, m) => s + m.totalKcal, 0) / mealDays;
    const sortedM = [...state.measurements].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    const weightDelta7dKg =
      sortedM.length >= 2
        ? Math.round((sortedM[sortedM.length - 1].weightKg - sortedM[0].weightKg) * 10) / 10
        : null;

    const readyMuscles = Object.values(recoveryMap)
      .filter((m) => m.status === 'ready')
      .map((m) => m.muscle);
    const fatiguedMuscles = Object.values(recoveryMap)
      .filter((m) => m.status === 'fatigued')
      .map((m) => m.muscle);

    return {
      profile: state.profile,
      targets,
      workoutsLast7Days: recentWorkouts.length,
      avgProtein7d,
      avgKcal7d,
      weightDelta7dKg,
      readyMuscles,
      fatiguedMuscles,
    };
  }, [state, targets, recoveryMap]);

  const handleAskLocalCoach = () => {
    setCoachResult(generateLocalCoachAdvice(coachContext, coachQuestion, lang));
  };

  const handleAskCloudCoach = async () => {
    const gate = canUseCloudAi(user, debugProPreview);
    if (!gate.allowed) {
      if (gate.reason === 'quota_exceeded') onUpgradeClick();
      else setAuthMsg(lang === 'tr' ? 'Bulut AI Koç için aşağıdan ücretsiz giriş yap.' : 'Sign in below for Cloud AI Coach.');
      return;
    }
    setCoachBusy(true);
    try {
      const res = await apiClient.askCoach({
        question: coachQuestion,
        context: {
          goalMode: state.profile.goalMode,
          weightKg: state.profile.weightKg,
          goalWeightKg: state.profile.goalWeightKg,
          proteinTargetG: targets.proteinG,
          trainingKcal: targets.trainingDayKcal,
          workoutsLast7Days: coachContext.workoutsLast7Days,
          avgProtein7d: Math.round(coachContext.avgProtein7d),
          readyMuscles: coachContext.readyMuscles.slice(0, 4),
          fatiguedMuscles: coachContext.fatiguedMuscles.slice(0, 3),
        },
        lang,
      });
      setCoachResult({
        headline: res.headline,
        summary: res.summary,
        tips: res.tips,
        provider: res.provider === 'gemini' ? 'gemini' : res.provider === 'workers_ai' ? 'workers_ai' : 'local',
      });
      updateWeeklyAiRemaining(res.weeklyAiRemaining);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'QUOTA_EXCEEDED') onUpgradeClick();
      setCoachResult(generateLocalCoachAdvice(coachContext, coachQuestion, lang));
    } finally {
      setCoachBusy(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthMsg(null);
    try {
      if (authMode === 'register') {
        await registerAccount(nameInput || 'FitForge', emailInput, passInput);
        setAuthMsg(lang === 'tr' ? 'Hesap oluşturuldu ve verilerin buluta aktarıldı!' : 'Account created & data synced!');
      } else if (authMode === 'login') {
        await loginAccount(emailInput, passInput);
        setAuthMsg(lang === 'tr' ? 'Giriş yapıldı ve senkronize edildi.' : 'Signed in & synced.');
      } else if (!resetCode) {
        const res = await apiClient.forgotPassword(emailInput);
        setAuthMsg(res.message);
      } else {
        const res = await apiClient.resetPassword(emailInput, resetCode, passInput);
        setAuthMsg(res.message);
        setAuthMode('login');
      }
    } catch (err) {
      setAuthMsg(err instanceof Error ? err.message : 'İşlem başarısız.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleExport = (format: 'json' | 'csv') => {
    if (!canExportData(user, debugProPreview)) {
      onUpgradeClick();
      return;
    }
    const dateStamp = new Date().toISOString().slice(0, 10);
    if (format === 'csv') {
      const csv = exportWorkoutsToCsv(state.workouts);
      nativeBridge.exportTextFile(`fitforge-workouts-${dateStamp}.csv`, 'text/csv', csv);
    } else {
      nativeBridge.exportTextFile(
        `fitforge-backup-${dateStamp}.json`,
        'application/json',
        JSON.stringify(state, null, 2)
      );
    }
  };

  const toggleProfileEq = (eq: EquipmentType) => {
    const has = state.profile.equipment.includes(eq);
    const next = has
      ? state.profile.equipment.filter((e) => e !== eq)
      : [...state.profile.equipment, eq];
    updateProfile({ equipment: next.length ? next : ['bodyweight'] });
  };

  const handleRedeemGift = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = giftCodeInput.trim().toUpperCase();
    if (cleaned.length < 4) return;
    if (!user) {
      setGiftMsg({
        ok: false,
        text:
          lang === 'tr'
            ? 'Hediye kodunu tanımlamak için önce yukarıdan ücretsiz hesap açın veya giriş yapın.'
            : 'Please create a free account or sign in above before redeeming a gift code.',
      });
      return;
    }
    setGiftBusy(true);
    setGiftMsg(null);
    try {
      const res = await redeemGiftCode(cleaned);
      setGiftCodeInput('');
      const untilStr = res.grantedUntilMs
        ? new Date(res.grantedUntilMs).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-US')
        : '';
      setGiftMsg({
        ok: true,
        text:
          lang === 'tr'
            ? `${res.durationDays ?? 365} günlük tüm FitForge Pro özellikleri ücretsiz açıldı!${untilStr ? ` (Bitiş: ${untilStr})` : ''}`
            : `All FitForge Pro features unlocked for ${res.durationDays ?? 365} days!${untilStr ? ` (Valid until: ${untilStr})` : ''}`,
      });
    } catch (err) {
      setGiftMsg({
        ok: false,
        text: err instanceof Error ? err.message : lang === 'tr' ? 'Kod geçersiz.' : 'Invalid code.',
      });
    } finally {
      setGiftBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-black text-white">{t(lang, 'navProfile')}</h1>
        <button
          type="button"
          onClick={onUpgradeClick}
          className={`px-3 py-1.5 rounded-full text-xs font-black flex items-center gap-1 ${
            isProEffective
              ? 'bg-amber-500 text-slate-950'
              : 'bg-amber-500/15 border border-amber-500/40 text-amber-300'
          }`}
        >
          <Crown className="w-3.5 h-3.5" />
          {isProEffective ? 'PRO AKTİF' : t(lang, 'upgradePro')}
        </button>
      </div>

      {/* AI Recomp Coach */}
      <div className="rounded-2xl bg-[#111827] border border-sky-500/30 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <Bot className="w-4 h-4 text-sky-400" />
            {t(lang, 'aiCoachTitle')}
          </h3>
          <span className="text-[10px] text-slate-400">
            {user ? (isProEffective ? 'Bulut AI ∞' : `${user.weeklyAiRemaining}/3 Bulut AI`) : 'Yerel Koç ∞'}
          </span>
        </div>

        <input
          value={coachQuestion}
          onChange={(e) => setCoachQuestion(e.target.value)}
          placeholder={t(lang, 'askCoachPlaceholder')}
          className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleAskLocalCoach}
            className="py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-bold"
          >
            {lang === 'tr' ? 'Yerel Analiz (Ücretsiz)' : 'Instant Local (Free)'}
          </button>
          <button
            type="button"
            disabled={coachBusy}
            onClick={handleAskCloudCoach}
            className="py-2 rounded-xl bg-sky-500 text-slate-950 text-xs font-black flex items-center justify-center gap-1"
          >
            <Send className="w-3.5 h-3.5" />
            {coachBusy ? '...' : lang === 'tr' ? 'Bulut AI Koç' : 'Cloud AI Coach'}
          </button>
        </div>

        {coachResult && (
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-emerald-400">{coachResult.headline}</span>
              <span className="text-[10px] uppercase text-slate-500">{coachResult.provider}</span>
            </div>
            <p className="text-xs text-slate-300">{coachResult.summary}</p>
            <ul className="space-y-1 pt-1">
              {coachResult.tips.map((tip, idx) => (
                <li key={idx} className="text-[11px] text-slate-200">
                  • {tip}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Account & Cloud Sync */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <Cloud className="w-4 h-4 text-emerald-400" />
            {t(lang, 'accountSync')}
          </h3>
          <span className="text-[10px] text-slate-400">
            {user ? user.email : t(lang, 'guestMode')}
          </span>
        </div>

        {user ? (
          <div className="space-y-2.5">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={syncing}
                onClick={async () => {
                  const res = await syncNow();
                  setAuthMsg(res.message);
                }}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
              >
                {syncing ? '...' : t(lang, 'syncNow')}
              </button>
              <button
                type="button"
                onClick={logoutAccount}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs flex items-center gap-1"
              >
                <LogOut className="w-3.5 h-3.5" /> {t(lang, 'signOut')}
              </button>
            </div>
            {state.lastSyncedAt && (
              <div className="text-[11px] text-slate-500">
                {lang === 'tr' ? 'Son senkronizasyon:' : 'Last sync:'}{' '}
                {new Date(state.lastSyncedAt).toLocaleString()}
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowChangePw((v) => !v)}
              className="text-xs text-sky-400 font-bold"
            >
              {lang === 'tr' ? 'Şifre Değiştir' : 'Change Password'}
            </button>
            {showChangePw && (
              <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                <input
                  type="password"
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                  placeholder={lang === 'tr' ? 'Mevcut şifre' : 'Current password'}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder={lang === 'tr' ? 'Yeni şifre (en az 6 karakter)' : 'New password (min 6)'}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={curPw.length < 1 || newPw.length < 6}
                  onClick={async () => {
                    try {
                      await apiClient.changePassword(curPw, newPw);
                      setCurPw('');
                      setNewPw('');
                      setShowChangePw(false);
                      setAuthMsg(lang === 'tr' ? 'Şifren güncellendi.' : 'Password updated.');
                    } catch (err) {
                      setAuthMsg(err instanceof Error ? err.message : 'Şifre değiştirilemedi.');
                    }
                  }}
                  className="w-full py-2 rounded-lg bg-sky-500 disabled:opacity-40 text-slate-950 font-black text-xs"
                >
                  {t(lang, 'save')}
                </button>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleAuthSubmit} className="space-y-2.5">
            <div className="grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded-xl">
              {(['register', 'login', 'forgot'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAuthMode(m)}
                  className={`py-1.5 rounded-lg text-[11px] font-bold ${
                    authMode === m ? 'bg-slate-800 text-white' : 'text-slate-400'
                  }`}
                >
                  {m === 'register'
                    ? t(lang, 'register')
                    : m === 'login'
                    ? t(lang, 'signIn')
                    : lang === 'tr'
                    ? 'Şifre Sıfırla'
                    : 'Reset'}
                </button>
              ))}
            </div>
            {authMode === 'register' && (
              <input
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                required
                placeholder={lang === 'tr' ? 'Adın' : 'Name'}
                className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
              />
            )}
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              required
              placeholder="E-posta"
              className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
            />
            {authMode === 'forgot' && (
              <input
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value)}
                placeholder={lang === 'tr' ? '6 haneli kod (önce boş bırakıp kod iste)' : '6-digit code'}
                className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
              />
            )}
            {(authMode !== 'forgot' || resetCode.length > 0) && (
              <input
                type="password"
                minLength={6}
                required
                value={passInput}
                onChange={(e) => setPassInput(e.target.value)}
                placeholder={lang === 'tr' ? 'Şifre (en az 6 karakter)' : 'Password (min 6 chars)'}
                className="w-full rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
              />
            )}
            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
            >
              {authBusy
                ? '...'
                : authMode === 'register'
                ? t(lang, 'register')
                : authMode === 'login'
                ? t(lang, 'signIn')
                : resetCode
                ? lang === 'tr'
                  ? 'Yeni Şifreyi Kaydet'
                  : 'Set New Password'
                : lang === 'tr'
                ? 'Sıfırlama Kodu Gönder'
                : 'Send Reset Code'}
            </button>
          </form>
        )}

        {authMsg && (
          <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-sky-300">
            {authMsg}
          </div>
        )}
      </div>

      {/* Complimentary 1-Year Gift / VIP Code Card */}
      <div className="rounded-2xl bg-[#111827] border border-emerald-500/30 p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <Gift className="w-4 h-4 text-emerald-400" />
            {lang === 'tr' ? 'Hediye / VIP Kodu' : 'Gift / VIP Code'}
          </h3>
          {user?.isPro && user.proExpiryMs && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
              {lang === 'tr' ? 'Bitiş: ' : 'Until: '}
              {new Date(user.proExpiryMs).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-US')}
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-400">
          {lang === 'tr'
            ? 'Size özel tanımlanan hediye kodunu girerek 1 yıllık tüm FitForge Pro özelliklerini ücretsiz aktifleştirebilirsiniz.'
            : 'Enter your complimentary gift code to unlock all FitForge Pro features free for 1 full year.'}
        </p>
        <form onSubmit={handleRedeemGift} className="flex gap-2">
          <input
            value={giftCodeInput}
            onChange={(e) => setGiftCodeInput(e.target.value.toUpperCase())}
            placeholder={lang === 'tr' ? 'Kodu girin (örn. FITFORGE365)' : 'Enter code (e.g. FITFORGE365)'}
            className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono tracking-wider text-white uppercase"
          />
          <button
            type="submit"
            disabled={giftBusy || giftCodeInput.trim().length < 4}
            className="px-4 py-2 rounded-xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-black text-xs"
          >
            {giftBusy ? '...' : lang === 'tr' ? 'Aktifleştir' : 'Redeem'}
          </button>
        </form>
        {giftMsg && (
          <div
            className={`p-2.5 rounded-xl text-xs border ${
              giftMsg.ok
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
            }`}
          >
            {giftMsg.text}
          </div>
        )}
      </div>

      {/* Preferences, Profile/Equipment Editor & Data Export */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-200">
            {lang === 'tr' ? 'Hedef & Ekipman Profili' : 'Goal & Equipment Settings'}
          </span>
          <button
            type="button"
            onClick={() => setShowProfileEdit((v) => !v)}
            className="text-xs text-emerald-400 font-bold"
          >
            {showProfileEdit ? t(lang, 'close') : lang === 'tr' ? 'Düzenle' : 'Edit'}
          </button>
        </div>

        {showProfileEdit && (
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
            <div className="grid grid-cols-3 gap-1.5">
              {(['recomp', 'cut', 'lean_bulk'] as GoalMode[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => updateProfile({ goalMode: g })}
                  className={`py-1.5 rounded-lg text-[11px] font-bold ${
                    state.profile.goalMode === g
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {g === 'recomp' ? 'Recomp' : g === 'cut' ? 'Cut' : 'Lean Bulk'}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] text-slate-400">
                {lang === 'tr' ? 'Hedef Kilo (kg)' : 'Goal Weight (kg)'}
                <input
                  type="number"
                  step="0.5"
                  value={state.profile.goalWeightKg}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v) && v >= 35 && v <= 220) updateProfile({ goalWeightKg: v });
                  }}
                  className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                />
              </label>
              <label className="text-[11px] text-slate-400">
                {lang === 'tr' ? 'Haftalık Gün' : 'Days / Week'}
                <select
                  value={state.profile.weeklyDays}
                  onChange={(e) => updateProfile({ weeklyDays: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 text-xs text-white"
                >
                  {[3, 4, 5, 6].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['bodyweight', 'dumbbell', 'band', 'kettlebell', 'pullup_bench', 'gym'] as EquipmentType[]).map((eq) => {
                const on = state.profile.equipment.includes(eq);
                const handleRedeemGift = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = giftCodeInput.trim().toUpperCase();
    if (cleaned.length < 4) return;
    if (!user) {
      setGiftMsg({
        ok: false,
        text:
          lang === 'tr'
            ? 'Hediye kodunu tanımlamak için önce yukarıdan ücretsiz hesap açın veya giriş yapın.'
            : 'Please create a free account or sign in above before redeeming a gift code.',
      });
      return;
    }
    setGiftBusy(true);
    setGiftMsg(null);
    try {
      const res = await redeemGiftCode(cleaned);
      setGiftCodeInput('');
      const untilStr = res.grantedUntilMs
        ? new Date(res.grantedUntilMs).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-US')
        : '';
      setGiftMsg({
        ok: true,
        text:
          lang === 'tr'
            ? `${res.durationDays ?? 365} günlük tüm FitForge Pro özellikleri ücretsiz açıldı!${untilStr ? ` (Bitiş: ${untilStr})` : ''}`
            : `All FitForge Pro features unlocked for ${res.durationDays ?? 365} days!${untilStr ? ` (Valid until: ${untilStr})` : ''}`,
      });
    } catch (err) {
      setGiftMsg({
        ok: false,
        text: err instanceof Error ? err.message : lang === 'tr' ? 'Kod geçersiz.' : 'Invalid code.',
      });
    } finally {
      setGiftBusy(false);
    }
  };

  return (
                  <button
                    key={eq}
                    type="button"
                    onClick={() => toggleProfileEq(eq)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                      on ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {eq}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-200">{t(lang, 'languageLabel')}</span>
          <div className="flex gap-1.5">
            {(['tr', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => updateProfile({ language: l })}
                className={`px-3 py-1 rounded-lg text-xs font-black uppercase ${
                  state.profile.language === l ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleExport('json')}
            className="py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200 flex items-center justify-center gap-1"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            JSON {!isProEffective && '(PRO)'}
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-bold text-slate-200 flex items-center justify-center gap-1"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            CSV {!isProEffective && '(PRO)'}
          </button>
        </div>

        {/* Legal & Play Store Privacy / Account Deletion */}
        <div className="pt-2 border-t border-slate-800 space-y-2">
          <div className="flex gap-3 text-xs text-sky-400">
            <a href="./privacy.html" target="_blank" rel="noreferrer" className="flex items-center gap-1">
              <Shield className="w-3.5 h-3.5" /> {t(lang, 'privacyPolicy')} <ExternalLink className="w-3 h-3" />
            </a>
            <a href="./terms.html" target="_blank" rel="noreferrer" className="flex items-center gap-1">
              {t(lang, 'termsDisclaimer')} <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {user && (
            <div>
              <button
                type="button"
                onClick={() => setShowDeleteBox((v) => !v)}
                className="text-xs text-red-400 font-bold flex items-center gap-1 mt-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> {t(lang, 'deleteAccount')}
              </button>
              {showDeleteBox && (
                <div className="mt-2 p-3 rounded-xl bg-red-500/10 border border-red-500/35 space-y-2">
                  <p className="text-[11px] text-red-200">
                    {lang === 'tr'
                      ? 'Bu işlem geri alınamaz. Tüm bulut ve cihaz kayıtlarını silmek için şifreni doğrula:'
                      : 'Irreversible. Confirm your password to permanently purge all cloud & local data:'}
                  </p>
                  <input
                    type="password"
                    value={deletePass}
                    onChange={(e) => setDeletePass(e.target.value)}
                    placeholder={lang === 'tr' ? 'Şifreniz' : 'Password'}
                    className="w-full rounded-lg bg-slate-950 border border-red-500/40 px-2.5 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={deletePass.trim().length < 6}
                    onClick={async () => {
                      if (deletePass.trim().length < 6) return;
                      try {
                        await deleteAccountPermanently(deletePass);
                        setShowDeleteBox(false);
                      } catch (err) {
                        setAuthMsg(err instanceof Error ? err.message : 'Silme başarısız.');
                      }
                    }}
                    className="w-full py-2 rounded-lg bg-red-600 disabled:opacity-40 text-white font-black text-xs"
                  >
                    {lang === 'tr' ? 'Evet, Hesabımı Kalıcı Sil' : 'Yes, Permanently Delete'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
