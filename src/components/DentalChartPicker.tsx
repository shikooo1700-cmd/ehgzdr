import { useEffect, useMemo, useState } from 'react';
import { Box, Check, Eraser, MapPin, Palette, RotateCcw, X } from 'lucide-react';
import { DentalChart3DCanvas, type DentalChartCameraView } from './DentalChart3DCanvas.tsx';

export const TREATMENT_SITE_COLORS = [
  { hex: '#dc2626', label: 'أحمر · عصب / جراحة' },
  { hex: '#0284c7', label: 'أزرق سماوي · حشو / علاج' },
  { hex: '#eab308', label: 'أصفر · تاج / تركيبة' },
  { hex: '#2563eb', label: 'أزرق · زراعة' },
  { hex: '#1e3a8a', label: 'أزرق داكن · تقويم' },
] as const;

export const DEFAULT_TREATMENT_COLOR = '#e11d48';

type ToothKind = 'molar' | 'premolar' | 'canine' | 'incisor';

interface ToothDefinition {
  fdi: number;
  kind: ToothKind;
  arch: 'upper' | 'lower';
  x: number;
  y: number;
  w: number;
  h: number;
  labelAr: string;
}

const PERMANENT_UPPER_RIGHT = [18, 17, 16, 15, 14, 13, 12, 11];
const PERMANENT_UPPER_LEFT = [21, 22, 23, 24, 25, 26, 27, 28];
const PERMANENT_LOWER_RIGHT = [48, 47, 46, 45, 44, 43, 42, 41];
const PERMANENT_LOWER_LEFT = [31, 32, 33, 34, 35, 36, 37, 38];

const PRIMARY_UPPER_RIGHT = [55, 54, 53, 52, 51];
const PRIMARY_UPPER_LEFT = [61, 62, 63, 64, 65];
const PRIMARY_LOWER_RIGHT = [85, 84, 83, 82, 81];
const PRIMARY_LOWER_LEFT = [71, 72, 73, 74, 75];

export const ALL_PERMANENT_UPPER = [...PERMANENT_UPPER_RIGHT, ...PERMANENT_UPPER_LEFT];
export const ALL_PERMANENT_LOWER = [...PERMANENT_LOWER_RIGHT, ...PERMANENT_LOWER_LEFT];
export const ALL_PRIMARY_UPPER = [...PRIMARY_UPPER_RIGHT, ...PRIMARY_UPPER_LEFT];
export const ALL_PRIMARY_LOWER = [...PRIMARY_LOWER_RIGHT, ...PRIMARY_LOWER_LEFT];

function getToothKind(fdi: number): ToothKind {
  const unit = fdi % 10;
  const isPrimary = fdi >= 51;
  if (isPrimary) {
    if (unit >= 4) return 'molar';
    if (unit === 3) return 'canine';
    return 'incisor';
  }
  if (unit >= 6) return 'molar';
  if (unit >= 4) return 'premolar';
  if (unit === 3) return 'canine';
  return 'incisor';
}

function getToothNameAr(fdi: number): string {
  const quadrant = Math.floor(fdi / 10);
  const unit = fdi % 10;
  const isUpper = quadrant === 1 || quadrant === 2 || quadrant === 5 || quadrant === 6;
  const isRight = quadrant === 1 || quadrant === 4 || quadrant === 5 || quadrant === 8;
  const isPrimary = quadrant >= 5;

  const archText = isUpper ? 'علوي' : 'سفلي';
  const sideText = isRight ? 'أيمن' : 'أيسر';

  if (isPrimary) {
    const primaryNames: Record<number, string> = {
      1: 'قاطع مركزي لبني',
      2: 'قاطع جانبي لبني',
      3: 'ناب لبني',
      4: 'ضرس لبني أول',
      5: 'ضرس لبني ثانٍ',
    };
    return `${primaryNames[unit] ?? 'سن لبني'} ${archText} ${sideText} (#${fdi})`;
  }

  const permNames: Record<number, string> = {
    1: 'قاطع مركزي',
    2: 'قاطع جانبي',
    3: 'ناب',
    4: 'ضاحك أول',
    5: 'ضاحك ثانٍ',
    6: 'ضرس أول',
    7: 'ضرس ثانٍ',
    8: 'ضرس عقل',
  };
  return `${permNames[unit] ?? 'سن'} ${archText} ${sideText} (#${fdi})`;
}

