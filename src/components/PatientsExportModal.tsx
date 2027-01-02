import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileSpreadsheet, Printer, X } from 'lucide-react';
import type { PatientRecordSummary } from './PatientOverview.tsx';

type ExportScope = 'all' | 'filtered' | 'active';

interface PatientsExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  allPatients: PatientRecordSummary[];
  filteredPatients: PatientRecordSummary[];
  activePatient: PatientRecordSummary | null;
  hasActiveFilters: boolean;
  todayIso: string;
  clinicName?: string;
  clinicPhone?: string;
  clinicAddress?: string;
}

function csvCell(value: string | number | undefined | null): string {
  const raw = value === undefined || value === null ? '' : String(value);
  const safeFormula = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safeFormula.replace(/"/g, '""')}"`;
}

function cleanDoctorName(raw?: string): string {
  const text = (raw || '').split('—')[0].trim();
  return text || '—';
}

function formatMoney(value: number): string {
  return `${Math.round(value).toLocaleString('en-US')} ج.م`;
}

function resolveLastVisit(patient: PatientRecordSummary): string {
  const dates: string[] = [];
  if (patient.lastPreviousVisitDate && /^\d{4}-\d{2}-\d{2}$/.test(patient.lastPreviousVisitDate)) {
    dates.push(patient.lastPreviousVisitDate);
  }
  for (const file of patient.specialtyFiles) {
    if (file.lastVisitDate && /^\d{4}-\d{2}-\d{2}$/.test(file.lastVisitDate)) {
      dates.push(file.lastVisitDate);
    }
  }
  if (dates.length === 0) return '';
  dates.sort();
  return dates[dates.length - 1];
}

function formatToothTreatmentsText(
  treatments?: PatientRecordSummary['specialtyFiles'][number]['toothTreatments']
): string {
  if (!Array.isArray(treatments) || treatments.length === 0) return '';
  return treatments
    .map((t) => {
      const sessionText = t.sessionNumber ? ` (جلسة ${t.sessionNumber})` : '';
      const dateText = t.date ? ` [${t.date}]` : '';
      return `#${t.toothFdi}: ${t.procedure}${sessionText}${dateText}`;
    })
    .join(' | ');
}

