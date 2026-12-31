'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { showToast } from '@/components/ui/Toast';

export function ResetData() {
  const router = useRouter();
  const [confirmation, setConfirmation] = useState('');
  const [resetError, setResetError] = useState('');
  const [showResetModal, setShowResetModal] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const handleResetDatabase = async () => {
    if (isResetting) return;
    if (!confirmation) {
      setResetError('יש להקליד את הסיסמה כדי לאשר.');
      return;
    }
    setIsResetting(true);
    try {
      const response = await fetch('/api/reset', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: confirmation }),
      });
      if (!response.ok) setResetError('המחיקה לא בוצעה. בדקו את הסיסמה ונסו שוב.');
      if (response.ok) {
        setResetError('');
        showToast('נתוני החשבונות נמחקו', 'success');
        setShowResetModal(false);
        router.refresh();
      }
    } catch {
      setResetError('החיבור נקטע. יש לבדוק את מצב הנתונים לפני ניסיון נוסף.');
    } finally {
      setConfirmation('');
      setIsResetting(false);
    }
  };

  return (
    <details className="ff-card ff-card-pad">
      <summary className="font-medium text-[var(--crit-fg)]">מחיקת נתוני החשבונות</summary>
      <p className="my-4 text-sm text-[var(--text-2)]">מחיקת כל החשבונות, התנועות ורשומות הייבוא דורשת אישור באמצעות הסיסמה.</p>
      <div className="flex justify-stretch sm:justify-end">
        <button
          onClick={() => setShowResetModal(true)}
          className="ff-button-secondary ff-button-danger w-full sm:w-auto"
        >
          <Trash2 className="h-4 w-4" />
          מחיקת כל הנתונים
        </button>
      </div>

      <ConfirmModal
        isOpen={showResetModal}
        title="מחיקת כל הנתונים"
        message="פעולה זו תמחק את כל התנועות, החשבונות והקבצים שהועלו. הקטגוריות ומילות המפתח יישמרו. פעולה זו אינה ניתנת לביטול."
        confirmText={isResetting ? 'מוחק...' : 'מחק הכל'}
        cancelText="ביטול"
        variant="danger"
        onConfirm={handleResetDatabase}
        onCancel={() => { if (isResetting) return; setConfirmation(''); setResetError(''); setShowResetModal(false); }}
      >
        <label className="mt-4 block">סיסמה לאישור המחיקה
          <input type="password" autoComplete="current-password" value={confirmation}
            className="mt-1 block w-full rounded border p-2" onChange={e => setConfirmation(e.target.value)} />
        </label>
        {resetError && <p role="alert" className="mt-2 text-red-700">{resetError}</p>}
      </ConfirmModal>

    </details>
  );
}
