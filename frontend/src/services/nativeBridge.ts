import type { Language } from '../types/domain';

interface FitForgeAndroidInterface {
  isNativeAndroid?: () => boolean;
  isDebugBuild?: () => boolean;
  speak?: (text: string, lang: string) => void;
  stopSpeaking?: () => void;
  haptic?: (style: string) => void;
  pickMealPhoto?: (source: string) => void;
  getTodaySteps?: () => number;
  requestStepPermission?: () => void;
  startForegroundTimer?: (title: string, seconds: number) => void;
  stopForegroundTimer?: () => void;
  shareImageBase64?: (base64Png: string, title: string) => void;
  exportTextFile?: (filename: string, mimeType: string, content: string) => void;
  purchasePro?: (productId: string, userId: string) => void;
  restorePurchases?: () => void;
}

declare global {
  interface Window {
    FitForgeNative?: FitForgeAndroidInterface;
    __onFitForgePhotoResult?: (base64: string, mimeType: string) => void;
    __onFitForgePhotoError?: (err: string) => void;
    __onFitForgeBillingResult?: (jsonStr: string) => void;
    __onFitForgeStepsUpdate?: (steps: number) => void;
    __onAndroidBackPress?: () => boolean;
  }
}

export interface PhotoCaptureResult {
  imageBase64: string;
  mimeType: 'image/jpeg';
}

export interface BillingPurchaseResult {
  ok: boolean;
  productId?: string;
  purchaseToken?: string;
  acknowledged?: boolean;
  cancelled?: boolean;
  error?: string;
}

function compressFileToJpeg(file: File, maxDim = 1024, quality = 0.8): Promise<PhotoCaptureResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Fotoğraf okunamadı.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Geçersiz görsel dosyası.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas başlatılamadı.'));
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] || '';
        if (base64.length > 2_600_000) {
          const smaller = canvas.toDataURL('image/jpeg', 0.55).split(',')[1] || '';
          resolve({ imageBase64: smaller, mimeType: 'image/jpeg' });
          return;
        }
        resolve({ imageBase64: base64, mimeType: 'image/jpeg' });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const nativeBridge = {
  isNativeAndroid(): boolean {
    return typeof window !== 'undefined' && Boolean(window.FitForgeNative?.isNativeAndroid?.());
  },

  isDebugBuild(): boolean {
    if (typeof window === 'undefined') return false;
    if (window.FitForgeNative?.isDebugBuild) {
      return Boolean(window.FitForgeNative.isDebugBuild());
    }
    return Boolean(import.meta.env.DEV);
  },

  speak(text: string, lang: Language = 'tr') {
    if (typeof window === 'undefined' || !text.trim()) return;
    if (window.FitForgeNative?.speak) {
      window.FitForgeNative.speak(text, lang);
      return;
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = lang === 'tr' ? 'tr-TR' : 'en-US';
        utter.rate = 1.02;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore TTS unsupported browsers
      }
    }
  },

  haptic(style: 'light' | 'medium' | 'success' = 'light') {
    if (typeof window === 'undefined') return;
    if (window.FitForgeNative?.haptic) {
      window.FitForgeNative.haptic(style);
      return;
    }
    if ('vibrate' in navigator) {
      const pattern = style === 'success' ? [30, 40, 60] : style === 'medium' ? 35 : 15;
      try {
        navigator.vibrate(pattern);
      } catch {
        // ignore
      }
    }
  },

  getTodaySteps(): number | null {
    if (typeof window !== 'undefined' && window.FitForgeNative?.getTodaySteps) {
      const val = window.FitForgeNative.getTodaySteps();
      return Number.isFinite(val) && val >= 0 ? val : null;
    }
    return null;
  },

  requestStepPermission() {
    window?.FitForgeNative?.requestStepPermission?.();
  },

  startForegroundTimer(title: string, seconds: number) {
    window?.FitForgeNative?.startForegroundTimer?.(title, Math.max(1, Math.round(seconds)));
  },

  stopForegroundTimer() {
    window?.FitForgeNative?.stopForegroundTimer?.();
  },

  async shareImageBase64(dataUrlOrBase64: string, title = 'FitForge Antrenman Özeti'): Promise<boolean> {
    const cleanBase64 = dataUrlOrBase64.includes(',')
      ? dataUrlOrBase64.split(',')[1]
      : dataUrlOrBase64;
    if (window?.FitForgeNative?.shareImageBase64) {
      window.FitForgeNative.shareImageBase64(cleanBase64, title);
      return true;
    }
    try {
      const blob = await fetch(`data:image/png;base64,${cleanBase64}`).then((r) => r.blob());
      const file = new File([blob], 'fitforge-workout.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title, files: [file] });
        return true;
      }
      const a = document.createElement('a');
      a.href = `data:image/png;base64,${cleanBase64}`;
      a.download = 'fitforge-workout.png';
      a.click();
      return true;
    } catch {
      return false;
    }
  },

  exportTextFile(filename: string, mimeType: string, content: string): boolean {
    if (typeof window !== 'undefined' && window.FitForgeNative?.exportTextFile) {
      window.FitForgeNative.exportTextFile(filename, mimeType, content);
      return true;
    }
    try {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      return true;
    } catch {
      return false;
    }
  },

  pickMealPhoto(source: 'camera' | 'gallery' = 'camera'): Promise<PhotoCaptureResult> {
    if (typeof window !== 'undefined' && window.FitForgeNative?.pickMealPhoto) {
      return new Promise((resolve, reject) => {
        window.__onFitForgePhotoResult = (base64, _mime) => {
          resolve({ imageBase64: base64, mimeType: 'image/jpeg' });
        };
        window.__onFitForgePhotoError = (err) => {
          reject(new Error(err || 'Fotoğraf alınamadı.'));
        };
        window.FitForgeNative!.pickMealPhoto!(source);
      });
    }

    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/webp';
      if (source === 'camera') input.capture = 'environment';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return reject(new Error('Fotoğraf seçilmedi.'));
        try {
          resolve(await compressFileToJpeg(file));
        } catch (err) {
          reject(err);
        }
      };
      input.click();
    });
  },

  purchasePro(productId: 'fitforge_pro_monthly' | 'fitforge_pro_yearly', userId: string): Promise<BillingPurchaseResult> {
    if (typeof window !== 'undefined' && window.FitForgeNative?.purchasePro) {
      return new Promise((resolve) => {
        window.__onFitForgeBillingResult = (jsonStr) => {
          try {
            resolve(JSON.parse(jsonStr) as BillingPurchaseResult);
          } catch {
            resolve({ ok: false, error: 'Ödeme yanıtı okunamadı.' });
          }
        };
        window.FitForgeNative!.purchasePro!(productId, userId);
      });
    }
    return Promise.resolve({
      ok: false,
      error: 'Google Play abonelik satın alma yalnızca Android Google Play uygulamasında aktif olur.',
    });
  },

  restorePurchases(): Promise<BillingPurchaseResult> {
    if (typeof window !== 'undefined' && window.FitForgeNative?.restorePurchases) {
      return new Promise((resolve) => {
        window.__onFitForgeBillingResult = (jsonStr) => {
          try {
            resolve(JSON.parse(jsonStr) as BillingPurchaseResult);
          } catch {
            resolve({ ok: false, error: 'Geri yükleme yanıtı okunamadı.' });
          }
        };
        window.FitForgeNative!.restorePurchases!();
      });
    }
    return Promise.resolve({ ok: false, error: 'Yalnızca Android Google Play üzerinden geri yüklenebilir.' });
  },
};
