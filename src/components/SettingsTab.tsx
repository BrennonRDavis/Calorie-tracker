import { useEffect, useState } from 'react';
import { uid, todayKey } from '../lib/date';
import {
  exactAlarmStatus,
  isNative,
  notifyNow,
  openExactAlarmSettings,
  pendingCount,
  permissionStatus,
  planNotifications,
  requestPermission,
} from '../lib/notifications';
import { MEALS } from '../lib/nutrition';
import { saveOrShare, textToBase64, buildCsv } from '../lib/report';
import { defaultData, getState, replaceAll, setState, useStore } from '../lib/store';
import type { MealReminder, NotificationSettings } from '../lib/types';
import { Banner, Field, NumInput, Toggle } from './ui';

export function SettingsTab({ onOpenReport }: { onOpenReport: () => void }) {
  const data = useStore((s) => s);
  const ns = data.settings.notifications;
  const [perm, setPerm] = useState('');
  const [exact, setExact] = useState<string | null>(null);
  const [pending, setPending] = useState(0);
  const [msg, setMsg] = useState('');

  const refresh = async () => {
    setPerm(await permissionStatus());
    setExact(await exactAlarmStatus());
    setPending(await pendingCount());
  };
  useEffect(() => {
    void refresh();
    const t = setTimeout(() => void refresh(), 1200); // after reschedule debounce
    return () => clearTimeout(t);
  }, [ns]);

  const setNs = (patch: Partial<NotificationSettings>) =>
    setState((s) => ({
      ...s,
      settings: { ...s.settings, notifications: { ...s.settings.notifications, ...patch } },
    }));

  const setReminder = (id: string, patch: Partial<MealReminder>) =>
    setNs({ mealReminders: ns.mealReminders.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  const enable = async (on: boolean) => {
    if (on) {
      const ok = await requestPermission();
      if (!ok) {
        setMsg('Notifications are blocked. Allow them for Calorie Tracker in Android Settings → Apps → Notifications.');
      } else setMsg('');
    }
    setNs({ enabled: on });
    void refresh();
  };

  const upcoming = planNotifications(data).slice(0, 4);

  return (
    <div className="tab">
      <h1>Settings</h1>

      <section className="card">
        <h3>Notifications</h3>
        <Toggle checked={ns.enabled} onChange={(v) => void enable(v)} label={<strong>Enable reminders &amp; alerts</strong>} />
        {msg && <Banner kind="warn">{msg}</Banner>}
        {!isNative() && (
          <p className="muted small">Scheduled reminders work in the Android app. In a browser only instant alerts are shown.</p>
        )}
        {ns.enabled && (
          <>
            {perm && perm !== 'granted' && (
              <Banner kind="warn">
                Notification permission: {perm}.{' '}
                <button className="link-btn" onClick={() => void enable(true)}>
                  Ask again
                </button>
              </Banner>
            )}
            {exact && exact !== 'granted' && (
              <Banner kind="info">
                For on-time reminders, allow “Alarms &amp; reminders”.{' '}
                <button className="link-btn" onClick={() => void openExactAlarmSettings().then(refresh)}>
                  Open setting
                </button>
              </Banner>
            )}

            <h4>Reminders</h4>
            {ns.mealReminders.map((r) => (
              <div key={r.id} className="reminder">
                <input
                  type="checkbox"
                  checked={r.enabled}
                  onChange={(e) => setReminder(r.id, { enabled: e.target.checked })}
                  aria-label="Reminder on"
                />
                <input type="time" value={r.time} onChange={(e) => setReminder(r.id, { time: e.target.value })} />
                <div className="reminder-body">
                  <input value={r.label} onChange={(e) => setReminder(r.id, { label: e.target.value })} aria-label="Message" />
                  <select value={r.meal} onChange={(e) => setReminder(r.id, { meal: e.target.value as MealReminder['meal'] })}>
                    {MEALS.map((m) => (
                      <option key={m.key} value={m.key}>
                        for {m.label}
                      </option>
                    ))}
                    <option value="any">any food</option>
                    <option value="weight">weigh-in</option>
                    <option value="always">every day</option>
                  </select>
                </div>
                <button
                  className="icon-btn"
                  aria-label="Remove reminder"
                  onClick={() => setNs({ mealReminders: ns.mealReminders.filter((x) => x.id !== r.id) })}
                >
                  🗑
                </button>
              </div>
            ))}
            <button
              className="btn block"
              onClick={() =>
                setNs({
                  mealReminders: [
                    ...ns.mealReminders,
                    { id: uid(), label: 'Log your snack', meal: 'snack', time: '15:30', enabled: true },
                  ],
                })
              }
            >
              + Add reminder
            </button>
            <Toggle
              checked={ns.skipIfLogged}
              onChange={(v) => setNs({ skipIfLogged: v })}
              label="Skip a reminder if it's already done (meal or weight logged)"
            />

            <h4>Calorie alerts</h4>
            <Toggle checked={ns.summaryEnabled} onChange={(v) => setNs({ summaryEnabled: v })} label="Daily calorie check-in" />
            {ns.summaryEnabled && (
              <Field label="Check-in time">
                <input type="time" value={ns.summaryTime} onChange={(e) => setNs({ summaryTime: e.target.value })} />
              </Field>
            )}
            <Toggle checked={ns.underWarning} onChange={(v) => setNs({ underWarning: v })} label="Warn when I'm under my goal" />
            {ns.underWarning && (
              <Field label="“Under” means below this % of my goal">
                <NumInput value={ns.underPercent} onChange={(v) => setNs({ underPercent: v ?? 75 })} min={0} />
              </Field>
            )}
            <Toggle checked={ns.overWarning} onChange={(v) => setNs({ overWarning: v })} label="Warn when I'm over my goal" />
            {ns.overWarning && (
              <Field label="“Over” means more than this % above my goal">
                <NumInput value={ns.overPercent} onChange={(v) => setNs({ overPercent: v ?? 10 })} min={0} />
              </Field>
            )}
            <Toggle
              checked={ns.instantOverAlert}
              onChange={(v) => setNs({ instantOverAlert: v })}
              label="Alert me right away when a meal puts me over"
            />
            <Toggle checked={ns.onTrackNote} onChange={(v) => setNs({ onTrackNote: v })} label="Send a note when I'm on track" />

            <div className="row gap">
              <button className="btn" onClick={() => void notifyNow('Test notification', 'Reminders are working 👍')}>
                Send test
              </button>
              {isNative() && <span className="muted small">{pending} scheduled for the next 7 days</span>}
            </div>
            {upcoming.length > 0 && (
              <div className="muted small">
                Next up:
                <ul className="upcoming">
                  {upcoming.map((u) => (
                    <li key={u.id}>
                      {u.at.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })} — {u.title}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>

      <section className="card">
        <h3>Food database</h3>
        <Field
          label="USDA API key (optional)"
          hint="Searches use the shared DEMO_KEY, which has a low hourly limit. A free personal key takes a minute: api.data.gov/signup"
        >
          <input
            value={data.settings.usdaApiKey}
            onChange={(e) => setState((s) => ({ ...s, settings: { ...s.settings, usdaApiKey: e.target.value.trim() } }))}
            placeholder="DEMO_KEY"
            autoCapitalize="off"
            autoCorrect="off"
          />
        </Field>
        <p className="muted small">Open Food Facts (packaged foods & barcodes) needs no key.</p>
      </section>

      <section className="card">
        <h3>Your data</h3>
        <p className="muted small">
          Everything is stored only on this phone — no account, no cloud, no sharing. Back it up if you switch phones.
        </p>
        <button className="btn block" onClick={onOpenReport}>
          🖨 Full report (print / PDF)
        </button>
        <button
          className="btn block"
          onClick={() =>
            void saveOrShare(`calorie-log-${todayKey()}.csv`, textToBase64(buildCsv(getState())), 'text/csv', 'Calorie log CSV')
          }
        >
          Export food log (CSV)
        </button>
        <button
          className="btn block"
          onClick={() =>
            void saveOrShare(
              `calorie-backup-${todayKey()}.json`,
              textToBase64(JSON.stringify(getState())),
              'application/json',
              'Calorie Tracker backup',
            )
          }
        >
          Back up all data
        </button>
        <label className="btn block file-btn">
          Restore from backup
          <input
            type="file"
            accept="application/json,.json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                const parsed = JSON.parse(await file.text());
                if (!Array.isArray(parsed.logs)) throw new Error('bad');
                if (confirm('Replace all current data with this backup?')) replaceAll(parsed);
              } catch {
                alert('That file is not a Calorie Tracker backup.');
              }
              e.target.value = '';
            }}
          />
        </label>
        <button
          className="btn danger block"
          onClick={() => {
            if (confirm('Delete ALL logs, custom foods, goals and settings? This cannot be undone.')) replaceAll(defaultData());
          }}
        >
          Erase all data
        </button>
      </section>

      <p className="muted small center">
        Calorie Tracker 1.0 · Food data: USDA FoodData Central &amp; Open Food Facts (ODbL)
      </p>
    </div>
  );
}
