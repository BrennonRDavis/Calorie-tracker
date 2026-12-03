import { useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { handleBack } from './lib/back';
import { reschedule } from './lib/notifications';
import { getState, subscribe } from './lib/store';
import { TodayTab } from './components/TodayTab';
import { HistoryTab } from './components/HistoryTab';
import { GoalsTab } from './components/GoalsTab';
import { FoodsTab } from './components/FoodsTab';
import { SettingsTab } from './components/SettingsTab';
import { ReportView } from './components/ReportView';
import { isNative } from './lib/notifications';

type Tab = 'today' | 'history' | 'goals' | 'foods' | 'settings';

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'today', label: 'Today', icon: '🍽' },
  { key: 'history', label: 'History', icon: '📈' },
  { key: 'goals', label: 'Goals', icon: '🎯' },
  { key: 'foods', label: 'My foods', icon: '🥫' },
  { key: 'settings', label: 'Settings', icon: '⚙️' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [report, setReport] = useState(false);

  // Keep scheduled notifications in sync with the data.
  useEffect(() => {
    reschedule(getState());
    return subscribe(() => reschedule(getState()));
  }, []);

  // Re-plan on resume (the day may have changed) and handle the back button.
  useEffect(() => {
    if (!isNative()) return;
    const subs = [
      CapApp.addListener('resume', () => reschedule(getState())),
      CapApp.addListener('backButton', () => {
        if (handleBack()) return;
        if (tab !== 'today') setTab('today');
        else void CapApp.exitApp();
      }),
    ];
    return () => {
      subs.forEach((p) => void p.then((s) => s.remove()));
    };
  }, [tab]);

  // Tapping a notification opens the matching tab (weigh-in → History).
  useEffect(() => {
    if (!isNative()) return;
    const sub = LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
      const t = a.notification.extra?.tab;
      if (t === 'history' || t === 'today') setTab(t);
    });
    return () => void sub.then((s) => s.remove());
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  return (
    <div className="app">
      <main className="content">
        {tab === 'today' && <TodayTab />}
        {tab === 'history' && <HistoryTab onOpenReport={() => setReport(true)} />}
        {tab === 'goals' && <GoalsTab />}
        {tab === 'foods' && <FoodsTab />}
        {tab === 'settings' && <SettingsTab onOpenReport={() => setReport(true)} />}
      </main>
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? 'active' : ''} onClick={() => setTab(t.key)}>
            <span className="tab-icon" aria-hidden>
              {t.icon}
            </span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      {report && <ReportView onClose={() => setReport(false)} />}
    </div>
  );
}
