import React, { useState } from 'react';
import { Check, Crown, Gift, X } from 'lucide-react';
import type { AuthUser, Language } from '../types/domain';
import { nativeBridge } from '../services/nativeBridge';
import { apiClient } from '../services/apiClient';
import { t } from '../i18n/translations';

interface Props {
  open: boolean;
  onClose: () => void;
  lang: Language;
  user: AuthUser | null;
  debugProPreview: boolean;
  onToggleDebugPro: (v: boolean) => void;
  onPurchased: () => Promise<void>;
  onNeedLogin: () => void;
}

export const ProUpgradeModal: React.FC<Props> = ({
  open,
  onClose,
  lang,
  user,
  debugProPreview,
  onToggleDebugPro,
  onPurchased,
  onNeedLogin,
}) => {
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [giftCode, setGiftCode] = useState('');

  if (!open) return null;

  const handleBuy = async (sku: 'fitforge_pro_monthly' | 'fitforge_pro_yearly') => {
    if (!user) {
      setStatusMsg(
        lang === 'tr'
          ? 'Aboneliğin hesabına güvenle bağlanması için önce ücretsiz giriş yapmalısın.'
          : 'Please sign in first so your subscription binds securely to your account.'
      );
      onNeedLogin();
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await nativeBridge.purchasePro(sku, user.id);
      if (!res.ok || !res.purchaseToken) {
        setStatusMsg(res.error || (lang === 'tr' ? 'Satın alma tamamlanmadı.' : 'Purchase cancelled.'));
        return;
      }
      const verifyRes = await apiClient.verifyBilling({
        productId: res.productId || sku,
        purchaseToken: res.purchaseToken,
        acknowledged: res.acknowledged,
      });
      await onPurchased();
      setStatusMsg(
        verifyRes.isPro
          ? lang === 'tr'
            ? 'FitForge Pro aktif edildi!'
            : 'FitForge Pro activated!'
          : lang === 'tr'
          ? 'Abonelik şu an aktif değil veya süresi dolmuş.'
          : 'Subscription is not active or has expired.'
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Doğrulama başarısız.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await nativeBridge.restorePurchases();
      if (res.ok && res.purchaseToken && res.productId && user) {
        await apiClient.verifyBilling({
          productId: res.productId,
          purchaseToken: res.purchaseToken,
          acknowledged: true,
        });
        await onPurchased();
        setStatusMsg(lang === 'tr' ? 'Aboneliğin geri yüklendi.' : 'Subscription restored.');
      } else {
        setStatusMsg(res.error || (lang === 'tr' ? 'Aktif abonelik bulunamadı.' : 'No active subscription found.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRedeemGift = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = giftCode.trim().toUpperCase();
    if (cleaned.length < 4) return;
    if (!user) {
      setStatusMsg(
        lang === 'tr'
          ? 'Hediye kodunu hesabına tanımlamak için önce ücretsiz giriş yapmalısın.'
          : 'Please sign in first to bind your gift code to your account.'
      );
      onNeedLogin();
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await apiClient.redeemGiftCode(cleaned);
      await onPurchased();
      setGiftCode('');
      const untilText = new Date(res.grantedUntilMs).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-US');
      setStatusMsg(
        lang === 'tr'
          ? `Tebrikler! ${res.durationDays} günlük FitForge Pro açıldı (Bitiş: ${untilText}).`
          : `Unlocked ${res.durationDays}-day FitForge Pro (Valid until: ${untilText}).`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : lang === 'tr' ? 'Kod doğrulanamadı.' : 'Invalid gift code.');
    } finally {
      setBusy(false);
    }
  };

  const perks = lang === 'tr'
    ? [
        'Sınırsız AI Yemek Fotoğrafı Kalori & Makro Analizi',
        'Sınırsız AI Recomp Kişisel Antrenör',
        'İleri Salon Programları (6 Gün PPL & 4 Gün Upper/Lower)',
        '72 Saatlik Detaylı Kas İyileşme % ve Egzersiz Bazlı 1RM Grafikleri',
        'Sınırsız CSV / JSON Tam Veri Dışa Aktarım',
      ]
    : [
        'Unlimited AI Meal Photo Calorie & Macro Scans',
        'Unlimited Cloud AI Recomp Coach',
        'Advanced Gym Programs (6-Day PPL & 4-Day Upper/Lower)',
        'Detailed 72h Muscle Recovery % & Exercise 1RM History Charts',
        'Unlimited CSV / JSON Full Data Exports',
      ];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#111827] border border-amber-500/30 p-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-amber-400 font-black text-lg">
            <Crown className="w-5 h-5" /> FitForge Pro
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full bg-slate-800 text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-400 mb-4">
          {lang === 'tr'
            ? 'Temel antrenman takibi, sınırsız özel rutin, 4 program, manuel kalori ve bulut senkronizasyon sonsuza kadar ücretsizdir. Pro ile sınırsız AI ve ileri analizleri aç.'
            : 'Core workout logging, unlimited custom routines, 4 programs, manual nutrition, and cloud sync stay free forever. Unlock unlimited AI & advanced analytics with Pro.'}
        </p>

        <ul className="space-y-2 mb-5">
          {perks.map((p) => (
            <li key={p} className="flex items-start gap-2 text-xs text-slate-200">
              <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{p}</span>
            </li>
          ))}
        </ul>

        <div className="grid grid-cols-2 gap-2.5 mb-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleBuy('fitforge_pro_monthly')}
            className="p-3 rounded-2xl bg-slate-900 border border-slate-700 text-left hover:border-amber-400"
          >
            <div className="text-[11px] text-slate-400">{lang === 'tr' ? 'Aylık' : 'Monthly'}</div>
            <div className="text-base font-black text-white mt-0.5">₺149 / ay</div>
            <div className="text-[10px] text-slate-500">Google Play</div>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleBuy('fitforge_pro_yearly')}
            className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500 text-left relative"
          >
            <span className="absolute -top-2 right-2 px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-black">
              -45%
            </span>
            <div className="text-[11px] text-amber-200">{lang === 'tr' ? 'Yıllık' : 'Yearly'}</div>
            <div className="text-base font-black text-white mt-0.5">₺990 / yıl</div>
            <div className="text-[10px] text-amber-200/80">Google Play</div>
          </button>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleRestore}
          className="w-full py-2.5 rounded-xl bg-slate-800 text-xs font-bold text-slate-300"
        >
          {t(lang, 'restorePurchases')}
        </button>

        {/* Complimentary Gift / VIP Code */}
        <form
          onSubmit={handleRedeemGift}
          className="mt-3 p-3 rounded-2xl bg-slate-900/90 border border-emerald-500/30 space-y-2"
        >
          <div className="flex items-center gap-1.5 text-xs font-black text-emerald-400">
            <Gift className="w-3.5 h-3.5" />
            {lang === 'tr' ? 'Hediye / VIP Kodu Kullan' : 'Redeem Gift / VIP Code'}
          </div>
          <div className="flex gap-2">
            <input
              value={giftCode}
              onChange={(e) => setGiftCode(e.target.value.toUpperCase())}
              placeholder={lang === 'tr' ? 'Örn: FITFORGE365' : 'e.g. FITFORGE365'}
              className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono tracking-wider text-white uppercase"
            />
            <button
              type="submit"
              disabled={busy || giftCode.trim().length < 4}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 disabled:opacity-40 text-slate-950 font-black text-xs"
            >
              {lang === 'tr' ? 'Uygula' : 'Apply'}
            </button>
          </div>
        </form>

        {nativeBridge.isDebugBuild() && (
          <label className="mt-3 flex items-center justify-between p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs text-sky-300 cursor-pointer">
            <span>Debug / Web Pro Önizleme Modu</span>
            <input
              type="checkbox"
              checked={debugProPreview}
              onChange={(e) => onToggleDebugPro(e.target.checked)}
              className="w-4 h-4 accent-sky-400"
            />
          </label>
        )}

        {statusMsg && (
          <div className="mt-3 p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200">
            {statusMsg}
          </div>
        )}
      </div>
    </div>
  );
};