function buildPatientsCsv(
  patients: PatientRecordSummary[],
  includeMedicalDetails: boolean
): string {
  const headers = [
    'اسم المريض',
    'رقم الهاتف',
    'الرقم القومي',
    'العمر',
    'النوع',
    'فصيلة الدم',
    'الطبيب الأساسي',
    'تاريخ آخر زيارة',
    'عدد الزيارات المكتملة',
    'عدد ملفات التخصصات',
    'التكلفة الإجمالية',
    'المدفوع',
    'المتبقي',
    'الحساسية',
    'الأمراض المزمنة',
    'الأدوية الحالية',
    'ملاحظات عامة',
  ];

  if (includeMedicalDetails) {
    headers.push(
      'التخصص',
      'كود الملف',
      'حالة الملف',
      'طبيب التخصص',
      'الشكوى الرئيسية',
      'التشخيص',
      'خطة العلاج',
      'الوصفات الطبية',
      'موضع العلاج / الأسنان',
      'علاجات الأسنان والجلسات',
      'ملاحظات سريرية'
    );
  }

  const rows: string[] = [headers.map((h) => csvCell(h)).join(',')];

  for (const p of patients) {
    const gp = p.generalProfile;
    const baseCols = [
      p.patientName,
      p.patientPhone,
      p.patientNationalId || '',
      typeof p.patientAge === 'number' ? p.patientAge : '',
      gp?.gender || '',
      gp?.bloodType || '',
      cleanDoctorName(p.primaryDoctor),
      resolveLastVisit(p),
      p.completedVisitsCount,
      p.specialtyFiles.length,
      Math.round(p.totalTreatmentCost),
      Math.round(p.totalPaidAmount),
      Math.round(p.outstandingBalance),
      gp?.allergies || '',
      gp?.chronicDiseases || '',
      gp?.currentMedications || '',
      gp?.generalNotes || '',
    ];

    if (!includeMedicalDetails || p.specialtyFiles.length === 0) {
      const fullRow = includeMedicalDetails
        ? [...baseCols, ...Array<string>(11).fill('')]
        : baseCols;
      rows.push(fullRow.map((v) => csvCell(v)).join(','));
      continue;
    }

    for (const file of p.specialtyFiles) {
      rows.push(
        [
          ...baseCols,
          file.specialty,
          file.fileCode || '',
          file.status,
          cleanDoctorName(file.attendingDoctor),
          file.chiefComplaint || '',
          file.diagnosis || '',
          file.treatmentPlan || '',
          file.prescriptions || '',
          file.treatmentSite || '',
          formatToothTreatmentsText(file.toothTreatments),
          file.clinicalNotes || '',
        ]
          .map((v) => csvCell(v))
          .join(',')
      );
    }
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export function PatientsExportModal({
  isOpen,
  onClose,
  allPatients,
  filteredPatients,
  activePatient,
  hasActiveFilters,
  todayIso,
  clinicName,
  clinicPhone,
  clinicAddress,
}: PatientsExportModalProps) {
  const [scope, setScope] = useState<ExportScope>('all');
  const [includeMedicalDetails, setIncludeMedicalDetails] = useState(true);
  const [exportNotice, setExportNotice] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (hasActiveFilters && filteredPatients.length > 0) {
      setScope('filtered');
    } else if (activePatient && allPatients.length === 1) {
      setScope('active');
    } else {
      setScope('all');
    }
    setExportNotice('');
  }, [isOpen, hasActiveFilters, filteredPatients.length, activePatient, allPatients.length]);

  const targetPatients = useMemo<PatientRecordSummary[]>(() => {
    if (scope === 'filtered') return filteredPatients;
    if (scope === 'active') return activePatient ? [activePatient] : [];
    return allPatients;
  }, [scope, allPatients, filteredPatients, activePatient]);

  const summaryStats = useMemo(() => {
    let totalFiles = 0;
    let totalCost = 0;
    let totalPaid = 0;
    let totalBalance = 0;
    for (const p of targetPatients) {
      totalFiles += p.specialtyFiles.length;
      totalCost += p.totalTreatmentCost;
      totalPaid += p.totalPaidAmount;
      totalBalance += p.outstandingBalance;
    }
    return { totalFiles, totalCost, totalPaid, totalBalance };
  }, [targetPatients]);

  if (!isOpen) return null;

  const resolvedClinic = clinicName?.trim() || 'العيادة الطبية';
  const scopeLabel =
    scope === 'active' && activePatient
      ? `ملف المريض: ${activePatient.patientName}`
      : scope === 'filtered'
        ? `نتائج البحث والفلترة (${targetPatients.length} مريض)`
        : `كل المرضى المسجلين (${targetPatients.length} مريض)`;

  const handleDownloadCsv = () => {
    if (targetPatients.length === 0) return;
    const csvContent = buildPatientsCsv(targetPatients, includeMedicalDetails);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const suffix =
      scope === 'active' ? 'patient-file' : scope === 'filtered' ? 'patients-filtered' : 'patients-all';
    link.download = `${suffix}-${todayIso}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportNotice(`تم تصدير ${targetPatients.length} مريض بصيغة CSV بنجاح.`);
  };

  const handlePrintPdf = () => {
    if (targetPatients.length === 0) return;
    window.print();
  };

  const printableReport = (
    <article
      dir="rtl"
      className="mx-auto w-full max-w-[210mm] bg-white p-6 text-slate-900 sm:p-8"
    >
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl font-bold text-slate-900">{resolvedClinic}</h1>
          <p className="text-xs font-semibold text-blue-800">
            تقرير قائمة المرضى والملفات الطبية — {scopeLabel}
          </p>
          {(clinicPhone?.trim() || clinicAddress?.trim()) && (
            <p className="text-[11px] text-slate-500">
              {[clinicAddress?.trim(), clinicPhone?.trim()].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <div className="text-left text-[11px] text-slate-600 space-y-0.5">
          <p className="font-mono tabular-nums">تاريخ التصدير: {todayIso}</p>
          <p className="font-mono tabular-nums">عدد المرضى: {targetPatients.length}</p>
          <p className="font-mono tabular-nums">عدد ملفات التخصصات: {summaryStats.totalFiles}</p>
        </div>
      </header>

      <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center text-xs">
        <div>
          <p className="text-[10px] font-semibold text-slate-500">إجمالي التكلفة</p>
          <p className="mt-0.5 font-mono font-bold tabular-nums text-slate-900">
            {formatMoney(summaryStats.totalCost)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold text-slate-500">إجمالي المدفوع</p>
          <p className="mt-0.5 font-mono font-bold tabular-nums text-sky-700">
            {formatMoney(summaryStats.totalPaid)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold text-slate-500">إجمالي المتبقي</p>
          <p className="mt-0.5 font-mono font-bold tabular-nums text-rose-700">
            {formatMoney(summaryStats.totalBalance)}
          </p>
        </div>
      </div>

      <section className="mt-5">
        <h2 className="mb-2 text-xs font-bold text-slate-800">
          ملخص قائمة المرضى ({targetPatients.length})
        </h2>
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full border-collapse text-right text-[11px]">
            <thead>
              <tr className="bg-slate-100 text-slate-700">
                <th className="border-b border-slate-200 px-2.5 py-2">#</th>
                <th className="border-b border-slate-200 px-2.5 py-2">الاسم</th>
                <th className="border-b border-slate-200 px-2.5 py-2">الهاتف</th>
                <th className="border-b border-slate-200 px-2.5 py-2">الرقم القومي</th>
                <th className="border-b border-slate-200 px-2.5 py-2">آخر زيارة</th>
                <th className="border-b border-slate-200 px-2.5 py-2">الزيارات</th>
                <th className="border-b border-slate-200 px-2.5 py-2">المتبقي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {targetPatients.map((p, idx) => (
                <tr key={p.key} className="align-top">
                  <td className="px-2.5 py-2 font-mono tabular-nums text-slate-500">{idx + 1}</td>
                  <td className="px-2.5 py-2 font-bold text-slate-900">{p.patientName}</td>
                  <td className="px-2.5 py-2 font-mono tabular-nums text-slate-700" dir="ltr">
                    {p.patientPhone || '—'}
                  </td>
                  <td className="px-2.5 py-2 font-mono tabular-nums text-slate-600" dir="ltr">
                    {p.patientNationalId || '—'}
                  </td>
                  <td className="px-2.5 py-2 font-mono tabular-nums text-slate-600">
                    {resolveLastVisit(p) || '—'}
                  </td>
                  <td className="px-2.5 py-2 font-mono tabular-nums text-slate-700">
                    {p.completedVisitsCount}
                  </td>
                  <td className="px-2.5 py-2 font-mono font-bold tabular-nums text-slate-900">
                    {formatMoney(p.outstandingBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {includeMedicalDetails && (
        <section className="mt-6 space-y-3">
          <h2 className="border-b border-slate-200 pb-1.5 text-xs font-bold text-slate-800">
            تفاصيل الملفات الطبية والتخصصات
          </h2>
          {targetPatients.map((p) => {
            const gp = p.generalProfile;
            const hasMedicalInfo =
              Boolean(gp?.allergies || gp?.chronicDiseases || gp?.currentMedications || gp?.generalNotes) ||
              p.specialtyFiles.length > 0;
            if (!hasMedicalInfo) return null;
            return (
              <div
                key={`med-${p.key}`}
                className="break-inside-avoid rounded-xl border border-slate-200 p-3.5 text-[11px] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-1.5">
                  <p className="text-xs font-bold text-slate-900">
                    {p.patientName}
                    {p.patientPhone ? (
                      <span className="mr-2 font-mono text-[10px] font-normal text-slate-500" dir="ltr">
                        {p.patientPhone}
                      </span>
                    ) : null}
                  </p>
                  <span className="text-[10px] font-semibold text-blue-800">
                    الطبيب: {cleanDoctorName(p.primaryDoctor)}
                  </span>
                </div>

                {(gp?.allergies || gp?.chronicDiseases || gp?.currentMedications) && (
                  <div className="grid grid-cols-1 gap-1.5 rounded-lg bg-slate-50 p-2 sm:grid-cols-3">
                    {gp?.allergies && (
                      <p>
                        <span className="font-bold text-rose-700">الحساسية: </span>
                        {gp.allergies}
                      </p>
                    )}
                    {gp?.chronicDiseases && (
                      <p>
                        <span className="font-bold text-slate-700">الأمراض المزمنة: </span>
                        {gp.chronicDiseases}
                      </p>
                    )}
                    {gp?.currentMedications && (
                      <p>
                        <span className="font-bold text-slate-700">الأدوية: </span>
                        {gp.currentMedications}
                      </p>
                    )}
                  </div>
                )}

                {p.specialtyFiles.length > 0 && (
                  <div className="space-y-1.5">
                    {p.specialtyFiles.map((file) => {
                      const toothText = formatToothTreatmentsText(file.toothTreatments);
                      return (
                        <div
                          key={file.id}
                          className="rounded-lg border border-slate-100 bg-white px-2.5 py-2 space-y-0.5"
                        >
                          <p className="font-bold text-blue-900">
                            ملف {file.specialty} ({file.status})
                            {file.fileCode ? ` — ${file.fileCode}` : ''}
                            {file.attendingDoctor ? ` · ${cleanDoctorName(file.attendingDoctor)}` : ''}
                          </p>
                          {file.diagnosis && (
                            <p>
                              <span className="font-semibold text-slate-700">التشخيص: </span>
                              {file.diagnosis}
                            </p>
                          )}
                          {file.treatmentPlan && (
                            <p>
                              <span className="font-semibold text-slate-700">خطة العلاج: </span>
                              {file.treatmentPlan}
                            </p>
                          )}
                          {file.prescriptions && (
                            <p>
                              <span className="font-semibold text-slate-700">الأدوية: </span>
                              {file.prescriptions}
                            </p>
                          )}
                          {file.treatmentSite && (
                            <p>
                              <span className="font-semibold text-slate-700">موضع العلاج: </span>
                              {file.treatmentSite}
                            </p>
                          )}
                          {toothText && (
                            <p>
                              <span className="font-semibold text-slate-700">علاجات الأسنان: </span>
                              {toothText}
                            </p>
                          )}
                          {file.clinicalNotes && (
                            <p className="text-slate-600">{file.clinicalNotes}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}
    </article>
  );

  return (
    <>
      {typeof document !== 'undefined' &&
        createPortal(
          <div id="sanad-print-sheet" aria-hidden="true">
            {printableReport}
          </div>,
          document.body
        )}

      <div
        role="dialog"
        aria-modal="true"
        aria-label="تصدير قائمة المرضى وملفاتهم الطبية"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white">
                <Download className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-slate-900">
                  تصدير قائمة المرضى وملفاتهم الطبية
                </h2>
                <p className="text-[11px] text-slate-500">
                  اختر البيانات المطلوبة ثم صدّر كملف CSV (Excel) أو PDF للطباعة
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة التصدير"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            <div>
              <p className="mb-2 text-xs font-bold text-slate-800">نطاق التصدير</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`rounded-xl border px-3 py-2.5 text-right text-xs transition-colors ${
                    scope === 'all'
                      ? 'border-blue-600 bg-blue-50 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                  }`}
                >
                  <span className="block font-bold">كل المرضى</span>
                  <span className="mt-0.5 block font-mono text-[11px] tabular-nums text-slate-500">
                    {allPatients.length} مريض
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!hasActiveFilters || filteredPatients.length === 0}
                  onClick={() => setScope('filtered')}
                  className={`rounded-xl border px-3 py-2.5 text-right text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                    scope === 'filtered'
                      ? 'border-blue-600 bg-blue-50 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                  }`}
                >
                  <span className="block font-bold">نتائج الفلترة</span>
                  <span className="mt-0.5 block font-mono text-[11px] tabular-nums text-slate-500">
                    {hasActiveFilters ? `${filteredPatients.length} مريض` : 'لا توجد فلترة'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!activePatient}
                  onClick={() => setScope('active')}
                  className={`rounded-xl border px-3 py-2.5 text-right text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                    scope === 'active'
                      ? 'border-blue-600 bg-blue-50 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'
                  }`}
                >
                  <span className="block font-bold">المريض المفتوح</span>
                  <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                    {activePatient ? activePatient.patientName : 'لم يُفتح ملف'}
                  </span>
                </button>
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
              <input
                type="checkbox"
                checked={includeMedicalDetails}
                onChange={(e) => setIncludeMedicalDetails(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <div>
                <span className="block font-bold text-slate-900">
                  تضمين تفاصيل الملفات الطبية والتخصصات وعلاجات الأسنان
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  يشمل التشخيص، خطة العلاج، الأدوية، موضع العلاج، وأرقام الجلسات المسجلة.
                </span>
              </div>
            </label>

            <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 text-center text-xs">
              <div>
                <p className="text-[11px] text-slate-500">المرضى</p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900">
                  {targetPatients.length}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">ملفات التخصصات</p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-blue-800">
                  {summaryStats.totalFiles}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500">المتبقي المالي</p>
                <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-rose-700">
                  {formatMoney(summaryStats.totalBalance)}
                </p>
              </div>
            </div>

            {exportNotice && (
              <p className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800">
                {exportNotice}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              إغلاق
            </button>
            <button
              type="button"
              disabled={targetPatients.length === 0}
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>تصدير CSV</span>
            </button>
            <button
              type="button"
              disabled={targetPatients.length === 0}
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>تصدير PDF / طباعة</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
