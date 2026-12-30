import { requirePageSession } from '@/lib/access';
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
    return [];
  }
}

export default async function UploadPage() {
  await requirePageSession();
  const recentUploads = await getRecentUploads();
  const serializedRecentUploads: RecentUploadItem[] = recentUploads.map((upload) => ({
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
    <div className="max-w-4xl mx-auto">
      <div className="ff-card ff-card-pad mb-8">
        <p className="ff-eyebrow">Upload</p>
        <h1 className="ff-title mt-2 text-2xl">העלאת קבצים</h1>
        <p className="mt-1 text-[var(--text-2)]">
          העלה קבצי תנועות מהבנק או מחברת האשראי שלך
        </p>
      </div>

      <div className="ff-card p-6">
        <FileUploadZone />
      </div>

      <div className="ff-card mt-8 p-6">
        <RecentUploadsList recentUploads={serializedRecentUploads} />
      </div>

      <div className="ff-muted-panel mt-8 p-4">
        <h3 className="font-medium text-[var(--text-1)]">איך להוריד קובץ תנועות?</h3>
        <div className="mt-3 space-y-2 text-sm text-[var(--text-2)]">
          <p><strong>בנק הפועלים:</strong> היכנס לחשבון → תנועות בחשבון → ייצוא לאקסל</p>
          <p><strong>בנק לאומי:</strong> היכנס לחשבון → פעולות בחשבון → הורדה לאקסל</p>
          <p><strong>ישראכרט:</strong> היכנס לאתר → פירוט חיובים → ייצוא לאקסל</p>
          <p><strong>לאומי קארד:</strong> היכנס לאתר → פירוט עסקאות → ייצוא</p>
        </div>
      </div>
    </div>
  );
}
