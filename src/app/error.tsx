'use client';

import { useState } from 'react';

export default function GlobalRouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('לא הצלחנו לטעון את הנתונים. אפשר לנסות שוב בעוד כמה רגעים.');
  async function retry() {
    setChecking(true);
    try {
      const response = await fetch('/api/system/health', { cache: 'no-store' });
      if (response.status === 401) { window.location.replace('/login'); return; }
      if (!response.ok) { setMessage('מסד הנתונים לא זמין כרגע. נסו שוב בעוד כמה רגעים.'); return; }
      reset();
      window.location.reload();
    } catch { setMessage('לא ניתן להתחבר לשרת כרגע.'); }
    finally { setChecking(false); }
  }
  return (
    <main className="ff-card mx-auto mt-12 max-w-lg space-y-4 p-6 text-right">
      <h1 className="ff-title text-xl">טעינת הנתונים נכשלה</h1>
      <p role="status">{message}</p>
      <button className="ff-button-primary" onClick={retry} disabled={checking}>
        {checking ? 'בודק חיבור…' : 'ניסיון נוסף'}
      </button>
    </main>
  );
}