function buildArchLayout(isPrimary: boolean): ToothDefinition[] {
  const defs: ToothDefinition[] = [];

  if (isPrimary) {
    const upper = [...PRIMARY_UPPER_RIGHT, ...PRIMARY_UPPER_LEFT];
    const lower = [...PRIMARY_LOWER_RIGHT, ...PRIMARY_LOWER_LEFT];
    const centerX = 320;
    const step = 44;

    upper.forEach((fdi, idx) => {
      const offsetIdx = idx < 5 ? idx - 5 : idx - 4;
      const x = centerX + offsetIdx * step - (idx < 5 ? 6 : -6);
      const dist = Math.abs(offsetIdx);
      const y = 36 + Math.pow(dist, 1.55) * 4.2;
      const kind = getToothKind(fdi);
      const w = kind === 'molar' ? 36 : kind === 'canine' ? 28 : 26;
      defs.push({
        fdi,
        kind,
        arch: 'upper',
        x: x - w / 2,
        y,
        w,
        h: 56,
        labelAr: getToothNameAr(fdi),
      });
    });

    lower.forEach((fdi, idx) => {
      const offsetIdx = idx < 5 ? idx - 5 : idx - 4;
      const x = centerX + offsetIdx * step - (idx < 5 ? 6 : -6);
      const dist = Math.abs(offsetIdx);
      const y = 178 - Math.pow(dist, 1.55) * 4.2;
      const kind = getToothKind(fdi);
      const w = kind === 'molar' ? 36 : kind === 'canine' ? 28 : 26;
      defs.push({
        fdi,
        kind,
        arch: 'lower',
        x: x - w / 2,
        y,
        w,
        h: 56,
        labelAr: getToothNameAr(fdi),
      });
    });

    return defs;
  }

  const upper = [...PERMANENT_UPPER_RIGHT, ...PERMANENT_UPPER_LEFT];
  const lower = [...PERMANENT_LOWER_RIGHT, ...PERMANENT_LOWER_LEFT];
  const centerX = 320;
  const step = 36;

  upper.forEach((fdi, idx) => {
    const offsetIdx = idx < 8 ? idx - 8 : idx - 7;
    const x = centerX + offsetIdx * step - (idx < 8 ? 5 : -5);
    const dist = Math.abs(offsetIdx);
    const y = 26 + Math.pow(dist, 1.55) * 2.6;
    const kind = getToothKind(fdi);
    const w = kind === 'molar' ? 31 : kind === 'premolar' ? 25 : kind === 'canine' ? 24 : 23;
    defs.push({
      fdi,
      kind,
      arch: 'upper',
      x: x - w / 2,
      y,
      w,
      h: 56,
      labelAr: getToothNameAr(fdi),
    });
  });

  lower.forEach((fdi, idx) => {
    const offsetIdx = idx < 8 ? idx - 8 : idx - 7;
    const x = centerX + offsetIdx * step - (idx < 8 ? 5 : -5);
    const dist = Math.abs(offsetIdx);
    const y = 186 - Math.pow(dist, 1.55) * 2.6;
    const kind = getToothKind(fdi);
    const w = kind === 'molar' ? 31 : kind === 'premolar' ? 25 : kind === 'canine' ? 24 : 23;
    defs.push({
      fdi,
      kind,
      arch: 'lower',
      x: x - w / 2,
      y,
      w,
      h: 56,
      labelAr: getToothNameAr(fdi),
    });
  });

  return defs;
}

const PERMANENT_DEFS = buildArchLayout(false);
const PRIMARY_DEFS = buildArchLayout(true);

