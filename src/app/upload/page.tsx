import { requirePageSession } from '@/lib/access';
import { AccountActivity } from '@/components/upload/AccountActivity';
import { FileUploadZone } from '@/components/upload/FileUploadZone';
import { RecentUploadsList, type RecentUploadItem } from '@/components/upload/RecentUploadsList';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

async function getRecentUploads() {
  try {
    return await prisma.fileUpload.findMany({
      take: 10,
      orderBy: { processedAt: 'desc' },
      select: {
        id: true,
        filename: true,
        rowCount: true,
        status: true,
        source: true,
        processedAt: true,
        _count: {
          select: {
            transactions: true,
          },
        },
        account: {
          select: {
            name: true,
          },
        },
      },
    });
  } catch (error) {
    console.error('Upload page recent uploads load error:', error);
    return null;
  }
}

export default async function UploadPage() {
  await requirePageSession();
  const recentUploads = await getRecentUploads();
  const serializedRecentUploads: RecentUploadItem[] = (recentUploads ?? []).map((upload) => ({
    id: upload.id,
    filename: upload.filename,
    rowCount: upload.rowCount,
    status: upload.status,
    source: upload.source,
    processedAt: upload.processedAt.toISOString(),
    accountName: upload.account.name,
    transactionCount: upload._count.transactions,
  }));

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="ff-page-header">
        <div>
          <h1>ייבוא דוחות</h1>
          <p>בחרו קבצים מהבנק או מחברת האשראי. הייבוא יתחיל רק אחרי אישור.</p>
        </div>
        <a href="#activity" className="ff-button-secondary">בדיקת פעילות לפי חודש</a>
      </div>
      <FileUploadZone />
      <details className="text-sm text-[var(--text-2)]">
        <summary className="font-medium text-[var(--brand)]">איך מורידים דוח תנועות?</summary>
        <div className="mt-3 space-y-2">
          <p><strong>בנק הפועלים</strong> · בתנועות בחשבון בוחרים תאריכים ומייצאים לאקסל.</p>
          <p><strong>ישראכרט</strong> · בפירוט עסקאות בוחרים כרטיס ותקופה ומייצאים לאקסל. תאריך החיוב עשוי להיות שונה מתאריך העסקה.</p>
          <p><strong>בנק לאומי</strong> · בפעולות בחשבון בוחרים הורדה לאקסל.</p>
          <p><strong>לאומי קארד</strong> · בפירוט עסקאות בוחרים ייצוא.</p>
        </div>
      </details>
      <AccountActivity />
      <section className="ff-card ff-card-pad">
        {recentUploads ? <RecentUploadsList recentUploads={serializedRecentUploads} /> :
          <p role="alert">היסטוריית הייבוא אינה זמינה כרגע. נסו לרענן את העמוד.</p>}
      </section>
    </div>
  );
}
