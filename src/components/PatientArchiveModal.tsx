import { useMemo, useState } from 'react';
import {
  Archive,
  CalendarClock,
  RotateCcw,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type { ArchivedPatientSpecialtyFile } from '../types/dental.ts';

interface PatientArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  archivedFiles: ArchivedPatientSpecialtyFile[];
  onRestore?: (record: ArchivedPatientSpecialtyFile) => Promise<void>;
  onDeletePermanent?: (recordId: string) => Promise<void>;
}

function formatArchiveDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export function PatientArchiveModal({
  isOpen,
  onClose,
  archivedFiles,
  onRestore,
  onDeletePermanent,
}: PatientArchiveModalProps) {
  const [search, setSearch] = useState('');
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return archivedFiles;
    return archivedFiles.filter(
      (item) =>
        item.patientName.toLowerCase().includes(q) ||
        item.patientPhone.toLowerCase().includes(q) ||
        item.specialty.toLowerCase().includes(q) ||
        (item.fileCode || '').toLowerCase().includes(q) ||
        (item.archiveReason || '').toLowerCase().includes(q) ||
        (item.diagnosis || '').toLowerCase().includes(q)
    );
  }, [archivedFiles, search]);

  if (!isOpen) return null;

  async function handleRestoreClick(record: ArchivedPatientSpecialtyFile) {
    if (!onRestore) return;
    setErrorMsg('');
    setSuccessMsg('');
    setRestoringId(record.id);
    try {
      await onRestore(record);
      setSuccessMsg(`تمت استعادة ملف «${record.specialty}» للمريض ${record.patientName}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر استعادة الملف من الأرشيف.');
    } finally {
      setRestoringId(null);
    }
  }

  async function handlePermanentDeleteClick(record: ArchivedPatientSpecialtyFile) {
    if (!onDeletePermanent) return;
    setErrorMsg('');
    setSuccessMsg('');
    setDeletingId(record.id);
    try {
      await onDeletePermanent(record.id);
      setConfirmDeleteId(null);
      setSuccessMsg(`تم حذف ملف «${record.specialty}» للمريض ${record.patientName} نهائياً.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف الملف نهائياً.');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="patient-archive-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-l from-amber-50/70 via-white to-white px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-600 text-white shadow-xs">
              <Archive className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="patient-archive-title"
                className="truncate font-display text-sm font-bold text-slate-900 sm:text-base"
              >
                أرشيف الملفات المحذوفة ({archivedFiles.length})
              </h2>
              <p className="truncate text-[11px] text-slate-500">
                متاح لمدير العيادة فقط — يمكنك استعادة أي ملف أو حذفه نهائياً
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الأرشيف"
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search & Messages */}
        <div className="space-y-2.5 border-b border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-5">
          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث باسم المريض أو الهاتف أو التخصص أو سبب الأرشفة..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-9 pl-8 text-xs text-slate-900 outline-none focus:border-amber-600 focus:ring-2 focus:ring-amber-600/10"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="مسح البحث"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
              {successMsg}
            </div>
          )}
        </div>

        {/* Archived Files List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-12 text-center">
              <Archive className="mb-2.5 h-8 w-8 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">
                {archivedFiles.length === 0
                  ? 'لا توجد ملفات في الأرشيف حالياً.'
                  : 'لا توجد نتائج مطابقة للبحث في الأرشيف.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                عند حذف أي ملف تخصص من قبل المدير سيتم نقله تلقائياً إلى هنا.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((record) => {
                const isConfirming = confirmDeleteId === record.id;
                const isRestoring = restoringId === record.id;
                const isDeleting = deletingId === record.id;
                const treatmentsCount = record.toothTreatments?.length ?? 0;

                return (
                  <article
                    key={record.id}
                    className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs transition-colors hover:border-amber-200 sm:p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-display text-sm font-bold text-slate-900">
                            <User className="h-3.5 w-3.5 text-slate-400" />
                            <span>{record.patientName}</span>
                          </span>
                          <span
                            dir="ltr"
                            className="font-mono text-[11px] font-medium text-slate-500"
                          >
                            {record.patientPhone}
                          </span>
                          <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                            {record.specialty}
                          </span>
                          {record.fileCode && (
                            <span className="font-mono text-[10px] font-semibold text-slate-500">
                              {record.fileCode}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="h-3 w-3 text-amber-600" />
                            <span>تاريخ الأرشفة: {formatArchiveDate(record.archivedAt)}</span>
                          </span>
                          {record.archivedByName && (
                            <span>بواسطة: {record.archivedByName}</span>
                          )}
                          {record.attendingDoctor && (
                            <span>الطبيب: {record.attendingDoctor.split('—')[0].trim()}</span>
                          )}
                        </div>

                        {record.archiveReason && (
                          <div className="mt-1 rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                            سبب الأرشفة: {record.archiveReason}
                          </div>
                        )}

                        {(record.diagnosis || record.treatmentPlan || treatmentsCount > 0) && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                            {record.diagnosis && (
                              <span className="max-w-full truncate rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                                التشخيص: {record.diagnosis}
                              </span>
                            )}
                            {treatmentsCount > 0 && (
                              <span className="rounded-md bg-violet-50 px-2 py-0.5 font-medium text-violet-800">
                                {treatmentsCount} سجل علاج على الدنتال شارت
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {onRestore && (
                          <button
                            type="button"
                            disabled={isRestoring || isDeleting}
                            onClick={() => void handleRestoreClick(record)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>{isRestoring ? 'جاري الاستعادة...' : 'استعادة'}</span>
                          </button>
                        )}
                        {onDeletePermanent && (
                          isConfirming ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => void handlePermanentDeleteClick(record)}
                                className="min-h-[36px] rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                              >
                                {isDeleting ? 'جاري الحذف...' : 'تأكيد النهائي'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                              >
                                تراجع
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isRestoring}
                              onClick={() => setConfirmDeleteId(record.id)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>حذف نهائي</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