function buildToothSketchPath(def: ToothDefinition): string {
  const { w, h, kind, arch } = def;
  const cw = w;
  const ch = h;

  if (arch === 'upper') {
    if (kind === 'molar') {
      return `M ${cw * 0.14} ${ch * 0.48}
        C ${cw * 0.1} ${ch * 0.18}, ${cw * 0.34} ${ch * 0.02}, ${cw * 0.42} ${ch * 0.32}
        L ${cw * 0.5} ${ch * 0.12}
        L ${cw * 0.58} ${ch * 0.32}
        C ${cw * 0.66} ${ch * 0.02}, ${cw * 0.9} ${ch * 0.18}, ${cw * 0.86} ${ch * 0.48}
        Q ${cw * 0.96} ${ch * 0.72}, ${cw * 0.88} ${ch * 0.92}
        Q ${cw * 0.68} ${ch * 1.0}, ${cw * 0.5} ${ch * 0.92}
        Q ${cw * 0.32} ${ch * 1.0}, ${cw * 0.12} ${ch * 0.92}
        Q ${cw * 0.04} ${ch * 0.72}, ${cw * 0.14} ${ch * 0.48} Z`;
    }
    if (kind === 'premolar') {
      return `M ${cw * 0.18} ${ch * 0.48}
        C ${cw * 0.22} ${ch * 0.06}, ${cw * 0.78} ${ch * 0.06}, ${cw * 0.82} ${ch * 0.48}
        Q ${cw * 0.94} ${ch * 0.74}, ${cw * 0.84} ${ch * 0.94}
        Q ${cw * 0.5} ${ch * 1.0}, ${cw * 0.16} ${ch * 0.94}
        Q ${cw * 0.06} ${ch * 0.74}, ${cw * 0.18} ${ch * 0.48} Z`;
    }
    if (kind === 'canine') {
      return `M ${cw * 0.22} ${ch * 0.5}
        C ${cw * 0.32} ${ch * 0.02}, ${cw * 0.68} ${ch * 0.02}, ${cw * 0.78} ${ch * 0.5}
        Q ${cw * 0.9} ${ch * 0.78}, ${cw * 0.5} ${ch * 0.98}
        Q ${cw * 0.1} ${ch * 0.78}, ${cw * 0.22} ${ch * 0.5} Z`;
    }
    return `M ${cw * 0.22} ${ch * 0.48}
      C ${cw * 0.28} ${ch * 0.05}, ${cw * 0.72} ${ch * 0.05}, ${cw * 0.78} ${ch * 0.48}
      L ${cw * 0.86} ${ch * 0.88}
      Q ${cw * 0.5} ${ch * 0.97}, ${cw * 0.14} ${ch * 0.88}
      Z`;
  }

  // Lower teeth (crown on top, roots pointing down)
  if (kind === 'molar') {
    return `M ${cw * 0.12} ${ch * 0.08}
      Q ${cw * 0.32} 0, ${cw * 0.5} ${ch * 0.08}
      Q ${cw * 0.68} 0, ${cw * 0.88} ${ch * 0.08}
      Q ${cw * 0.96} ${ch * 0.28}, ${cw * 0.86} ${ch * 0.52}
      C ${cw * 0.9} ${ch * 0.84}, ${cw * 0.66} ${ch * 0.98}, ${cw * 0.56} ${ch * 0.68}
      L ${cw * 0.5} ${ch * 0.84}
      L ${cw * 0.44} ${ch * 0.68}
      C ${cw * 0.34} ${ch * 0.98}, ${cw * 0.1} ${ch * 0.84}, ${cw * 0.14} ${ch * 0.52}
      Q ${cw * 0.04} ${ch * 0.28}, ${cw * 0.12} ${ch * 0.08} Z`;
  }
  if (kind === 'premolar') {
    return `M ${cw * 0.16} ${ch * 0.06}
      Q ${cw * 0.5} 0, ${cw * 0.84} ${ch * 0.06}
      Q ${cw * 0.94} ${ch * 0.26}, ${cw * 0.82} ${ch * 0.52}
      C ${cw * 0.78} ${ch * 0.94}, ${cw * 0.22} ${ch * 0.94}, ${cw * 0.18} ${ch * 0.52}
      Q ${cw * 0.06} ${ch * 0.26}, ${cw * 0.16} ${ch * 0.06} Z`;
  }
  if (kind === 'canine') {
    return `M ${cw * 0.5} ${ch * 0.02}
      Q ${cw * 0.9} ${ch * 0.22}, ${cw * 0.78} ${ch * 0.5}
      C ${cw * 0.68} ${ch * 0.98}, ${cw * 0.32} ${ch * 0.98}, ${cw * 0.22} ${ch * 0.5}
      Q ${cw * 0.1} ${ch * 0.22}, ${cw * 0.5} ${ch * 0.02} Z`;
  }
  return `M ${cw * 0.14} ${ch * 0.12}
    Q ${cw * 0.5} ${ch * 0.03}, ${cw * 0.86} ${ch * 0.12}
    L ${cw * 0.78} ${ch * 0.52}
    C ${cw * 0.72} ${ch * 0.95}, ${cw * 0.28} ${ch * 0.95}, ${cw * 0.22} ${ch * 0.52}
    Z`;
}

