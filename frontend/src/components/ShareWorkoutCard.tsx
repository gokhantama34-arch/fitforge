import type { Language, WorkoutLog } from '../types/domain';
import { EXERCISES_BY_ID } from '../data/exercises';
import { nativeBridge } from '../services/nativeBridge';

export async function generateAndShareWorkoutCard(
  log: WorkoutLog,
  lang: Language
): Promise<boolean> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Athletic dark gradient background
  const bg = ctx.createLinearGradient(0, 0, 1080, 1920);
  bg.addColorStop(0, '#090D16');
  bg.addColorStop(0.55, '#0F172A');
  bg.addColorStop(1, '#064E3B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1920);

  // Decorative glow
  const glow = ctx.createRadialGradient(840, 320, 40, 840, 320, 420);
  glow.addColorStop(0, 'rgba(16, 185, 129, 0.28)');
  glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1080, 1000);

  // Brand header
  ctx.fillStyle = '#10B981';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('FITFORGE', 84, 150);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '28px sans-serif';
  ctx.fillText(
    new Date(log.finishedAt).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-US', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }),
    84,
    205
  );

  // Workout Title
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 68px sans-serif';
  ctx.fillText(log.title.slice(0, 26), 84, 340);

  // 3 KPI boxes
  const mins = Math.max(1, Math.round(log.durationSec / 60));
  const stats = [
    { label: lang === 'tr' ? 'SÜRE' : 'DURATION', value: `${mins} dk`, color: '#38BDF8' },
    { label: lang === 'tr' ? 'TOPLAM HACİM' : 'VOLUME', value: `${Math.round(log.totalVolumeKg)} kg`, color: '#10B981' },
    { label: lang === 'tr' ? 'TAHMİNİ YAKIM' : 'EST. BURN', value: `${log.estimatedKcal} kcal`, color: '#F97316' },
  ];

  stats.forEach((st, i) => {
    const x = 84 + i * 314;
    ctx.fillStyle = 'rgba(17, 24, 39, 0.92)';
    ctx.beginPath();
    ctx.roundRect(x, 430, 290, 220, 28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(st.label, x + 28, 495);

    ctx.fillStyle = st.color;
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText(st.value, x + 28, 585);
  });

  // Exercise summary list
  ctx.fillStyle = '#CBD5E1';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(lang === 'tr' ? 'TAMAMLANAN HAREKETLER' : 'COMPLETED EXERCISES', 84, 760);

  let y = 830;
  for (const ex of log.exercises.slice(0, 7)) {
    const def = EXERCISES_BY_ID[ex.exerciseId];
    const name = def ? (lang === 'tr' ? def.nameTr : def.nameEn) : ex.exerciseId;
    const doneSets = ex.sets.filter((s) => s.completed);
    const bestW = doneSets.length ? Math.max(...doneSets.map((s) => s.weightKg)) : 0;

    ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
    ctx.beginPath();
    ctx.roundRect(84, y, 912, 92, 20);
    ctx.fill();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(name.slice(0, 32), 116, y + 57);

    ctx.fillStyle = '#10B981';
    ctx.font = 'bold 28px sans-serif';
    const meta = bestW > 0 ? `${doneSets.length} set · ${bestW} kg` : `${doneSets.length} set`;
    ctx.fillText(meta, 750, y + 57);

    y += 112;
  }

  // PR Banner if any
  if (log.prs && log.prs.length > 0) {
    ctx.fillStyle = 'rgba(249, 115, 22, 0.18)';
    ctx.beginPath();
    ctx.roundRect(84, 1650, 912, 110, 24);
    ctx.fill();
    ctx.fillStyle = '#F97316';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText(
      `🏆 ${log.prs.length} ${lang === 'tr' ? 'YENİ KİŞİSEL REKOR KIRILDI!' : 'NEW PERSONAL RECORDS!'}`,
      126,
      1720
    );
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = '26px sans-serif';
  ctx.fillText('FitForge · Body Recomposition App', 84, 1850);

  const pngDataUrl = canvas.toDataURL('image/png');
  return nativeBridge.shareImageBase64(pngDataUrl, `FitForge — ${log.title}`);
}
