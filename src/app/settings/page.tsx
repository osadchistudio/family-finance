'use client';

import { ResetData } from '@/components/ResetData';
import { useState, useEffect } from 'react';
import { Key, Eye, EyeOff, Save, CheckCircle, AlertCircle, Loader2, BellRing, Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  DEFAULT_TELEGRAM_REMINDER_SETTINGS,
  REMINDER_WEEKDAY_OPTIONS,
  TelegramReminderSettings,
  formatReminderHour,
} from '@/lib/telegram-reminder-config';

type PeriodMode = 'calendar' | 'billing';

export default function SettingsPage() {
  const router = useRouter();
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [hasExistingKey, setHasExistingKey] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [periodMode, setPeriodMode] = useState<PeriodMode>('calendar');
  const [isLoadingPeriodMode, setIsLoadingPeriodMode] = useState(true);
  const [isSavingPeriodMode, setIsSavingPeriodMode] = useState(false);
  const [periodModeMessage, setPeriodModeMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [telegramReminderSettings, setTelegramReminderSettings] = useState<TelegramReminderSettings>(
    DEFAULT_TELEGRAM_REMINDER_SETTINGS
  );
  const [isLoadingTelegramReminders, setIsLoadingTelegramReminders] = useState(true);
  const [isSavingTelegramReminders, setIsSavingTelegramReminders] = useState(false);
  const [isTestingTelegramReminders, setIsTestingTelegramReminders] = useState(false);
  const [telegramReminderStatus, setTelegramReminderStatus] = useState<{
    botConfigured: boolean;
    allowedChatsConfigured: boolean;
    reminderSecretConfigured: boolean;
  }>({
    botConfigured: false,
    allowedChatsConfigured: false,
    reminderSecretConfigured: false,
  });
  const [telegramReminderMessage, setTelegramReminderMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    // Check if API key exists
    fetch('/api/settings/api-key')
      .then(res => res.json())
      .then(data => {
        setHasExistingKey(data.hasKey);
        if (data.maskedKey) {
          setApiKey(data.maskedKey);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    fetch('/api/settings/period-mode')
      .then((res) => res.json())
      .then((data) => {
        if (data.periodMode === 'billing' || data.periodMode === 'calendar') {
          setPeriodMode(data.periodMode);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoadingPeriodMode(false));
  }, []);

  useEffect(() => {
    fetch('/api/settings/telegram-reminders')
      .then((res) => res.json())
      .then((data) => {
        if (data.settings) {
          setTelegramReminderSettings({
            ...DEFAULT_TELEGRAM_REMINDER_SETTINGS,
            ...data.settings,
          });
        }

        setTelegramReminderStatus({
          botConfigured: Boolean(data.botConfigured),
          allowedChatsConfigured: Boolean(data.allowedChatsConfigured),
          reminderSecretConfigured: Boolean(data.reminderSecretConfigured),
        });
      })
      .catch(() => {})
      .finally(() => setIsLoadingTelegramReminders(false));
  }, []);

  const handleSave = async () => {
    if (!apiKey || apiKey.includes('•')) {
      setMessage({ type: 'error', text: 'יש להזין מפתח API תקין' });
      return;
    }

    setIsSaving(true);
    setMessage(null);

    try {
      const response = await fetch('/api/settings/api-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey }),
      });

      if (!response.ok) {
        throw new Error('Failed to save');
      }

      const data = await response.json();
      setHasExistingKey(true);
      setApiKey(data.maskedKey);
      setShowKey(false);
      setMessage({ type: 'success', text: 'המפתח נשמר בהצלחה!' });
    } catch {
      setMessage({ type: 'error', text: 'שגיאה בשמירת המפתח' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm('האם אתה בטוח שברצונך למחוק את מפתח ה-API?')) {
      return;
    }

    setIsSaving(true);
    try {
      await fetch('/api/settings/api-key', { method: 'DELETE' });
      setApiKey('');
      setHasExistingKey(false);
      setMessage({ type: 'success', text: 'המפתח נמחק' });
    } catch {
      setMessage({ type: 'error', text: 'שגיאה במחיקת המפתח' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSavePeriodMode = async () => {
    setIsSavingPeriodMode(true);
    setPeriodModeMessage(null);

    try {
      const response = await fetch('/api/settings/period-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodMode }),
      });

      if (!response.ok) throw new Error('Failed to save');
      setPeriodModeMessage({ type: 'success', text: 'סוג התקופה נשמר בהצלחה!' });
      router.refresh();
    } catch {
      setPeriodModeMessage({ type: 'error', text: 'שגיאה בשמירת סוג התקופה' });
    } finally {
      setIsSavingPeriodMode(false);
    }
  };

  const handleSaveTelegramReminders = async () => {
    setIsSavingTelegramReminders(true);
    setTelegramReminderMessage(null);

    try {
      const response = await fetch('/api/settings/telegram-reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(telegramReminderSettings),
      });

      if (!response.ok) {
        throw new Error('Failed to save telegram reminders');
      }

      const data = await response.json();
      setTelegramReminderSettings({
        ...DEFAULT_TELEGRAM_REMINDER_SETTINGS,
        ...data.settings,
      });
      setTelegramReminderMessage({ type: 'success', text: 'הגדרות התזכורת נשמרו' });
      router.refresh();
    } catch {
      setTelegramReminderMessage({ type: 'error', text: 'שגיאה בשמירת הגדרות התזכורת' });
    } finally {
      setIsSavingTelegramReminders(false);
    }
  };

  const handleSendTelegramReminderTest = async () => {
    setIsTestingTelegramReminders(true);
    setTelegramReminderMessage(null);

    try {
      const response = await fetch('/api/settings/telegram-reminders/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(telegramReminderSettings),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || 'Failed to send test');
      }

      setTelegramReminderMessage({
        type: 'success',
        text: `נשלחה תזכורת בדיקה ל-${data.result.recipientCount} צ'אטים מורשים`,
      });
    } catch {
      setTelegramReminderMessage({ type: 'error', text: 'שגיאה בשליחת תזכורת בדיקה' });
    } finally {
      setIsTestingTelegramReminders(false);
    }
  };

  const updateTelegramReminderSetting = <K extends keyof TelegramReminderSettings>(
    key: K,
    value: TelegramReminderSettings[K]
  ) => {
    setTelegramReminderSettings((current) => ({
      ...current,
      [key]: value,
    }));
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="ff-page-header">
        <div>
          <h1>הגדרות</h1>
          <p className="mt-1 text-[var(--text-2)]">מחזור חודשי, חיבורים ותזכורות</p>
        </div>
      </div>

      <div className="ff-card ff-card-pad">
        <div className="flex items-center gap-3 mb-6">
          <div className="ff-icon-shell ff-icon-pub h-12 w-12 text-xl">
            <span className="text-xl">📅</span>
          </div>
          <div>
            <h2 className="ff-title text-lg">תקופת החישוב</h2>
            <p className="text-sm text-[var(--text-2)]">
              הבחירה קובעת את תקופת הסיכום והתקציב. במסך הייבוא מוצגים חודשים קלנדריים.
            </p>
          </div>
        </div>

        {isLoadingPeriodMode ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--text-3)]" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPeriodMode('calendar')}
                className={`rounded-[var(--r-lg)] border px-4 py-3 text-right transition-colors ${
                  periodMode === 'calendar'
                    ? 'border-[var(--brand)] bg-[var(--surface-sunken)] text-[var(--text-1)]'
                    : 'border-[var(--border-default)] text-[var(--text-2)] hover:bg-[var(--surface-sunken)]'
                }`}
              >
                <p className="font-medium">חודש קלנדרי</p>
                <p className="mt-1 text-xs text-[var(--text-3)]">מהיום הראשון עד היום האחרון בחודש</p>
              </button>

              <button
                type="button"
                onClick={() => setPeriodMode('billing')}
                className={`rounded-[var(--r-lg)] border px-4 py-3 text-right transition-colors ${
                  periodMode === 'billing'
                    ? 'border-[var(--brand)] bg-[var(--surface-sunken)] text-[var(--text-1)]'
                    : 'border-[var(--border-default)] text-[var(--text-2)] hover:bg-[var(--surface-sunken)]'
                }`}
              >
                <p className="font-medium">מחזור חיוב</p>
                <p className="mt-1 text-xs text-[var(--text-3)]">מה־10 עד ה־9 בחודש הבא</p>
              </button>
            </div>

            {periodModeMessage && (
              <div className={`flex items-center gap-2 rounded-[var(--r-md)] p-3 ${
                periodModeMessage.type === 'success' ? 'bg-[var(--live-bg)] text-[var(--live-fg)]' : 'bg-[var(--crit-bg)] text-[var(--crit-fg)]'
              }`}>
                {periodModeMessage.type === 'success' ? (
                  <CheckCircle className="h-5 w-5" />
                ) : (
                  <AlertCircle className="h-5 w-5" />
                )}
                <span className="text-sm">{periodModeMessage.text}</span>
              </div>
            )}

            <button
              onClick={handleSavePeriodMode}
              disabled={isSavingPeriodMode}
              className={`
                w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg font-medium
                transition-colors
                ${isSavingPeriodMode
                  ? 'bg-[var(--surface-sunken)] text-[var(--text-3)] cursor-not-allowed'
                  : 'bg-[var(--brand)] text-[var(--surface-raised)] hover:bg-[var(--brand-dark)]'
                }
              `}
            >
              {isSavingPeriodMode ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Save className="h-5 w-5" />
              )}
              שמור סוג תקופה
            </button>
          </div>
        )}
      </div>

      <div className="ff-card ff-card-pad">
        <div className="flex items-center gap-3 mb-6">
          <div className="ff-icon-shell ff-icon-pub h-12 w-12">
            <Key className="h-6 w-6" />
          </div>
          <div>
            <h2 className="ff-title text-lg">מפתח API של OpenAI</h2>
            <p className="text-sm text-[var(--text-2)]">
              משמש לזיהוי אוטומטי חכם של עסקים באמצעות GPT-5-mini
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--text-3)]" />
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-medium text-[var(--text-2)]">
                מפתח API
              </label>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="sk-proj-..."
                  className="w-full rounded-[var(--r-md)] border border-[var(--border-default)] bg-[var(--surface-raised)] px-4 py-3 pr-12 font-mono text-sm text-[var(--text-1)] outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--surface-sunken)]"
                  dir="ltr"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-3)] hover:text-[var(--text-1)]"
                >
                  {showKey ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              <p className="mt-2 text-xs text-[var(--text-3)]">
                ניתן להשיג מפתח ב-{' '}
                <a
                  href="https://platform.openai.com/api-keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[var(--text-1)] hover:underline"
                >
                  platform.openai.com
                </a>
              </p>
            </div>

            {message && (
              <div className={`flex items-center gap-2 rounded-[var(--r-md)] p-3 ${
                message.type === 'success' ? 'bg-[var(--live-bg)] text-[var(--live-fg)]' : 'bg-[var(--crit-bg)] text-[var(--crit-fg)]'
              }`}>
                {message.type === 'success' ? (
                  <CheckCircle className="h-5 w-5" />
                ) : (
                  <AlertCircle className="h-5 w-5" />
                )}
                <span className="text-sm">{message.text}</span>
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={handleSave}
                disabled={isSaving || !apiKey}
                className={`
                  flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg font-medium
                  transition-colors
                  ${isSaving || !apiKey
                    ? 'bg-[var(--surface-sunken)] text-[var(--text-3)] cursor-not-allowed'
                    : 'bg-[var(--brand)] text-[var(--surface-raised)] hover:bg-[var(--brand-dark)]'
                  }
                `}
              >
                {isSaving ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Save className="h-5 w-5" />
                )}
                שמור מפתח
              </button>

              {hasExistingKey && (
                <button
                  onClick={handleDelete}
                  disabled={isSaving}
                  className="rounded-[var(--r-md)] border border-[var(--crit-bg)] px-4 py-3 text-[var(--crit-fg)] transition-colors hover:bg-[var(--crit-bg)]"
                >
                  מחק
                </button>
              )}
            </div>
          </div>
        )}

        <div className="ff-muted-panel mt-6 p-4">
          <h3 className="mb-2 font-medium text-[var(--text-1)]">מידע על אבטחה</h3>
          <ul className="space-y-1 text-sm text-[var(--text-2)]">
            <li>• המפתח נשמר בצורה מוצפנת בשרת</li>
            <li>• המפתח לא נשלח לשום צד שלישי מלבד OpenAI</li>
            <li>• ניתן למחוק את המפתח בכל עת</li>
          </ul>
        </div>
      </div>

      <div className="ff-card ff-card-pad">
        <div className="flex items-center gap-3 mb-6">
          <div className="ff-icon-shell ff-icon-pub h-12 w-12">
            <BellRing className="h-6 w-6" />
          </div>
          <div>
            <h2 className="ff-title text-lg">תזכורות טלגרם</h2>
            <p className="text-sm text-[var(--text-2)]">
              תזכורת שבועית עם Smart Nudges פעילים, כולל כפתורי השהיה וסגירה ישירות מתוך הטלגרם
            </p>
          </div>
        </div>

        {isLoadingTelegramReminders ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-[var(--text-3)]" />
          </div>
        ) : (
          <div className="space-y-4">
            <label className="flex items-start gap-3 rounded-[var(--r-lg)] border border-[var(--border-default)] p-4">
              <input
                type="checkbox"
                checked={telegramReminderSettings.enabled}
                onChange={(event) => updateTelegramReminderSetting('enabled', event.target.checked)}
                className="mt-1 h-4 w-4 rounded border-[var(--border-default)] text-[var(--brand)] focus:ring-[var(--surface-sunken)]"
              />
              <div>
                <p className="font-medium text-[var(--text-1)]">הפעל תזכורת שבועית</p>
                <p className="mt-1 text-sm text-[var(--text-2)]">
                  התזכורת נשלחת בטלגרם אם אחד התנאים שסימנת מתקיים, וגם כשיש Smart Nudge בעדיפות גבוהה
                </p>
              </div>
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-2">
                <span className="text-sm font-medium text-[var(--text-2)]">יום תזכורת</span>
                <select
                  value={telegramReminderSettings.dayOfWeek}
                  onChange={(event) => updateTelegramReminderSetting('dayOfWeek', Number(event.target.value))}
                  className="w-full rounded-[var(--r-md)] border border-[var(--border-default)] bg-[var(--surface-raised)] px-4 py-3 text-[var(--text-1)] focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--surface-sunken)]"
                >
                  {REMINDER_WEEKDAY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-2">
                <span className="text-sm font-medium text-[var(--text-2)]">שעה</span>
                <select
                  value={telegramReminderSettings.hour}
                  onChange={(event) => updateTelegramReminderSetting('hour', Number(event.target.value))}
                  className="w-full rounded-[var(--r-md)] border border-[var(--border-default)] bg-[var(--surface-raised)] px-4 py-3 text-[var(--text-1)] focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--surface-sunken)]"
                >
                  {Array.from({ length: 24 }, (_, hour) => (
                    <option key={hour} value={hour}>
                      {formatReminderHour(hour)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-3 rounded-[var(--r-lg)] border border-[var(--border-default)] p-4">
              <p className="text-sm font-medium text-[var(--text-2)]">תנאים לשליחת תזכורת</p>

              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={telegramReminderSettings.onlyIfNoUploadsInLast7Days}
                  onChange={(event) => updateTelegramReminderSetting('onlyIfNoUploadsInLast7Days', event.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-[var(--border-default)] text-[var(--brand)] focus:ring-[var(--surface-sunken)]"
                />
                <div>
                  <p className="text-sm font-medium text-[var(--text-1)]">לא הייתה העלאה ב-7 הימים האחרונים</p>
                  <p className="text-xs text-[var(--text-3)]">תזכורת לעדכון התנועות של החודש הנוכחי</p>
                </div>
              </label>

              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={telegramReminderSettings.onlyIfMissingCurrentPeriodSources}
                  onChange={(event) => updateTelegramReminderSetting('onlyIfMissingCurrentPeriodSources', event.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-[var(--border-default)] text-[var(--brand)] focus:ring-[var(--surface-sunken)]"
                />
                <div>
                  <p className="text-sm font-medium text-[var(--text-1)]">חסרים מקורות בתקופה הנוכחית</p>
                  <p className="text-xs text-[var(--text-3)]">למשל יש עו&quot;ש אבל עוד לא עלה אשראי, או להפך</p>
                </div>
              </label>

              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={telegramReminderSettings.onlyIfUncategorizedTransactions}
                  onChange={(event) => updateTelegramReminderSetting('onlyIfUncategorizedTransactions', event.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-[var(--border-default)] text-[var(--brand)] focus:ring-[var(--surface-sunken)]"
                />
                <div>
                  <p className="text-sm font-medium text-[var(--text-1)]">יש תנועות לא משויכות</p>
                  <p className="text-xs text-[var(--text-3)]">התזכורת תכלול קישור ישיר למסך הלא מסווגות</p>
                </div>
              </label>

              <div className="rounded-[var(--r-md)] bg-[var(--pub-bg)] p-3 text-xs text-[var(--pub-fg)]">
                Smart Nudges בעדיפות גבוהה, כמו חריגת תקציב משתנות או העלאות שנכשלו שוב, יישלחו גם אם הם לא מסומנים בתנאים הוותיקים למעלה.
              </div>
            </div>

            <div className="ff-muted-panel p-4 text-sm text-[var(--text-2)]">
              <p className="mb-2 font-medium text-[var(--text-1)]">סטטוס תשתית</p>
              <ul className="space-y-1">
                <li>{telegramReminderStatus.botConfigured ? '✓' : '✗'} בוט טלגרם מוגדר</li>
                <li>{telegramReminderStatus.allowedChatsConfigured ? '✓' : '✗'} צ&apos;אטים מורשים הוגדרו</li>
                <li>{telegramReminderStatus.reminderSecretConfigured ? '✓' : '✗'} סוד להרצת cron הוגדר</li>
              </ul>
            </div>

            {telegramReminderMessage && (
              <div className={`flex items-center gap-2 rounded-[var(--r-md)] p-3 ${
                telegramReminderMessage.type === 'success' ? 'bg-[var(--live-bg)] text-[var(--live-fg)]' : 'bg-[var(--crit-bg)] text-[var(--crit-fg)]'
              }`}>
                {telegramReminderMessage.type === 'success' ? (
                  <CheckCircle className="h-5 w-5" />
                ) : (
                  <AlertCircle className="h-5 w-5" />
                )}
                <span className="text-sm">{telegramReminderMessage.text}</span>
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                onClick={handleSaveTelegramReminders}
                disabled={isSavingTelegramReminders}
                className={`
                  flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg font-medium transition-colors
                  ${isSavingTelegramReminders
                    ? 'bg-[var(--surface-sunken)] text-[var(--text-3)] cursor-not-allowed'
                    : 'bg-[var(--brand)] text-[var(--surface-raised)] hover:bg-[var(--brand-dark)]'
                  }
                `}
              >
                {isSavingTelegramReminders ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Save className="h-5 w-5" />
                )}
                שמור תזכורות
              </button>

              <button
                onClick={handleSendTelegramReminderTest}
                disabled={isTestingTelegramReminders}
                className={`
                  flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg font-medium transition-colors
                  ${isTestingTelegramReminders
                    ? 'bg-[var(--surface-sunken)] text-[var(--text-3)] cursor-not-allowed'
                    : 'border border-[var(--border-default)] text-[var(--text-1)] hover:bg-[var(--surface-sunken)]'
                  }
                `}
              >
                {isTestingTelegramReminders ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Send className="h-5 w-5" />
                )}
                שלח בדיקה עכשיו
              </button>
            </div>
          </div>
        )}
      </div>
      <ResetData />
    </div>
  );
}