export function formatTeethToArabicSite(teeth: number[]): string {
  const unique = Array.from(new Set(teeth)).sort((a, b) => a - b);
  if (unique.length === 0) return '';
  if (unique.length === 1) {
    return getToothNameAr(unique[0]);
  }
  const set = new Set(unique);
  const allPermUpper = ALL_PERMANENT_UPPER.every((t) => set.has(t));
  const allPermLower = ALL_PERMANENT_LOWER.every((t) => set.has(t));
  const allPrimUpper = ALL_PRIMARY_UPPER.every((t) => set.has(t));
  const allPrimLower = ALL_PRIMARY_LOWER.every((t) => set.has(t));

  if ((allPermUpper && allPermLower) || (allPrimUpper && allPrimLower)) {
    return 'الفك العلوي والسفلي';
  }
  if ((allPermUpper || allPrimUpper) && unique.length <= 16) {
    return 'الفك العلوي';
  }
  if ((allPermLower || allPrimLower) && unique.length <= 16) {
    return 'الفك السفلي';
  }
  return `الأسنان: ${unique.map((t) => `#${t}`).join('، ')}`.slice(0, 120);
}

export function resolveBookingTeeth(site?: string, explicitTeeth?: number[]): number[] {
  if (Array.isArray(explicitTeeth) && explicitTeeth.length > 0) {
    return explicitTeeth;
  }
  if (!site) return [];
  const matches = site.match(/\d{2}/g);
  if (matches && matches.length > 0) {
    const parsed = matches
      .map(Number)
      .filter((n) => (n >= 11 && n <= 48) || (n >= 51 && n <= 85));
    if (parsed.length > 0) return Array.from(new Set(parsed));
  }
  if (site.includes('العلوي والسفلي') || site.includes('العلوية والسفلية')) {
    return [...ALL_PERMANENT_UPPER, ...ALL_PERMANENT_LOWER];
  }
  if (site.includes('الفك العلوي')) {
    return ALL_PERMANENT_UPPER;
  }
  if (site.includes('الفك السفلي')) {
    return ALL_PERMANENT_LOWER;
  }
  return [];
}

interface DentalSketchMiniProps {
  teeth: number[];
  color?: string;
}

