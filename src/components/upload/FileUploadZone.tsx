'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, FileSpreadsheet, Check, AlertCircle, Loader2, X, ChevronLeft } from 'lucide-react';
import type { Institution } from '@prisma/client';

interface Result {
  fileName: string;
  accountName?: string;
  imported?: number;
  total?: number;
  rowCount?: number;
  duplicates?: number;
  skippedRows?: number;
  correctedExisting?: number;
  errors?: number;
  error?: string;
}

const labels: Record<Institution, string> = {
  BANK_HAPOALIM: 'בנק הפועלים',
  ISRACARD: 'ישראכרט',
  BANK_LEUMI: 'בנק לאומי',
  LEUMI_CARD: 'לאומי קארד',
  OTHER: 'אחר',
};

const fileKey = (file: File) => JSON.stringify([file.name, file.size, file.lastModified]);

export function FileUploadZone() {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const locked = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [source, setSource] = useState<Institution | ''>('');
  const [queue, setQueue] = useState<File[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  function stage(files: FileList) {
    if (locked.current || !files.length) return;
    const batch = new Map(queue.map(file => [fileKey(file), file]));
    let invalid = 0;
    let repeats = 0;
    for (const file of Array.from(files)) {
      if (!/\.(csv|xlsx|pdf)$/i.test(file.name) || !file.size || file.size > 20 * 1024 * 1024) invalid++;
      else if (batch.has(fileKey(file))) repeats++;
      else batch.set(fileKey(file), file);
    }
    setNotice([
      invalid && `קבצים ריקים, גדולים מדי או בפורמט לא נתמך לא נוספו (${invalid})`,
      repeats && `קבצים שכבר ברשימה לא נוספו שוב (${repeats})`,
    ].filter(Boolean).join(' · '));
    setQueue([...batch.values()]);
  }

  async function submit() {
    if (locked.current || !queue.length) return;
    locked.current = true;
    setBusy(true);
    setNotice('');
    setResults([]);
    try {
      // Serialize: each file must see the previous file's committed duplicates.
      for (const file of queue) {
        const body = new FormData();
        body.append('file', file);
        if (source) body.append('institution', source);
        let result: Result;
        try {
          const response = await fetch('/api/upload', { method: 'POST', body });
          if (response.status === 401) {
            result = { fileName: file.name, error: 'החיבור פג. יש להתחבר מחדש ולבחור שוב את הקובץ.' };
          } else if (response.status === 400) {
            result = { fileName: file.name, error: 'לא נמצאו תנועות שניתן לקרוא. בדקו את מקור הדוח ואת פורמט הקובץ.' };
          } else {
            const data = await response.json();
            if (!response.ok || !data.success) throw new Error('unknown result');
            result = { ...data, fileName: file.name };
          }
        } catch {
          result = { fileName: file.name, error: 'לא התקבל אישור קליטה. בדקו את ההעלאות האחרונות ואת התנועות לפני ניסיון נוסף.' };
        }
        setQueue(prev => prev.slice(1));
        setResults(prev => [...prev, result]);
        if (result.error || result.errors) {
          setNotice('הייבוא נעצר לבדיקה. קבצים שעדיין ברשימה טרם נשלחו.');
          break;
        }
      }
    } finally {
      locked.current = false;
      setBusy(false);
      router.refresh();
    }
  }

  return (
    <section className="ff-card ff-card-pad space-y-4" aria-label="בחירת דוחות">
      <fieldset disabled={busy}>
        <legend className="ff-title mb-3 text-base">מקור הדוחות</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {(['', ...Object.keys(labels)] as (Institution | '')[]).map(value => (
            <button type="button" key={value} aria-pressed={source === value} onClick={() => setSource(value)}
              className="flex min-h-11 items-center justify-center gap-1 rounded-lg border border-[var(--border-default)] text-sm font-medium hover:bg-[var(--surface-page)] aria-pressed:border-[var(--brand)] aria-pressed:bg-[var(--live-bg)] aria-pressed:text-[var(--brand-dark)]">
              {source === value && <Check size={16} />}{value ? labels[value] : 'זיהוי אוטומטי'}
            </button>
          ))}
        </div>
      </fieldset>

      <input type="file" hidden multiple ref={picker} accept=".csv,.xlsx,.pdf" disabled={busy}
        onChange={event => {
          if (event.target.files) stage(event.target.files);
          event.target.value = '';
        }} />
      <button type="button" disabled={busy} onClick={() => picker.current?.click()}
        onDragOver={event => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={event => { event.preventDefault(); setDragging(false); stage(event.dataTransfer.files); }}
        className={`flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors hover:border-[var(--brand)] ${dragging ? 'border-[var(--brand)] bg-[var(--live-bg)]' : 'border-[var(--border-strong)] bg-[var(--surface-page)]'}`}>
        <Upload className="text-[var(--brand)]" size={25} />
        <span className="font-medium">בחירת קבצים או גרירה לכאן</span>
        <span className="text-sm text-[var(--text-2)]"><bdi dir="ltr">XLSX, CSV, PDF</bdi> · עד 20 מ״ב לקובץ</span>
      </button>
      {notice && <p role="alert" className="text-sm text-[var(--pen-fg)]">{notice}</p>}
      {queue.length > 0 && (
        <div className="space-y-3">
          <p className="text-sm font-medium">לבדיקה לפני ייבוא · {source ? labels[source] : 'זיהוי אוטומטי לכל קובץ'}</p>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {queue.map((file, index) => (
              <li key={fileKey(file)} className="flex items-center gap-2 py-2 text-sm">
                {busy && index === 0 ? <Loader2 className="shrink-0 animate-spin" size={18} /> : <FileSpreadsheet size={18} className="shrink-0" />}
                <bdi className="min-w-0 flex-1 break-all">{file.name}</bdi>
                <span dir="ltr">{Math.ceil(file.size / 1024)} KB</span>
                <button type="button" aria-label={`הסרת ${file.name} מהרשימה`} disabled={busy}
                  className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-[var(--surface-sunken)]"
                  onClick={() => setQueue(prev => prev.filter(item => item !== file))}><X size={17} /></button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="ff-button-primary disabled:opacity-60" disabled={busy} onClick={submit}>
              {busy ? 'מייבא…' : `אישור ייבוא (${queue.length})`}
            </button>
            <button type="button" className="ff-button-secondary" disabled={busy} onClick={() => { setQueue([]); setNotice(''); }}>ביטול</button>
            <p className="text-sm text-[var(--text-2)]">המערכת תבדוק כפילויות ותוכל לעדכן תנועות קיימות.</p>
          </div>
        </div>
      )}
      <div aria-live="polite" className="space-y-3 empty:hidden">
        {results.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="ff-title">תוצאות הייבוא</h2>
            <Link href="/transactions" className="inline-flex items-center text-sm font-medium text-[var(--brand)]">לכל התנועות <ChevronLeft size={16} /></Link>
          </div>
        )}
        {results.map((result, index) => (
          <div key={result.fileName + index} className="ff-subtle-card space-y-1 p-3 text-sm">
            <div className="flex items-center gap-2">
              {result.error || result.errors || result.skippedRows ? <AlertCircle size={18} className="shrink-0 text-[var(--pen-fg)]" /> : <Check size={18} className="shrink-0 text-[var(--brand)]" />}
              <bdi className="break-all font-medium">{result.fileName}</bdi>
            </div>
            {result.error ? <p role="alert" className="text-[var(--crit-fg)]">{result.error}</p> : (
              <>
                <p>{result.accountName} · תנועות חדשות {result.imported} · כפילויות {result.duplicates} · עדכונים ברשומות קיימות {result.correctedExisting ?? 0}</p>
                <p className="text-[var(--text-2)]">שורות בקובץ {result.rowCount} · תנועות שזוהו {result.total} · שורות שדולגו {result.skippedRows} · שגיאות {result.errors ?? 0}</p>
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
