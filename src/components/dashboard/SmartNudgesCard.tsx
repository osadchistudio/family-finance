'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Lightbulb,
  Loader2,
  ReceiptText,
  RefreshCcw,
  UploadCloud,
} from 'lucide-react';
import { showToast } from '@/components/ui/Toast';
import type { SmartNudge, SmartNudgesStatus } from '@/lib/smart-nudge-types';

function toneClasses(tone: SmartNudge['tone']) {
  if (tone === 'danger') {
    return {
      card: 'border-[var(--crit-bg)] bg-[var(--crit-bg)]',
      iconWrap: 'ff-icon-critical',
      action: 'ff-button-critical',
    };
  }

  if (tone === 'warning') {
    return {
      card: 'border-[var(--pen-bg)] bg-[var(--pen-bg)]',
      iconWrap: 'ff-icon-pending',
      action: 'ff-button-pending',
    };
  }

  return {
    card: 'border-[var(--pub-bg)] bg-[var(--pub-bg)]',
    iconWrap: 'ff-icon-pub',
    action: 'ff-button-pub',
  };
}

function getNudgeIcon(key: string) {
  switch (key) {
    case 'missing-sources':
      return UploadCloud;
    case 'failed-uploads':
      return RefreshCcw;
    case 'stale-uploads':
      return Clock3;
    case 'uncategorized':
      return ReceiptText;
    case 'budget-overrun':
    case 'budget-warning':
    default:
      return AlertTriangle;
  }
}

function priorityClasses(priority: SmartNudge['priority']) {
  if (priority === 'high') {
    return 'bg-[var(--crit-bg)] text-[var(--crit-fg)] border border-[var(--crit-bar)]';
  }

  if (priority === 'medium') {
    return 'bg-[var(--pen-bg)] text-[var(--pen-fg)] border border-[var(--pen-bar)]';
  }

  return 'bg-[var(--pub-bg)] text-[var(--pub-fg)] border border-[var(--pub-bar)]';
}

function priorityRank(priority: SmartNudge['priority']) {
  if (priority === 'high') return 0;
  if (priority === 'medium') return 1;
  return 2;
}

export function SmartNudgesCard({ status }: { status: SmartNudgesStatus }) {
  const [visibleNudges, setVisibleNudges] = useState(() =>
    [...status.nudges].sort((left, right) => priorityRank(left.priority) - priorityRank(right.priority))
  );
  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null);
  const [pendingActionType, setPendingActionType] = useState<'snooze' | 'dismiss' | null>(null);

  const [lastNudges, setLastNudges] = useState(status.nudges);
  if (lastNudges !== status.nudges) {
    setLastNudges(status.nudges);
    setVisibleNudges(
      [...status.nudges].sort(
        (left, right) => priorityRank(left.priority) - priorityRank(right.priority)
      )
    );
  }

  async function handleStateChange(nudge: SmartNudge, action: 'snooze' | 'dismiss') {
    if (!nudge.snoozeKey || pendingActionKey) {
      return;
    }

    setPendingActionKey(nudge.snoozeKey);
    setPendingActionType(action);

    try {
      const response = await fetch('/api/dashboard/smart-nudges-snooze', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          nudgeKey: nudge.snoozeKey,
          action,
          ...(action === 'snooze' ? { snoozeDays: 7 } : {}),
        }),
      });

      if (!response.ok) {
        throw new Error(`Failed to ${action} smart nudge`);
      }

      setVisibleNudges((current) =>
        current.filter((item) => (item.snoozeKey || item.key) !== nudge.snoozeKey)
      );
      showToast(action === 'snooze' ? 'ההתראה הושתה לשבוע' : 'ההתראה נסגרה לתקופה', 'success');
    } catch (error) {
      console.error(`Smart nudge ${action} error:`, error);
      showToast(
        action === 'snooze'
          ? 'לא הצלחנו להשהות את ההתראה כרגע'
          : 'לא הצלחנו לסגור את ההתראה כרגע',
        'error'
      );
    } finally {
      setPendingActionKey(null);
      setPendingActionType(null);
    }
  }

  if (visibleNudges.length === 0) {
    return (
      <div className="ff-card ff-card-pad border-[var(--pub-bg)] bg-[var(--pub-bg)]">
        <div className="flex items-start gap-3">
          <div className="ff-icon-shell ff-icon-pub h-9 w-9">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 text-[var(--text-1)]">
              <h3 className="ff-title text-base sm:text-lg">התראות חכמות</h3>
              <Lightbulb className="h-4 w-4 text-[var(--pub-fg)]" />
            </div>
            <p className="mt-1 text-sm text-[var(--text-2)]">תקופה נוכחית: {status.periodLabel}</p>
            <p className="mt-3 text-sm text-[var(--pub-fg)]">
              כרגע אין סימנים מיוחדים שדורשים תשומת לב. הקצב, המקורות, והקליטה נראים יציבים.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="ff-card ff-card-pad">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-[var(--text-1)]">
            <h3 className="ff-title text-base sm:text-lg">התראות חכמות</h3>
            <Lightbulb className="h-4 w-4 text-[var(--pen-fg)]" />
          </div>
          <p className="mt-1 text-sm text-[var(--text-2)]">תקופה נוכחית: {status.periodLabel}</p>
        </div>
        <span className="ff-pill ff-pill-draft w-fit">
          {visibleNudges.length} תובנות פעילות
        </span>
      </div>

      <p className="mt-3 text-sm text-[var(--text-2)]">
        אלו סימנים חכמים שהמערכת מזהה עכשיו, לפני שהם הופכים לבעיה אמיתית או לפספוס בתמונת המצב.
      </p>

      <div className="mt-4 grid gap-3">
        {visibleNudges.map((nudge) => {
          const Icon = getNudgeIcon(nudge.key);
          const classes = toneClasses(nudge.tone);
          const isPending = pendingActionKey === nudge.snoozeKey;

          return (
            <div
              key={nudge.snoozeKey || nudge.key}
              className={`flex flex-col gap-3 rounded-[var(--r-xl)] border p-4 sm:flex-row sm:items-center sm:justify-between ${classes.card}`}
            >
              <div className="flex items-start gap-3">
                <div className={`ff-icon-shell h-9 w-9 ${classes.iconWrap}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-semibold text-[var(--text-1)]">{nudge.title}</h4>
                    <span
                      className={`inline-flex h-[22px] items-center rounded-full px-2.5 text-[10px] font-semibold ${priorityClasses(
                        nudge.priority
                      )}`}
                    >
                      {nudge.priorityLabel || 'שווה בדיקה'}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-[var(--text-2)]">{nudge.description}</p>
                </div>
              </div>

              <div className="flex shrink-0 flex-col gap-2 sm:min-w-44">
                {nudge.snoozeKey ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStateChange(nudge, 'dismiss')}
                      disabled={isPending}
                      className="ff-button-secondary disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isPending && pendingActionType === 'dismiss' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      סגור לתקופה
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStateChange(nudge, 'snooze')}
                      disabled={isPending}
                      className="ff-button-secondary disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isPending && pendingActionType === 'snooze' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Clock3 className="h-4 w-4" />
                      )}
                      השהה לשבוע
                    </button>
                  </>
                ) : null}

                <Link
                  href={nudge.href}
                  className={`ff-button-secondary ${classes.action}`}
                >
                  {nudge.actionLabel}
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