export function DentalSketchMini({ teeth, color = DEFAULT_TREATMENT_COLOR }: DentalSketchMiniProps) {
  const isPrimary = teeth.some((t) => t >= 51);
  const selectedSet = useMemo(() => new Set(teeth), [teeth]);
  const upperRow = isPrimary ? ALL_PRIMARY_UPPER : ALL_PERMANENT_UPPER;
  const lowerRow = isPrimary ? ALL_PRIMARY_LOWER : ALL_PERMANENT_LOWER;
  const cols = upperRow.length;
  const totalWidth = 148;
  const gap = 2;
  const cellW = (totalWidth - (cols + 1) * gap - 6) / cols;

  return (
    <svg
      viewBox={`0 0 ${totalWidth} 52`}
      className="h-11 w-[132px] shrink-0 rounded-lg border border-slate-200/90 bg-slate-50/90"
      aria-hidden="true"
    >
      {/* Midline crosshair */}
      <line
        x1={totalWidth / 2}
        y1={4}
        x2={totalWidth / 2}
        y2={48}
        stroke="#cbd5e1"
        strokeWidth={0.9}
        strokeDasharray="2 2"
      />
      <line x1={5} y1={26} x2={totalWidth - 5} y2={26} stroke="#e2e8f0" strokeWidth={0.8} />

      {upperRow.map((fdi, idx) => {
        const isRightSide = idx < cols / 2;
        const x = 4 + idx * (cellW + gap) + (isRightSide ? 0 : 4);
        const distFromMid = Math.abs(idx - (cols / 2 - 0.5));
        const y = 6 + Math.pow(distFromMid, 1.35) * 0.35;
        const active = selectedSet.has(fdi);
        return (
          <rect
            key={fdi}
            x={x}
            y={y}
            width={cellW}
            height={14}
            rx={2.2}
            fill={active ? color : '#ffffff'}
            stroke={active ? color : '#94a3b8'}
            strokeWidth={active ? 1.1 : 0.75}
          />
        );
      })}

      {lowerRow.map((fdi, idx) => {
        const isRightSide = idx < cols / 2;
        const x = 4 + idx * (cellW + gap) + (isRightSide ? 0 : 4);
        const distFromMid = Math.abs(idx - (cols / 2 - 0.5));
        const y = 31 - Math.pow(distFromMid, 1.35) * 0.35;
        const active = selectedSet.has(fdi);
        return (
          <rect
            key={fdi}
            x={x}
            y={y}
            width={cellW}
            height={14}
            rx={2.2}
            fill={active ? color : '#ffffff'}
            stroke={active ? color : '#94a3b8'}
            strokeWidth={active ? 1.1 : 0.75}
          />
        );
      })}
    </svg>
  );
}

interface DentalChartPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  initialSite?: string;
  initialTeeth?: number[];
  initialColor?: string;
  onSave: (payload: {
    treatmentSite: string;
    treatmentTeeth: number[];
    treatmentColor: string;
  }) => Promise<void> | void;
}

