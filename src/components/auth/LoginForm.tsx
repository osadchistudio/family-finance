'use client';

import { FormEvent, useState } from 'react';
import { Loader2, Lock, Mail } from 'lucide-react';

export function LoginForm() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLoading) return;

    setError('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, rememberMe }),
      });

      if (!response.ok) {
        const result = await response.json();
        setError(result?.error || 'התחברות נכשלה');
        return;
      }

      window.location.replace(window.location.origin);
    } catch {
      setError('שגיאת רשת, נסה שוב');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="ff-card w-full max-w-md p-6 sm:p-8">
      <div className="mb-6 text-center">
        <p className="ff-eyebrow">Family Finance</p>
        <h1 className="ff-title mt-2 text-2xl">כניסה למערכת</h1>
        <p className="mt-1 text-sm text-[var(--text-2)]">כניסה באמצעות כתובת הדוא״ל והסיסמה</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-medium text-[var(--text-2)]">
            דוא״ל
          </label>
          <div className="relative">
            <Mail className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-3)]" />
            <input
              id="email"
              dir="ltr"
              type="email"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoComplete="username"
              className="w-full rounded-[var(--r-md)] border border-[var(--border-default)] bg-[var(--surface-raised)] py-2 pr-9 pl-3 text-[var(--text-1)] outline-none transition focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--surface-sunken)]"
              placeholder="name@example.com"
            />
          </div>
        </div>

        <div>
          <label htmlFor="password" className="mb-1 block text-sm font-medium text-[var(--text-2)]">
            סיסמה
          </label>
          <div className="relative">
            <Lock className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-3)]" />
            <input
              id="password"
              dir="ltr"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="w-full rounded-[var(--r-md)] border border-[var(--border-default)] bg-[var(--surface-raised)] py-2 pr-9 pl-3 text-[var(--text-1)] outline-none transition focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--surface-sunken)]"
              placeholder="••••••••"
            />
          </div>
        </div>

        <label className="flex cursor-pointer select-none items-center gap-2">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-4 w-4 rounded border-[var(--border-default)] text-[var(--brand)] focus:ring-[var(--surface-sunken)]"
          />
          <span className="text-sm text-[var(--text-2)]">זכור אותי</span>
        </label>

        {error && (
          <div role="alert" className="rounded-[var(--r-md)] border border-[var(--crit-bg)] bg-[var(--crit-bg)] px-3 py-2 text-sm text-[var(--crit-fg)]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading}
          className="ff-button-primary w-full disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              מתחבר...
            </>
          ) : (
            'התחבר'
          )}
        </button>
      </form>
    </div>
  );
}
