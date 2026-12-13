import React, { useEffect, useState } from 'react';
import { Activity, Apple, Dumbbell, Home, User } from 'lucide-react';
import type { ProgramDay } from './types/domain';
import { AppProvider, useAppStore } from './store/useAppStore';
import { OnboardingFlow } from './components/OnboardingFlow';
import { ProUpgradeModal } from './components/ProUpgradeModal';
import { TodayScreen } from './screens/TodayScreen';
import { WorkoutScreen } from './screens/WorkoutScreen';
import { ActiveSessionModal } from './screens/ActiveSessionModal';
import { NutritionScreen } from './screens/NutritionScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { ProfileCoachScreen } from './screens/ProfileCoachScreen';
import { t } from './i18n/translations';

type TabKey = 'today' | 'workout' | 'nutrition' | 'progress' | 'profile';

const MainShell: React.FC = () => {
  const {
    state,
    user,
    debugProPreview,
    setDebugProPreview,
    updateProfile,
    refreshAuthMe,
  } = useAppStore();

  const [tab, setTab] = useState<TabKey>('today');
  const [activeSession, setActiveSession] = useState<{
    programId?: string;
    day: ProgramDay;
  } | null>(null);
  const [proModalOpen, setProModalOpen] = useState(false);

  // Android hardware back button bridge (delegates to modal's confirm-exit when active)
  useEffect(() => {
    window.__onAndroidBackPress = () => {
      if (proModalOpen) {
        setProModalOpen(false);
        return true;
      }
      if (activeSession) {
        return true; // Force explicit X / Exit confirmation inside ActiveSessionModal
      }
      if (tab !== 'today') {
        setTab('today');
        return true;
      }
      return false;
    };
    return () => {
      delete window.__onAndroidBackPress;
    };
  }, [proModalOpen, activeSession, tab]);

  if (!state.profile.onboardingCompleted) {
    return (
      <OnboardingFlow
        initialProfile={state.profile}
        onComplete={(completedProfile) => updateProfile(completedProfile)}
      />
    );
  }

  const lang = state.profile.language;

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 max-w-md mx-auto flex flex-col">
      <main className="flex-1 px-4 pt-4 pb-24">
        {tab === 'today' && (
          <TodayScreen
            onStartWorkoutDay={(programId, day) => setActiveSession({ programId, day })}
            onNavigateTab={setTab}
          />
        )}
        {tab === 'workout' && (
          <WorkoutScreen
            onStartDay={(programId, day) => setActiveSession({ programId, day })}
            onUpgradeClick={() => setProModalOpen(true)}
          />
        )}
        {tab === 'nutrition' && (
          <NutritionScreen
            onUpgradeClick={() => setProModalOpen(true)}
            onGoToLogin={() => setTab('profile')}
          />
        )}
        {tab === 'progress' && (
          <ProgressScreen onUpgradeClick={() => setProModalOpen(true)} />
        )}
        {tab === 'profile' && (
          <ProfileCoachScreen onUpgradeClick={() => setProModalOpen(true)} />
        )}
      </main>

      {/* Bottom 5-Tab Athletic Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-[#0B1221]/95 backdrop-blur-md border-t border-slate-800/90 safe-pb">
        <div className="max-w-md mx-auto grid grid-cols-5 px-2 pt-2">
          {(
            [
              { key: 'today' as TabKey, label: t(lang, 'navToday'), icon: Home },
              { key: 'workout' as TabKey, label: t(lang, 'navWorkout'), icon: Dumbbell },
              { key: 'nutrition' as TabKey, label: t(lang, 'navNutrition'), icon: Apple },
              { key: 'progress' as TabKey, label: t(lang, 'navProgress'), icon: Activity },
              { key: 'profile' as TabKey, label: t(lang, 'navProfile'), icon: User },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors ${
                  active ? 'text-emerald-400' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-bold mt-0.5 truncate max-w-[68px]">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {activeSession && (
        <ActiveSessionModal
          programId={activeSession.programId}
          day={activeSession.day}
          onClose={() => setActiveSession(null)}
        />
      )}

      <ProUpgradeModal
        open={proModalOpen}
        onClose={() => setProModalOpen(false)}
        lang={lang}
        user={user}
        debugProPreview={debugProPreview}
        onToggleDebugPro={setDebugProPreview}
        onPurchased={refreshAuthMe}
        onNeedLogin={() => {
          setProModalOpen(false);
          setTab('profile');
        }}
      />
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <MainShell />
    </AppProvider>
  );
}

export default App;