export function DentalChartPickerModal({
  isOpen,
  onClose,
  title = 'تحديد موضع العلاج — dental chart',
  initialSite = '',
  initialTeeth,
  initialColor,
  onSave,
}: DentalChartPickerModalProps) {
  const [selectedTeeth, setSelectedTeeth] = useState<number[]>([]);
  const [selectedColor, setSelectedColor] = useState<string>(DEFAULT_TREATMENT_COLOR);
  const [siteText, setSiteText] = useState('');
  const [dentition, setDentition] = useState<'permanent' | 'primary'>('permanent');
  const [hoveredFdi, setHoveredFdi] = useState<number | null>(null);
  const [cameraView, setCameraView] = useState<DentalChartCameraView>('perspective');
  const [viewNonce, setViewNonce] = useState(0);
  const [webglSupported, setWebglSupported] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const resolved = resolveBookingTeeth(initialSite, initialTeeth);
    setSelectedTeeth(resolved);
    setSelectedColor(initialColor || DEFAULT_TREATMENT_COLOR);
    setSiteText(initialSite || formatTeethToArabicSite(resolved));
    setDentition(resolved.some((t) => t >= 51) ? 'primary' : 'permanent');
    setHoveredFdi(null);
    setCameraView('perspective');
    setViewNonce((n) => n + 1);
  }, [isOpen, initialSite, initialTeeth, initialColor]);

  const defs = dentition === 'primary' ? PRIMARY_DEFS : PERMANENT_DEFS;
  const defsByFdi = useMemo(() => {
    const map = new Map<number, ToothDefinition>();
    for (const d of defs) map.set(d.fdi, d);
    return map;
  }, [defs]);
  const teethMeta = useMemo(
    () => defs.map((d) => ({ fdi: d.fdi, labelAr: d.labelAr })),
    [defs]
  );
  const hoveredTooth = hoveredFdi !== null ? defsByFdi.get(hoveredFdi) ?? null : null;
  const selectedSet = useMemo(() => new Set(selectedTeeth), [selectedTeeth]);

  if (!isOpen) return null;

  function selectCameraView(view: DentalChartCameraView) {
    setCameraView(view);
    setViewNonce((n) => n + 1);
  }

  function applyTeethSelection(nextTeeth: number[]) {
    const sorted = Array.from(new Set(nextTeeth)).sort((a, b) => a - b).slice(0, 32);
    setSelectedTeeth(sorted);
    setSiteText(formatTeethToArabicSite(sorted));
  }

  function toggleTooth(fdi: number) {
    if (selectedSet.has(fdi)) {
      applyTeethSelection(selectedTeeth.filter((t) => t !== fdi));
    } else {
      applyTeethSelection([...selectedTeeth, fdi]);
    }
  }

  function selectArch(mode: 'upper' | 'lower' | 'both' | 'clear') {
    if (mode === 'clear') {
      applyTeethSelection([]);
      return;
    }
    const upper = dentition === 'primary' ? ALL_PRIMARY_UPPER : ALL_PERMANENT_UPPER;
    const lower = dentition === 'primary' ? ALL_PRIMARY_LOWER : ALL_PERMANENT_LOWER;
    if (mode === 'upper') applyTeethSelection(upper);
    else if (mode === 'lower') applyTeethSelection(lower);
    else applyTeethSelection([...upper, ...lower]);
  }

  async function handleConfirm() {
    setSaving(true);
    try {
      const cleanSite = (siteText.trim() || formatTeethToArabicSite(selectedTeeth)).slice(0, 120);
      await onSave({
        treatmentSite: cleanSite,
        treatmentTeeth: selectedTeeth,
        treatmentColor: selectedColor,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dental-chart-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-gradient-to-l from-blue-50/70 via-white to-white px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white shadow-xs">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <h3 id="dental-chart-title" className="font-display text-base font-bold text-slate-900">
                {title}
              </h3>
              <p className="text-xs text-slate-500">
                اضغط على الأسنان أو الفك لتلوين موضع العلاج وتوثيقه في سجل الزيارة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Dentition Toggle + Quick Arch Selectors */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setDentition('permanent')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  dentition === 'permanent'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                الأسنان الدائمة (32)
              </button>
              <button
                type="button"
                onClick={() => setDentition('primary')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  dentition === 'primary'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                الأسنان اللبنية (20)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => selectArch('upper')}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-600 hover:text-blue-800 whitespace-nowrap"
              >
                الفك العلوي
              </button>
              <button
                type="button"
                onClick={() => selectArch('lower')}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-600 hover:text-blue-800 whitespace-nowrap"
              >
                الفك السفلي
              </button>
              <button
                type="button"
                onClick={() => selectArch('both')}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-600 hover:text-blue-800 whitespace-nowrap"
              >
                كامل الفكين
              </button>
              <button
                type="button"
                onClick={() => selectArch('clear')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 whitespace-nowrap"
              >
                <Eraser className="h-3.5 w-3.5" />
                <span>مسح</span>
              </button>
            </div>
          </div>

          {/* Interactive 3D Dental Chart Viewport (with SVG fallback) */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/75 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-800">
                <Box className="h-3.5 w-3.5" />
                <span>نموذج dental chart مجسم 3D</span>
              </div>

              {webglSupported && (
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: 'perspective', label: 'منظور 3D' },
                      { id: 'front', label: 'أمامي' },
                      { id: 'upper', label: 'الفك العلوي' },
                      { id: 'lower', label: 'الفك السفلي' },
                    ] as const
                  ).map((preset) => {
                    const active = cameraView === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => selectCameraView(preset.id)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-blue-700 text-white shadow-xs'
                            : 'border border-slate-200 bg-white text-slate-600 hover:border-blue-500 hover:text-blue-800'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => selectCameraView('perspective')}
                    title="إعادة ضبط زاوية العرض"
                    aria-label="إعادة ضبط زاوية العرض"
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:border-blue-500 hover:text-blue-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {webglSupported ? (
              <DentalChart3DCanvas
                dentition={dentition}
                selectedTeeth={selectedTeeth}
                selectedColor={selectedColor}
                cameraView={cameraView}
                viewNonce={viewNonce}
                teethMeta={teethMeta}
                onToggleTooth={toggleTooth}
                onHoverTooth={setHoveredFdi}
                onWebGLUnsupported={() => setWebglSupported(false)}
              />
            ) : (
              <div>
                <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-slate-500">
                  <span>يسار المريض (L)</span>
                  <span className="font-semibold text-slate-700">الفك العلوي</span>
                  <span>يمين المريض (R)</span>
                </div>

                <svg
                  viewBox="0 0 640 270"
                  className="mx-auto w-full max-w-[640px] select-none"
                  role="group"
                  aria-label="dental chart للأسنان"
                >
                  {/* Soft Upper & Lower Gingiva Arch Guides */}
                  <path
                    d="M 48 112 Q 320 22 592 112"
                    fill="none"
                    stroke="#f1d5db"
                    strokeWidth={22}
                    strokeLinecap="round"
                    opacity={0.45}
                  />
                  <path
                    d="M 48 158 Q 320 248 592 158"
                    fill="none"
                    stroke="#f1d5db"
                    strokeWidth={22}
                    strokeLinecap="round"
                    opacity={0.45}
                  />

                  {/* Midline & Occlusal Axis */}
                  <line
                    x1={320}
                    y1={14}
                    x2={320}
                    y2={256}
                    stroke="#94a3b8"
                    strokeWidth={1.2}
                    strokeDasharray="4 4"
                  />
                  <line x1={24} y1={135} x2={616} y2={135} stroke="#cbd5e1" strokeWidth={1.1} />

                  {defs.map((def) => {
                    const isSelected = selectedSet.has(def.fdi);
                    const isHovered = hoveredTooth?.fdi === def.fdi;
                    const fill = isSelected ? selectedColor : isHovered ? '#eff6ff' : '#ffffff';
                    const stroke = isSelected
                      ? selectedColor
                      : isHovered
                        ? '#1d4ed8'
                        : '#64748b';
                    const numY = def.arch === 'upper' ? def.h * 0.72 : def.h * 0.34;

                    return (
                      <g
                        key={def.fdi}
                        transform={`translate(${def.x}, ${def.y})`}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isSelected}
                        aria-label={def.labelAr}
                        onClick={() => toggleTooth(def.fdi)}
                        onMouseEnter={() => setHoveredFdi(def.fdi)}
                        onMouseLeave={() => setHoveredFdi(null)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleTooth(def.fdi);
                          }
                        }}
                        className="cursor-pointer outline-none"
                      >
                        <path
                          d={buildToothSketchPath(def)}
                          fill={fill}
                          stroke={stroke}
                          strokeWidth={isSelected ? 2 : 1.35}
                          strokeLinejoin="round"
                          className="transition-colors duration-150"
                        />
                        <text
                          x={def.w / 2}
                          y={numY}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fontSize={10}
                          fontWeight={700}
                          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                          fill={isSelected ? '#ffffff' : '#334155'}
                          pointerEvents="none"
                        >
                          {def.fdi}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-slate-500">
              <span className="text-slate-700">
                {hoveredTooth
                  ? hoveredTooth.labelAr
                  : webglSupported
                    ? 'اسحب للتدوير والتقريب · اضغط على أي سن للتحديد'
                    : 'مرّر المؤشر أو اضغط على أي سن'}
              </span>
              <span className="font-mono tabular-nums text-blue-800">
                {selectedTeeth.length > 0 ? `${selectedTeeth.length} محدد` : 'بلا تحديد'}
              </span>
            </div>

            {/* Compact FDI Quick-Pick Bar for rapid one-tap selection */}
            <div className="space-y-1.5 border-t border-slate-200/80 pt-2.5" dir="ltr">
              {(
                [
                  {
                    label: 'Upper',
                    list: dentition === 'primary' ? ALL_PRIMARY_UPPER : ALL_PERMANENT_UPPER,
                  },
                  {
                    label: 'Lower',
                    list: dentition === 'primary' ? ALL_PRIMARY_LOWER : ALL_PERMANENT_LOWER,
                  },
                ] as const
              ).map((row) => {
                const half = row.list.length / 2;
                const rightSide = row.list.slice(0, half);
                const leftSide = row.list.slice(half);
                return (
                  <div key={row.label} className="flex flex-wrap items-center justify-center gap-1">
                    <div className="flex flex-wrap items-center justify-end gap-1">
                      {rightSide.map((fdi) => {
                        const active = selectedSet.has(fdi);
                        return (
                          <button
                            key={fdi}
                            type="button"
                            onClick={() => toggleTooth(fdi)}
                            onMouseEnter={() => setHoveredFdi(fdi)}
                            onMouseLeave={() => setHoveredFdi(null)}
                            aria-pressed={active}
                            style={
                              active
                                ? { backgroundColor: selectedColor, borderColor: selectedColor }
                                : undefined
                            }
                            className={`h-6 min-w-[26px] rounded-md border px-1 font-mono text-[11px] font-bold transition-colors ${
                              active
                                ? 'text-white shadow-xs'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-600 hover:text-blue-800'
                            }`}
                          >
                            {fdi}
                          </button>
                        );
                      })}
                    </div>
                    <span className="mx-1 h-4 w-px bg-slate-300" aria-hidden="true" />
                    <div className="flex flex-wrap items-center justify-start gap-1">
                      {leftSide.map((fdi) => {
                        const active = selectedSet.has(fdi);
                        return (
                          <button
                            key={fdi}
                            type="button"
                            onClick={() => toggleTooth(fdi)}
                            onMouseEnter={() => setHoveredFdi(fdi)}
                            onMouseLeave={() => setHoveredFdi(null)}
                            aria-pressed={active}
                            style={
                              active
                                ? { backgroundColor: selectedColor, borderColor: selectedColor }
                                : undefined
                            }
                            className={`h-6 min-w-[26px] rounded-md border px-1 font-mono text-[11px] font-bold transition-colors ${
                              active
                                ? 'text-white shadow-xs'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-blue-600 hover:text-blue-800'
                            }`}
                          >
                            {fdi}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Distinct Marker Color Palette */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Palette className="h-3.5 w-3.5 text-blue-700" />
              <span>لون تحديد موضع العلاج</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {TREATMENT_SITE_COLORS.map((swatch) => {
                const active = selectedColor.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => setSelectedColor(swatch.hex)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/60 shadow-xs"
                      style={{ backgroundColor: swatch.hex }}
                      aria-hidden="true"
                    />
                    <span>{swatch.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Text Description Field */}
          <div>
            <label
              htmlFor="treatment-site-text"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              الوصف النصي لموضع العلاج (يُحدّث تلقائياً أو يُعدل يدوياً)
            </label>
            <input
              id="treatment-site-text"
              type="text"
              maxLength={120}
              value={siteText}
              onChange={(e) => setSiteText(e.target.value)}
              placeholder="مثال: ضرس سفلي أيمن (#46)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/60 px-5 py-3.5">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span
              className="h-3 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: selectedColor }}
              aria-hidden="true"
            />
            <span className="truncate max-w-[260px]">
              {siteText.trim() || 'لم يتم تحديد موضع بعد'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleConfirm()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ موضع العلاج'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
