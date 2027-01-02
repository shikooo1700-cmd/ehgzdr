import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  FileDown,
  FileText,
  Pill,
  Printer,
  Stethoscope,
  X,
} from 'lucide-react';
import { getTodayIso } from '../utils/dateSync.ts';
import type {
  PatientGeneralProfile,
  PatientSpecialtyFile,
  ToothTreatmentRecord,
} from '../types/dental.ts';

export type PrintDocumentMode = 'prescription' | 'treatment-plan' | 'full-report';

export interface PatientPrintTarget {
  patientName: string;
  patientPhone: string;
  patientAge?: number;
  patientNationalId?: string;
  generalProfile?: PatientGeneralProfile;
  specialtyFile?: PatientSpecialtyFile;
  fallbackDoctorName?: string;
  fallbackSpecialty?: string;
}

interface PatientPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  target: PatientPrintTarget | null;
  clinicName?: string;
  clinicPhone?: string;
  clinicAddress?: string;
  initialMode?: PrintDocumentMode;
}

function cleanDoctorDisplay(raw?: string): string {
  if (!raw) return 'الطبيب المعالج';
  const cleaned = raw.split('—')[0]?.trim();
  return cleaned || raw.trim();
}

function formatArabicDateDisplay(iso: string): string {
  try {
    const d = new Date(`${iso}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function PatientPrintModal({
  isOpen,
  onClose,
  target,
  clinicName,
  clinicPhone,
  clinicAddress,
  initialMode = 'prescription',
}: PatientPrintModalProps) {
  const [docMode, setDocMode] = useState<PrintDocumentMode>(initialMode);
  const [prescriptionDraft, setPrescriptionDraft] = useState('');
  const [treatmentPlanDraft, setTreatmentPlanDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [includeClinicContact, setIncludeClinicContact] = useState(true);
  const [includeMedicalAlerts, setIncludeMedicalAlerts] = useState(true);
  const [includeToothTable, setIncludeToothTable] = useState(true);
  const [includeSignature, setIncludeSignature] = useState(true);
  const [copiedText, setCopiedText] = useState(false);

  const todayIso = getTodayIso();

  useEffect(() => {
    if (!isOpen || !target) return;
    setDocMode(initialMode);
    setPrescriptionDraft(target.specialtyFile?.prescriptions || '');
    setTreatmentPlanDraft(target.specialtyFile?.treatmentPlan || '');
    setNotesDraft(target.specialtyFile?.clinicalNotes || '');
    setIncludeToothTable(
      Array.isArray(target.specialtyFile?.toothTreatments) &&
        target.specialtyFile.toothTreatments.length > 0
    );
    setCopiedText(false);
  }, [isOpen, target, initialMode]);

  const sortedToothTreatments = useMemo<ToothTreatmentRecord[]>(() => {
    const list = target?.specialtyFile?.toothTreatments;
    if (!Array.isArray(list) || list.length === 0) return [];
    return [...list].sort((a, b) => {
      const dateCmp = (b.date || '').localeCompare(a.date || '');
      if (dateCmp !== 0) return dateCmp;
      if (a.toothFdi !== b.toothFdi) return a.toothFdi - b.toothFdi;
      return (b.sessionNumber ?? 0) - (a.sessionNumber ?? 0);
    });
  }, [target]);

  if (!isOpen || !target) return null;

  const sf = target.specialtyFile;
  const gp = target.generalProfile;
  const resolvedClinic = clinicName?.trim() || 'العيادة التخصصية';
  const resolvedDoctor = cleanDoctorDisplay(sf?.attendingDoctor || target.fallbackDoctorName);
  const resolvedSpecialty = sf?.specialty || target.fallbackSpecialty || 'طب الأسنان والتخصصات الطبية';
  const docTitle =
    docMode === 'prescription'
      ? 'وصفة طبية (روشتة)'
      : docMode === 'treatment-plan'
        ? 'خطة علاجية'
        : 'تقرير طبي شامل';
  const hasAlerts = Boolean(
    gp?.allergies?.trim() ||
      gp?.chronicDiseases?.trim() ||
      (gp?.bloodType && gp.bloodType !== 'غير محدد')
  );
  const showPrescriptionSection = docMode === 'prescription' || docMode === 'full-report';
  const showPlanSection = docMode === 'treatment-plan' || docMode === 'full-report';
  const showToothSection =
    includeToothTable &&
    sortedToothTreatments.length > 0 &&
    (docMode === 'treatment-plan' || docMode === 'full-report');
  const showDiagnosisBlock = docMode === 'full-report' || docMode === 'treatment-plan';

  function buildPlainTextSummary(): string {
    const lines: string[] = [];
    lines.push(`${resolvedClinic} — ${docTitle}`);
    lines.push(`الطبيب: د. ${resolvedDoctor} (${resolvedSpecialty})`);
    lines.push(`التاريخ: ${todayIso}`);
    if (sf?.fileCode) lines.push(`رقم الملف: ${sf.fileCode}`);
    lines.push(`المريض: ${target!.patientName}`);
    if (target!.patientAge !== undefined) lines.push(`العمر: ${target!.patientAge} سنة`);
    if (target!.patientPhone) lines.push(`الهاتف: ${target!.patientPhone}`);
    lines.push('────────────────────');
    if (includeMedicalAlerts && gp?.allergies?.trim()) {
      lines.push(`تنبيه حساسية: ${gp.allergies.trim()}`);
    }
    if (showDiagnosisBlock && sf?.diagnosis?.trim()) {
      lines.push(`التشخيص: ${sf.diagnosis.trim()}`);
    }
    if (showPlanSection && treatmentPlanDraft.trim()) {
      lines.push(`الخطة العلاجية:\n${treatmentPlanDraft.trim()}`);
    }
    if (showToothSection) {
      lines.push('سجل علاج الأسنان:');
      for (const rec of sortedToothTreatments) {
        lines.push(
          `- سن #${rec.toothFdi}: ${rec.procedure}${rec.sessionNumber ? ` (جلسة ${rec.sessionNumber})` : ''}${rec.date ? ` (${rec.date})` : ''}${rec.notes ? ` — ${rec.notes}` : ''}`
        );
      }
    }
    if (showPrescriptionSection && prescriptionDraft.trim()) {
      lines.push(`الوصفة الطبية (Rx):\n${prescriptionDraft.trim()}`);
    }
    if (notesDraft.trim()) {
      lines.push(`ملاحظات وتعليمات المتابعة:\n${notesDraft.trim()}`);
    }
    if (includeClinicContact && clinicPhone?.trim()) {
      lines.push(`للتواصل مع العيادة: ${clinicPhone.trim()}`);
    }
    return lines.join('\n');
  }

  async function handleCopySummary() {
    try {
      await navigator.clipboard.writeText(buildPlainTextSummary());
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2200);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  function handlePrintOrSavePdf() {
    window.print();
  }

  const printableSheet = (
    <article
      dir="rtl"
      className="mx-auto w-full bg-white text-slate-900"
      style={{ fontFamily: 'var(--font-sans)' }}
    >
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-blue-900 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-900 text-white">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold leading-tight text-blue-950">
                {resolvedClinic}
              </h2>
              <p className="text-xs font-semibold text-blue-800">{resolvedSpecialty}</p>
            </div>
          </div>
          <p className="pt-1 text-xs font-semibold text-slate-700">
            د. {resolvedDoctor}
          </p>
        </div>

        <div className="text-left text-xs text-slate-600 space-y-1">
          <p className="font-display text-sm font-extrabold text-blue-950">{docTitle}</p>
          <p className="font-mono tabular-nums text-[11px] text-slate-600">
            {formatArabicDateDisplay(todayIso)} ({todayIso})
          </p>
          {sf?.fileCode && (
            <p className="font-mono text-[11px] text-slate-600">رقم الملف: {sf.fileCode}</p>
          )}
          {includeClinicContact && (clinicPhone?.trim() || clinicAddress?.trim()) && (
            <div className="pt-1 text-[11px] text-slate-500 space-y-0.5">
              {clinicPhone?.trim() && (
                <p dir="ltr" className="font-mono tabular-nums">
                  Tel: {clinicPhone.trim()}
                </p>
              )}
              {clinicAddress?.trim() && <p>{clinicAddress.trim()}</p>}
            </div>
          )}
        </div>
      </header>

      {/* Patient Strip */}
      <section className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs sm:grid-cols-4">
        <div className="col-span-2 sm:col-span-2">
          <span className="text-[11px] text-slate-500">اسم المريض: </span>
          <strong className="font-bold text-slate-900">{target.patientName}</strong>
        </div>
        {target.patientAge !== undefined && (
          <div>
            <span className="text-[11px] text-slate-500">العمر: </span>
            <strong className="font-mono font-bold tabular-nums text-slate-900">
              {target.patientAge} سنة
            </strong>
          </div>
        )}
        {gp?.gender && (
          <div>
            <span className="text-[11px] text-slate-500">النوع: </span>
            <strong className="font-semibold text-slate-900">{gp.gender}</strong>
          </div>
        )}
        {target.patientPhone && (
          <div>
            <span className="text-[11px] text-slate-500">الهاتف: </span>
            <strong dir="ltr" className="font-mono font-semibold tabular-nums text-slate-900">
              {target.patientPhone}
            </strong>
          </div>
        )}
        {target.patientNationalId && (
          <div className="col-span-2">
            <span className="text-[11px] text-slate-500">الرقم القومي: </span>
            <strong className="font-mono font-semibold tabular-nums text-slate-900">
              {target.patientNationalId}
            </strong>
          </div>
        )}
      </section>

      {/* Medical Alerts */}
      {includeMedicalAlerts && hasAlerts && (
        <section className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-2 text-[11px] text-rose-950">
          <span className="inline-flex items-center gap-1 font-bold text-rose-800">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>تنبيهات طبية هامة:</span>
          </span>
          {gp?.bloodType && gp.bloodType !== 'غير محدد' && (
            <span>فصيلة الدم: {gp.bloodType}</span>
          )}
          {gp?.allergies?.trim() && (
            <span className="font-bold">الحساسية: {gp.allergies.trim()}</span>
          )}
          {gp?.chronicDiseases?.trim() && (
            <span>أمراض مزمنة: {gp.chronicDiseases.trim()}</span>
          )}
        </section>
      )}

      {/* Clinical Complaint & Diagnosis */}
      {showDiagnosisBlock &&
        (sf?.chiefComplaint?.trim() ||
          sf?.specialtyMetrics?.trim() ||
          sf?.diagnosis?.trim()) && (
          <section className="mt-5 space-y-2.5 border-b border-slate-200 pb-4 text-xs">
            {docMode === 'full-report' && sf?.chiefComplaint?.trim() && (
              <div>
                <h3 className="text-[11px] font-bold text-slate-500">الشكوى الرئيسية</h3>
                <p className="mt-0.5 leading-relaxed text-slate-900">{sf.chiefComplaint}</p>
              </div>
            )}
            {docMode === 'full-report' && sf?.specialtyMetrics?.trim() && (
              <div>
                <h3 className="text-[11px] font-bold text-slate-500">القياسات والفحوصات</h3>
                <p className="mt-0.5 leading-relaxed text-slate-900">{sf.specialtyMetrics}</p>
              </div>
            )}
            {sf?.diagnosis?.trim() && (
              <div>
                <h3 className="text-[11px] font-bold text-slate-500">التشخيص الطبي</h3>
                <p className="mt-0.5 font-semibold leading-relaxed text-slate-900">
                  {sf.diagnosis}
                </p>
              </div>
            )}
          </section>
        )}

      {/* Prescription Section (Rx) */}
      {showPrescriptionSection && (
        <section className="mt-5 space-y-2">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-1.5">
            <span
              dir="ltr"
              className="font-display text-2xl font-extrabold leading-none text-blue-900"
            >
              Rx
            </span>
            <h3 className="font-display text-sm font-bold text-slate-900">
              الوصفة الطبية والأدوية الموصوفة
            </h3>
          </div>
          {prescriptionDraft.trim() ? (
            <div className="min-h-[140px] whitespace-pre-line rounded-xl border border-slate-200/80 bg-white px-4 py-3 text-sm leading-8 text-slate-900">
              {prescriptionDraft}
            </div>
          ) : (
            <div className="min-h-[140px] rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-xs text-slate-400">
              مساحة مخصصة لكتابة الوصفة الطبية
            </div>
          )}
        </section>
      )}

      {/* Treatment Plan Section */}
      {showPlanSection && (
        <section className="mt-5 space-y-2">
          <h3 className="border-b border-slate-200 pb-1.5 font-display text-sm font-bold text-slate-900">
            الخطة العلاجية المقترحة
          </h3>
          {treatmentPlanDraft.trim() ? (
            <div className="whitespace-pre-line rounded-xl border border-slate-200/80 bg-slate-50/40 px-4 py-3 text-xs leading-7 text-slate-900">
              {treatmentPlanDraft}
            </div>
          ) : (
            !showToothSection && (
              <div className="rounded-xl border border-dashed border-slate-300 px-4 py-5 text-center text-xs text-slate-400">
                لا توجد خطة علاجية نصية مضافة بعد.
              </div>
            )
          )}
        </section>
      )}

      {/* Dental Tooth Treatments Table */}
      {showToothSection && (
        <section className="mt-5 space-y-2">
          <h3 className="border-b border-slate-200 pb-1.5 font-display text-sm font-bold text-slate-900">
            سجل وخطة علاج الأسنان ({sortedToothTreatments.length})
          </h3>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="bg-slate-100 text-[11px] font-bold text-slate-700">
                  <th className="border-b border-slate-200 px-3 py-2 w-20">رقم السن</th>
                  <th className="border-b border-slate-200 px-3 py-2">الإجراء / العلاج</th>
                  <th className="border-b border-slate-200 px-3 py-2 w-28">التاريخ</th>
                  <th className="border-b border-slate-200 px-3 py-2">ملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedToothTreatments.map((rec) => (
                  <tr key={rec.id} className="align-top">
                    <td className="px-3 py-2 font-mono font-bold tabular-nums text-blue-900">
                      #{rec.toothFdi}
                    </td>
                    <td className="px-3 py-2 font-semibold text-slate-900">
                      <span>{rec.procedure}</span>
                      {rec.sessionNumber ? (
                        <span className="mr-2 inline-block rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-blue-800">
                          جلسة {rec.sessionNumber}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-slate-600">
                      {rec.date || '—'}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-slate-600">
                      {rec.notes?.trim() || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Follow-up Notes */}
      {notesDraft.trim() && (
        <section className="mt-5 space-y-1.5">
          <h3 className="text-[11px] font-bold text-slate-500">تعليمات وملاحظات المتابعة</h3>
          <p className="whitespace-pre-line rounded-xl border border-slate-200/80 bg-slate-50/50 px-4 py-2.5 text-xs leading-relaxed text-slate-800">
            {notesDraft}
          </p>
        </section>
      )}

      {/* Footer Signature */}
      {includeSignature && (
        <footer className="mt-10 flex items-end justify-between gap-6 border-t border-slate-200 pt-5 text-xs">
          <div className="text-[11px] text-slate-500 space-y-0.5">
            <p className="font-semibold text-slate-700">{resolvedClinic}</p>
            <p>نتمنى لكم دوام الصحة والعافية</p>
          </div>
          <div className="min-w-[180px] text-center">
            <p className="text-[11px] font-semibold text-slate-500">توقيع وختم الطبيب المعالج</p>
            <div className="mt-9 border-b border-dashed border-slate-400" />
            <p className="mt-1.5 text-xs font-bold text-slate-900">د. {resolvedDoctor}</p>
          </div>
        </footer>
      )}
    </article>
  );

  return (
    <>
      {/* Dedicated Print Root Portal (visible ONLY during @media print) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div id="sanad-print-sheet" aria-hidden="true">
            {printableSheet}
          </div>,
          document.body
        )}

      {/* Interactive Modal Preview */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`طباعة وتصدير ${docTitle}`}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl">
          {/* Modal Top Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white">
                <Printer className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate font-display text-sm font-bold text-slate-900">
                  طباعة وتصدير PDF — {target.patientName}
                </h2>
                <p className="text-[11px] text-slate-500">
                  اختر نوع المستند ثم اضغط «طباعة / حفظ PDF» (واختر «Save as PDF» للتصدير)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                {copiedText ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-blue-700" />
                    <span className="text-blue-700">تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>نسخ كنص</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handlePrintOrSavePdf}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
              >
                <FileDown className="h-4 w-4" />
                <span>طباعة / حفظ PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق نافذة الطباعة"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Body: Controls + Live A4 Preview */}
          <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12">
            {/* Controls Sidebar */}
            <div className="space-y-4 lg:col-span-4">
              {/* Mode Switcher */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                <p className="text-[11px] font-bold text-slate-700">نوع المستند</p>
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDocMode('prescription')}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      docMode === 'prescription'
                        ? 'border-blue-700 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Pill className="h-4 w-4 shrink-0" />
                    <span>وصفة طبية (روشتة Rx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocMode('treatment-plan')}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      docMode === 'treatment-plan'
                        ? 'border-blue-700 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <FileText className="h-4 w-4 shrink-0" />
                    <span>خطة علاجية</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocMode('full-report')}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                      docMode === 'full-report'
                        ? 'border-blue-700 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Stethoscope className="h-4 w-4 shrink-0" />
                    <span>تقرير طبي شامل</span>
                  </button>
                </div>
              </div>

              {/* Editable Text Areas for Quick Print Adjustments */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
                {showPrescriptionSection && (
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-700">
                      نص الوصفة الطبية (قابل للتعديل قبل الطباعة)
                    </label>
                    <textarea
                      rows={4}
                      value={prescriptionDraft}
                      onChange={(e) => setPrescriptionDraft(e.target.value)}
                      placeholder="مثال:&#10;1. Amoxicillin 500mg — كبسولة كل 8 ساعات لمدة 7 أيام&#10;2. Ibuprofen 400mg — عند اللزوم بعد الأكل"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs leading-relaxed text-slate-900 outline-none focus:border-blue-600 focus:bg-white"
                    />
                  </div>
                )}

                {showPlanSection && (
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-700">
                      تفاصيل الخطة العلاجية (قابلة للتعديل قبل الطباعة)
                    </label>
                    <textarea
                      rows={4}
                      value={treatmentPlanDraft}
                      onChange={(e) => setTreatmentPlanDraft(e.target.value)}
                      placeholder="مثال:&#10;- الجلسة الأولى: تنظيف وتحضير&#10;- الجلسة الثانية: حشو تجميلي أو أخذ طبعة للتاج"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs leading-relaxed text-slate-900 outline-none focus:border-blue-600 focus:bg-white"
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                    تعليمات / ملاحظات المتابعة
                  </label>
                  <textarea
                    rows={2}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="تعليمات ما بعد الجلسة أو موعد المراجعة..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs leading-relaxed text-slate-900 outline-none focus:border-blue-600 focus:bg-white"
                  />
                </div>
              </div>

              {/* Visibility Toggles */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 text-xs">
                <p className="text-[11px] font-bold text-slate-700">عناصر المستند</p>
                <label className="flex items-center justify-between gap-2 text-slate-700">
                  <span>بيانات التواصل والعنوان للعيادة</span>
                  <input
                    type="checkbox"
                    checked={includeClinicContact}
                    onChange={(e) => setIncludeClinicContact(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                </label>
                {hasAlerts && (
                  <label className="flex items-center justify-between gap-2 text-slate-700">
                    <span>تنبيهات الحساسية والأمراض المزمنة</span>
                    <input
                      type="checkbox"
                      checked={includeMedicalAlerts}
                      onChange={(e) => setIncludeMedicalAlerts(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                  </label>
                )}
                {sortedToothTreatments.length > 0 &&
                  (docMode === 'treatment-plan' || docMode === 'full-report') && (
                    <label className="flex items-center justify-between gap-2 text-slate-700">
                      <span>جدول علاجات الأسنان ({sortedToothTreatments.length})</span>
                      <input
                        type="checkbox"
                        checked={includeToothTable}
                        onChange={(e) => setIncludeToothTable(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                      />
                    </label>
                  )}
                <label className="flex items-center justify-between gap-2 text-slate-700">
                  <span>خانة توقيع وختم الطبيب</span>
                  <input
                    type="checkbox"
                    checked={includeSignature}
                    onChange={(e) => setIncludeSignature(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                </label>
              </div>
            </div>

            {/* Live A4 Paper Preview */}
            <div className="lg:col-span-8">
              <div className="mx-auto max-w-[760px] rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                {printableSheet}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
