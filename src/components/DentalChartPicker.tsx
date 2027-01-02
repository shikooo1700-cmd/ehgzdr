import { useEffect, useId, useMemo, useState } from 'react';
import { Check, Eraser, MapPin, Palette, Scan, X } from 'lucide-react';

export const TREATMENT_SITE_COLORS = [
  { hex: '#dc2626', label: 'أحمر · جراحة' },
  { hex: '#7c3aed', label: 'بنفسجي · علاج عصب' },
  { hex: '#0284c7', label: 'أزرق سماوي · حشو / علاج' },
  { hex: '#eab308', label: 'أصفر · تاج / تركيبة' },
  { hex: '#2563eb', label: 'أزرق · زراعة' },
  { hex: '#1e3a8a', label: 'أزرق داكن · تقويم' },
] as const;

export const DEFAULT_TREATMENT_COLOR = '#0284c7';

type ToothKind = 'molar' | 'premolar' | 'canine' | 'incisor';

interface ToothDefinition {
  fdi: number;
  kind: ToothKind;
  arch: 'upper' | 'lower';
  x: number;
  y: number;
  w: number;
  h: number;
  labelY: number;
  labelAr: string;
}

export interface ToothChartMeta {
  color?: string;
  visitsCount?: number;
  xrayCount?: number;
  latestDoctor?: string;
  latestDate?: string;
  latestProcedure?: string;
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

function getToothWidth(fdi: number, isPrimary: boolean): number {
  const unit = fdi % 10;
  if (isPrimary) {
    if (unit === 5) return 40;
    if (unit === 4) return 37;
    if (unit === 3) return 31;
    if (unit === 2) return 28;
    return 30;
  }
  if (unit === 8) return 32;
  if (unit === 7) return 34;
  if (unit === 6) return 36;
  if (unit === 5 || unit === 4) return 27;
  if (unit === 3) return 27;
  if (unit === 2) return 24;
  return 28;
}

export function getToothNameEn(fdi: number): string {
  const quadrant = Math.floor(fdi / 10);
  const unit = fdi % 10;
  const isUpper = quadrant === 1 || quadrant === 2 || quadrant === 5 || quadrant === 6;
  const isRight = quadrant === 1 || quadrant === 4 || quadrant === 5 || quadrant === 8;
  const isPrimary = quadrant >= 5;

  const archText = isUpper ? 'Upper' : 'Lower';
  const sideText = isRight ? 'Right' : 'Left';

  if (isPrimary) {
    const primaryNames: Record<number, string> = {
      1: 'Primary Central Incisor',
      2: 'Primary Lateral Incisor',
      3: 'Primary Canine',
      4: 'Primary First Molar',
      5: 'Primary Second Molar',
    };
    return `${archText} ${sideText} ${primaryNames[unit] ?? 'Primary Tooth'} (#${fdi})`;
  }

  const permNames: Record<number, string> = {
    1: 'Central Incisor',
    2: 'Lateral Incisor',
    3: 'Canine',
    4: 'First Premolar',
    5: 'Second Premolar',
    6: 'First Molar',
    7: 'Second Molar',
    8: 'Third Molar (Wisdom)',
  };
  return `${archText} ${sideText} ${permNames[unit] ?? 'Tooth'} (#${fdi})`;
}

export const getToothNameAr = getToothNameEn;

function buildArchLayout(isPrimary: boolean): ToothDefinition[] {
  const defs: ToothDefinition[] = [];
  const centerX = 370;
  const midlineHalfGap = isPrimary ? 10 : 8;
  const gap = isPrimary ? 9 : 6;
  const toothHeight = 82;

  const buildSide = (
    fdiListFromMidline: number[],
    dir: -1 | 1,
    arch: 'upper' | 'lower'
  ) => {
    let cursor = centerX + dir * midlineHalfGap;
    fdiListFromMidline.forEach((fdi, idx) => {
      const w = getToothWidth(fdi, isPrimary);
      const x = dir === -1 ? cursor - w : cursor;
      cursor += dir * (w + gap);

      const curveDrop = Math.pow(idx, 1.4) * (isPrimary ? 2.4 : 1.75);
      const y =
        arch === 'upper'
          ? 24 + curveDrop
          : 332 - 24 - toothHeight - curveDrop;
      const labelY = arch === 'upper' ? y + toothHeight + 13 : y - 12;

      defs.push({
        fdi,
        kind: getToothKind(fdi),
        arch,
        x,
        y,
        w,
        h: toothHeight,
        labelY,
        labelAr: getToothNameAr(fdi),
      });
    });
  };

  if (isPrimary) {
    // Upper right (51 -> 55 goes leftward from midline)
    buildSide([...PRIMARY_UPPER_RIGHT].reverse(), -1, 'upper');
    // Upper left (61 -> 65 goes rightward from midline)
    buildSide(PRIMARY_UPPER_LEFT, 1, 'upper');
    // Lower right (81 -> 85 goes leftward from midline)
    buildSide([...PRIMARY_LOWER_RIGHT].reverse(), -1, 'lower');
    // Lower left (71 -> 75 goes rightward from midline)
    buildSide(PRIMARY_LOWER_LEFT, 1, 'lower');
    return defs;
  }

  buildSide([...PERMANENT_UPPER_RIGHT].reverse(), -1, 'upper');
  buildSide(PERMANENT_UPPER_LEFT, 1, 'upper');
  buildSide([...PERMANENT_LOWER_RIGHT].reverse(), -1, 'lower');
  buildSide(PERMANENT_LOWER_LEFT, 1, 'lower');
  return defs;
}

const PERMANENT_DEFS = buildArchLayout(false);
const PRIMARY_DEFS = buildArchLayout(true);

function buildToothRootPath(def: ToothDefinition): string {
  const { w, h, kind, arch } = def;
  if (arch === 'upper') {
    const neckY = h * 0.48;
    if (kind === 'molar') {
      return `M ${w * 0.19} ${neckY}
        C ${w * 0.14} ${h * 0.25}, ${w * 0.2} ${h * 0.06}, ${w * 0.29} ${h * 0.05}
        C ${w * 0.37} ${h * 0.05}, ${w * 0.41} ${h * 0.24}, ${w * 0.45} ${h * 0.36}
        C ${w * 0.47} ${h * 0.16}, ${w * 0.53} ${h * 0.16}, ${w * 0.55} ${h * 0.36}
        C ${w * 0.59} ${h * 0.24}, ${w * 0.63} ${h * 0.05}, ${w * 0.71} ${h * 0.05}
        C ${w * 0.8} ${h * 0.06}, ${w * 0.86} ${h * 0.25}, ${w * 0.81} ${neckY} Z`;
    }
    if (kind === 'premolar') {
      return `M ${w * 0.24} ${neckY}
        C ${w * 0.22} ${h * 0.25}, ${w * 0.34} ${h * 0.05}, ${w * 0.5} ${h * 0.05}
        C ${w * 0.66} ${h * 0.05}, ${w * 0.78} ${h * 0.25}, ${w * 0.76} ${neckY} Z`;
    }
    if (kind === 'canine') {
      return `M ${w * 0.24} ${neckY}
        C ${w * 0.25} ${h * 0.22}, ${w * 0.38} ${h * 0.01}, ${w * 0.5} ${h * 0.01}
        C ${w * 0.62} ${h * 0.01}, ${w * 0.75} ${h * 0.22}, ${w * 0.76} ${neckY} Z`;
    }
    return `M ${w * 0.26} ${neckY}
      C ${w * 0.28} ${h * 0.24}, ${w * 0.39} ${h * 0.05}, ${w * 0.5} ${h * 0.05}
      C ${w * 0.61} ${h * 0.05}, ${w * 0.72} ${h * 0.24}, ${w * 0.74} ${neckY} Z`;
  }

  // Lower roots (neck at 0.52*h, apex toward h)
  const neckY = h * 0.52;
  if (kind === 'molar') {
    return `M ${w * 0.19} ${neckY}
      C ${w * 0.15} ${h * 0.74}, ${w * 0.22} ${h * 0.94}, ${w * 0.31} ${h * 0.95}
      C ${w * 0.39} ${h * 0.95}, ${w * 0.44} ${h * 0.74}, ${w * 0.5} ${h * 0.65}
      C ${w * 0.56} ${h * 0.74}, ${w * 0.61} ${h * 0.95}, ${w * 0.69} ${h * 0.95}
      C ${w * 0.78} ${h * 0.94}, ${w * 0.85} ${h * 0.74}, ${w * 0.81} ${neckY} Z`;
  }
  if (kind === 'premolar') {
    return `M ${w * 0.24} ${neckY}
      C ${w * 0.22} ${h * 0.75}, ${w * 0.34} ${h * 0.95}, ${w * 0.5} ${h * 0.95}
      C ${w * 0.66} ${h * 0.95}, ${w * 0.78} ${h * 0.75}, ${w * 0.76} ${neckY} Z`;
  }
  if (kind === 'canine') {
    return `M ${w * 0.24} ${neckY}
      C ${w * 0.25} ${h * 0.78}, ${w * 0.38} ${h * 0.99}, ${w * 0.5} ${h * 0.99}
      C ${w * 0.62} ${h * 0.99}, ${w * 0.75} ${h * 0.78}, ${w * 0.76} ${neckY} Z`;
  }
  return `M ${w * 0.26} ${neckY}
    C ${w * 0.28} ${h * 0.76}, ${w * 0.39} ${h * 0.95}, ${w * 0.5} ${h * 0.95}
    C ${w * 0.61} ${h * 0.95}, ${w * 0.72} ${h * 0.76}, ${w * 0.74} ${neckY} Z`;
}

function buildToothCrownPath(def: ToothDefinition): string {
  const { w, h, kind, arch } = def;
  if (arch === 'upper') {
    const neckY = h * 0.45;
    if (kind === 'molar') {
      return `M ${w * 0.14} ${neckY}
        Q ${w * 0.5} ${h * 0.38}, ${w * 0.86} ${neckY}
        C ${w * 0.96} ${h * 0.64}, ${w * 0.95} ${h * 0.88}, ${w * 0.82} ${h * 0.95}
        Q ${w * 0.66} ${h * 1.0}, ${w * 0.5} ${h * 0.93}
        Q ${w * 0.34} ${h * 1.0}, ${w * 0.18} ${h * 0.95}
        C ${w * 0.05} ${h * 0.88}, ${w * 0.04} ${h * 0.64}, ${w * 0.14} ${neckY} Z`;
    }
    if (kind === 'premolar') {
      return `M ${w * 0.19} ${neckY}
        Q ${w * 0.5} ${h * 0.38}, ${w * 0.81} ${neckY}
        C ${w * 0.95} ${h * 0.66}, ${w * 0.92} ${h * 0.9}, ${w * 0.74} ${h * 0.96}
        Q ${w * 0.5} ${h * 1.01}, ${w * 0.26} ${h * 0.96}
        C ${w * 0.08} ${h * 0.9}, ${w * 0.05} ${h * 0.66}, ${w * 0.19} ${neckY} Z`;
    }
    if (kind === 'canine') {
      return `M ${w * 0.19} ${neckY}
        Q ${w * 0.5} ${h * 0.38}, ${w * 0.81} ${neckY}
        C ${w * 0.94} ${h * 0.65}, ${w * 0.84} ${h * 0.84}, ${w * 0.5} ${h * 0.99}
        C ${w * 0.16} ${h * 0.84}, ${w * 0.06} ${h * 0.65}, ${w * 0.19} ${neckY} Z`;
    }
    return `M ${w * 0.21} ${neckY}
      Q ${w * 0.5} ${h * 0.39}, ${w * 0.79} ${neckY}
      L ${w * 0.89} ${h * 0.87}
      Q ${w * 0.88} ${h * 0.97}, ${w * 0.5} ${h * 0.97}
      Q ${w * 0.12} ${h * 0.97}, ${w * 0.11} ${h * 0.87} Z`;
  }

  // Lower crown (top 0.03*h down to neck 0.55*h)
  const neckY = h * 0.55;
  if (kind === 'molar') {
    return `M ${w * 0.18} ${h * 0.05}
      Q ${w * 0.34} 0, ${w * 0.5} ${h * 0.07}
      Q ${w * 0.66} 0, ${w * 0.82} ${h * 0.05}
      C ${w * 0.95} ${h * 0.12}, ${w * 0.96} ${h * 0.36}, ${w * 0.86} ${neckY}
      Q ${w * 0.5} ${h * 0.62}, ${w * 0.14} ${neckY}
      C ${w * 0.04} ${h * 0.36}, ${w * 0.05} ${h * 0.12}, ${w * 0.18} ${h * 0.05} Z`;
  }
  if (kind === 'premolar') {
    return `M ${w * 0.26} ${h * 0.04}
      Q ${w * 0.5} ${-h * 0.01}, ${w * 0.74} ${h * 0.04}
      C ${w * 0.92} ${h * 0.1}, ${w * 0.95} ${h * 0.34}, ${w * 0.81} ${neckY}
      Q ${w * 0.5} ${h * 0.62}, ${w * 0.19} ${neckY}
      C ${w * 0.05} ${h * 0.34}, ${w * 0.08} ${h * 0.1}, ${w * 0.26} ${h * 0.04} Z`;
  }
  if (kind === 'canine') {
    return `M ${w * 0.5} ${h * 0.01}
      C ${w * 0.84} ${h * 0.16}, ${w * 0.94} ${h * 0.35}, ${w * 0.81} ${neckY}
      Q ${w * 0.5} ${h * 0.62}, ${w * 0.19} ${neckY}
      C ${w * 0.06} ${h * 0.35}, ${w * 0.16} ${h * 0.16}, ${w * 0.5} ${h * 0.01} Z`;
  }
  return `M ${w * 0.11} ${h * 0.13}
    Q ${w * 0.12} ${h * 0.03}, ${w * 0.5} ${h * 0.03}
    Q ${w * 0.88} ${h * 0.03}, ${w * 0.89} ${h * 0.13}
    L ${w * 0.79} ${neckY}
    Q ${w * 0.5} ${h * 0.61}, ${w * 0.21} ${neckY} Z`;
}

function buildToothDetailPath(def: ToothDefinition): string {
  const { w, h, kind, arch } = def;
  if (arch === 'upper') {
    if (kind === 'molar') {
      return `M ${w * 0.22} ${h * 0.71} Q ${w * 0.5} ${h * 0.65}, ${w * 0.78} ${h * 0.71} M ${w * 0.5} ${h * 0.56} L ${w * 0.5} ${h * 0.88}`;
    }
    if (kind === 'premolar') {
      return `M ${w * 0.28} ${h * 0.71} Q ${w * 0.5} ${h * 0.66}, ${w * 0.72} ${h * 0.71}`;
    }
    if (kind === 'canine') {
      return `M ${w * 0.5} ${h * 0.54} L ${w * 0.5} ${h * 0.87}`;
    }
    return `M ${w * 0.24} ${h * 0.88} Q ${w * 0.5} ${h * 0.9}, ${w * 0.76} ${h * 0.88}`;
  }

  if (kind === 'molar') {
    return `M ${w * 0.22} ${h * 0.29} Q ${w * 0.5} ${h * 0.35}, ${w * 0.78} ${h * 0.29} M ${w * 0.5} ${h * 0.12} L ${w * 0.5} ${h * 0.44}`;
  }
  if (kind === 'premolar') {
    return `M ${w * 0.28} ${h * 0.29} Q ${w * 0.5} ${h * 0.34}, ${w * 0.72} ${h * 0.29}`;
  }
  if (kind === 'canine') {
    return `M ${w * 0.5} ${h * 0.13} L ${w * 0.5} ${h * 0.46}`;
  }
  return `M ${w * 0.24} ${h * 0.12} Q ${w * 0.5} ${h * 0.1}, ${w * 0.76} ${h * 0.12}`;
}

export function formatTeethToArabicSite(teeth: number[]): string {
  const unique = Array.from(new Set(teeth)).sort((a, b) => a - b);
  if (unique.length === 0) return '';
  if (unique.length === 1) {
    return getToothNameEn(unique[0]);
  }
  const set = new Set(unique);
  const allPermUpper = ALL_PERMANENT_UPPER.every((t) => set.has(t));
  const allPermLower = ALL_PERMANENT_LOWER.every((t) => set.has(t));
  const allPrimUpper = ALL_PRIMARY_UPPER.every((t) => set.has(t));
  const allPrimLower = ALL_PRIMARY_LOWER.every((t) => set.has(t));

  if ((allPermUpper && allPermLower) || (allPrimUpper && allPrimLower)) {
    return 'Upper & Lower Arches';
  }
  if ((allPermUpper || allPrimUpper) && unique.length <= 16) {
    return 'Upper Arch';
  }
  if ((allPermLower || allPrimLower) && unique.length <= 16) {
    return 'Lower Arch';
  }
  return `Teeth: ${unique.map((t) => `#${t}`).join(', ')}`.slice(0, 120);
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
  if (
    site.includes('Upper & Lower') ||
    site.includes('العلوي والسفلي') ||
    site.includes('العلوية والسفلية')
  ) {
    return [...ALL_PERMANENT_UPPER, ...ALL_PERMANENT_LOWER];
  }
  if (site.includes('Upper Arch') || site.includes('الفك العلوي')) {
    return ALL_PERMANENT_UPPER;
  }
  if (site.includes('Lower Arch') || site.includes('الفك السفلي')) {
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

interface DentalChartCanvas2DProps {
  dentition: 'permanent' | 'primary';
  selectedTeeth: number[];
  selectedColor?: string;
  preferMetaColor?: boolean;
  inspectedFdi?: number | null;
  toothMetaByFdi?: Record<number, ToothChartMeta>;
  onToothClick: (fdi: number) => void;
  hoveredFdi?: number | null;
  onHoverTooth?: (fdi: number | null) => void;
}

export function DentalChartCanvas2D({
  dentition,
  selectedTeeth,
  selectedColor = DEFAULT_TREATMENT_COLOR,
  preferMetaColor = false,
  inspectedFdi = null,
  toothMetaByFdi,
  onToothClick,
  hoveredFdi: controlledHover,
  onHoverTooth,
}: DentalChartCanvas2DProps) {
  const uid = useId().replace(/:/g, '');
  const [internalHover, setInternalHover] = useState<number | null>(null);
  const hoveredFdi = controlledHover !== undefined ? controlledHover : internalHover;

  const setHovered = (fdi: number | null) => {
    if (onHoverTooth) onHoverTooth(fdi);
    else setInternalHover(fdi);
  };

  const defs = dentition === 'primary' ? PRIMARY_DEFS : PERMANENT_DEFS;
  const selectedSet = useMemo(() => new Set(selectedTeeth), [selectedTeeth]);
  const defsByFdi = useMemo(() => {
    const map = new Map<number, ToothDefinition>();
    for (const d of defs) map.set(d.fdi, d);
    return map;
  }, [defs]);

  const activeHoverTooth = hoveredFdi !== null ? defsByFdi.get(hoveredFdi) ?? null : null;
  const activeHoverMeta = hoveredFdi !== null ? toothMetaByFdi?.[hoveredFdi] : undefined;

  return (
    <div className="space-y-2.5">
      <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-b from-slate-50/70 via-white to-slate-50/70 p-2 sm:p-3">
        <svg
          viewBox="0 0 740 332"
          className="mx-auto w-full max-w-[740px] select-none"
          role="group"
          aria-label="مخطط الأسنان التفاعلي ثنائي الأبعاد"
        >
          <defs>
            <linearGradient id={`enamel-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#e2e8f0" stopOpacity="0.65" />
            </linearGradient>
            <linearGradient id={`root-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#f1f5f9" stopOpacity="0.9" />
            </linearGradient>
            <linearGradient id={`gum-top-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffe4e6" stopOpacity="0.68" />
              <stop offset="100%" stopColor="#fecdd3" stopOpacity="0.16" />
            </linearGradient>
            <linearGradient id={`gum-bot-${uid}`} x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#ffe4e6" stopOpacity="0.68" />
              <stop offset="100%" stopColor="#fecdd3" stopOpacity="0.16" />
            </linearGradient>
            <filter id={`tooth-drop-${uid}`} x="-15%" y="-15%" width="130%" height="130%">
              <feDropShadow dx="0" dy="1" stdDeviation="1.3" floodColor="#0f172a" floodOpacity="0.09" />
            </filter>
          </defs>

          {/* Soft Anatomical Gingiva Bands */}
          <path
            d="M 52 108 Q 370 18 688 108 L 688 12 Q 370 -4 52 12 Z"
            fill={`url(#gum-top-${uid})`}
          />
          <path
            d="M 52 224 Q 370 314 688 224 L 688 320 Q 370 336 52 320 Z"
            fill={`url(#gum-bot-${uid})`}
          />

          {/* Gingival Scallop Line Hints */}
          <path
            d="M 58 96 Q 370 28 682 96"
            fill="none"
            stroke="#fda4af"
            strokeWidth={1.3}
            strokeOpacity={0.55}
          />
          <path
            d="M 58 236 Q 370 304 682 236"
            fill="none"
            stroke="#fda4af"
            strokeWidth={1.3}
            strokeOpacity={0.55}
          />

          {/* Midline & Occlusal Axis */}
          <line
            x1={370}
            y1={12}
            x2={370}
            y2={320}
            stroke="#94a3b8"
            strokeWidth={1.1}
            strokeDasharray="4 4"
          />
          <line
            x1={26}
            y1={166}
            x2={714}
            y2={166}
            stroke="#cbd5e1"
            strokeWidth={1}
          />

          {/* Anatomical Patient Orientation Labels */}
          <text
            x={18}
            y={22}
            fontSize={10}
            fontWeight={700}
            fill="#64748b"
            textAnchor="start"
          >
            R · يمين المريض
          </text>
          <text
            x={722}
            y={22}
            fontSize={10}
            fontWeight={700}
            fill="#64748b"
            textAnchor="end"
          >
            يسار المريض · L
          </text>
          <text
            x={18}
            y={316}
            fontSize={10}
            fontWeight={600}
            fill="#94a3b8"
            textAnchor="start"
          >
            الفك السفلي (أمامي/يمين)
          </text>
          <text
            x={722}
            y={316}
            fontSize={10}
            fontWeight={600}
            fill="#94a3b8"
            textAnchor="end"
          >
            الفك السفلي (يسار)
          </text>

          {/* Individual Anatomical Teeth */}
          {defs.map((def) => {
            const meta = toothMetaByFdi?.[def.fdi];
            const isSelected = selectedSet.has(def.fdi);
            const hasTreatments = (meta?.visitsCount ?? 0) > 0;
            const hasXray = (meta?.xrayCount ?? 0) > 0;
            const isInspected = inspectedFdi === def.fdi;
            const isHovered = hoveredFdi === def.fdi;

            const activeColor = isSelected
              ? (preferMetaColor && meta?.color) || selectedColor
              : hasTreatments
                ? meta?.color || DEFAULT_TREATMENT_COLOR
                : undefined;

            const crownFill = activeColor
              ? activeColor
              : isHovered
                ? '#eff6ff'
                : `url(#enamel-${uid})`;

            const crownStroke = isInspected
              ? '#1d4ed8'
              : activeColor
                ? activeColor
                : isHovered
                  ? '#2563eb'
                  : '#64748b';

            const rootFill = activeColor
              ? activeColor
              : isHovered
                ? '#dbeafe'
                : `url(#root-${uid})`;

            const detailStroke = activeColor ? 'rgba(255,255,255,0.45)' : '#cbd5e1';
            const labelBadgeBg = isInspected
              ? '#1d4ed8'
              : activeColor
                ? activeColor
                : isHovered
                  ? '#dbeafe'
                  : '#f1f5f9';
            const labelTextFill =
              isInspected || activeColor
                ? '#ffffff'
                : isHovered
                  ? '#1e40af'
                  : '#334155';

            return (
              <g
                key={def.fdi}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected || isInspected}
                aria-label={def.labelAr}
                onClick={() => onToothClick(def.fdi)}
                onMouseEnter={() => setHovered(def.fdi)}
                onMouseLeave={() => setHovered(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onToothClick(def.fdi);
                  }
                }}
                className="cursor-pointer outline-none"
              >
                <g transform={`translate(${def.x}, ${def.y})`}>
                  {/* Inspected outer halo */}
                  {isInspected && (
                    <rect
                      x={-3}
                      y={-3}
                      width={def.w + 6}
                      height={def.h + 6}
                      rx={8}
                      fill="rgba(29, 78, 216, 0.08)"
                      stroke="#1d4ed8"
                      strokeWidth={1.6}
                      strokeDasharray="3 2"
                    />
                  )}

                  {/* Root */}
                  <path
                    d={buildToothRootPath(def)}
                    fill={rootFill}
                    fillOpacity={activeColor ? 0.28 : 0.92}
                    stroke={activeColor ? activeColor : isHovered ? '#60a5fa' : '#94a3b8'}
                    strokeWidth={1}
                    strokeLinejoin="round"
                  />

                  {/* Crown */}
                  <path
                    d={buildToothCrownPath(def)}
                    fill={crownFill}
                    fillOpacity={activeColor && !isSelected && hasTreatments ? 0.85 : 1}
                    stroke={crownStroke}
                    strokeWidth={isInspected ? 2.1 : activeColor ? 1.7 : 1.25}
                    strokeLinejoin="round"
                    filter={`url(#tooth-drop-${uid})`}
                    className="transition-colors duration-150"
                  />

                  {/* Subtle Occlusal / Enamel Anatomy Lines */}
                  <path
                    d={buildToothDetailPath(def)}
                    fill="none"
                    stroke={detailStroke}
                    strokeWidth={1.05}
                    strokeLinecap="round"
                  />

                  {/* Soft specular enamel highlight on treated/untreated crown */}
                  <ellipse
                    cx={def.w * 0.36}
                    cy={def.arch === 'upper' ? def.h * 0.63 : def.h * 0.32}
                    rx={def.w * 0.12}
                    ry={def.h * 0.07}
                    fill="#ffffff"
                    fillOpacity={activeColor ? 0.26 : 0.6}
                    pointerEvents="none"
                  />

                  {/* X-Ray Indicator Badge on Tooth */}
                  {hasXray && (
                    <g
                      transform={`translate(${def.w - 4}, ${
                        def.arch === 'upper' ? def.h * 0.45 : def.h * 0.55
                      })`}
                      pointerEvents="none"
                    >
                      <circle r={4.8} fill="#0284c7" stroke="#ffffff" strokeWidth={1.3} />
                      <circle r={1.6} fill="#ffffff" />
                    </g>
                  )}
                </g>

                {/* Crisp FDI Badge Along Occlusal Track */}
                <g transform={`translate(${def.x + def.w / 2}, ${def.labelY})`} pointerEvents="none">
                  <rect
                    x={-11.5}
                    y={-7.5}
                    width={23}
                    height={15}
                    rx={4.5}
                    fill={labelBadgeBg}
                    stroke={isInspected ? '#1e3a8a' : activeColor ? activeColor : '#cbd5e1'}
                    strokeWidth={0.8}
                  />
                  <text
                    x={0}
                    y={0.8}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={9.5}
                    fontWeight={700}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fill={labelTextFill}
                  >
                    {def.fdi}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Live Hover & Legend Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px]">
        <div className="flex flex-wrap items-center gap-2 text-slate-700">
          {activeHoverTooth ? (
            <>
              <span className="font-semibold text-blue-900" dir="ltr">
                {activeHoverTooth.labelAr}
              </span>
              {activeHoverMeta?.latestDoctor && (
                <span className="text-slate-500">
                  · د. {activeHoverMeta.latestDoctor.split('—')[0].trim()} ({activeHoverMeta.latestDate})
                </span>
              )}
              {(activeHoverMeta?.xrayCount ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1 font-medium text-sky-700">
                  · <Scan className="h-3 w-3" /> {activeHoverMeta!.xrayCount} أشعة
                </span>
              )}
            </>
          ) : (
            <span className="text-slate-500">
              اضغط على أي سن لعرض الطبيب المعالج وتاريخ العلاج وصور الأشعة أو تحديد موضع العلاج
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-600 ring-1 ring-white" />
            <span>يوجد أشعة</span>
          </span>
          <span className="font-mono font-semibold tabular-nums text-blue-800">
            {selectedTeeth.length > 0 ? `${selectedTeeth.length} محدد` : 'بلا تحديد'}
          </span>
        </div>
      </div>
    </div>
  );
}

interface DentalChartPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  initialSite?: string;
  initialTeeth?: number[];
  initialColor?: string;
  toothMetaByFdi?: Record<number, ToothChartMeta>;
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
  toothMetaByFdi,
  onSave,
}: DentalChartPickerModalProps) {
  const [selectedTeeth, setSelectedTeeth] = useState<number[]>([]);
  const [selectedColor, setSelectedColor] = useState<string>(DEFAULT_TREATMENT_COLOR);
  const [siteText, setSiteText] = useState('');
  const [dentition, setDentition] = useState<'permanent' | 'primary'>('permanent');
  const [hoveredFdi, setHoveredFdi] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const resolved = resolveBookingTeeth(initialSite, initialTeeth);
    setSelectedTeeth(resolved);
    setSelectedColor(initialColor || DEFAULT_TREATMENT_COLOR);
    setSiteText(initialSite || formatTeethToArabicSite(resolved));
    setDentition(resolved.some((t) => t >= 51) ? 'primary' : 'permanent');
    setHoveredFdi(null);
    setSaveError('');
  }, [isOpen, initialSite, initialTeeth, initialColor]);

  const selectedSet = useMemo(() => new Set(selectedTeeth), [selectedTeeth]);

  if (!isOpen) return null;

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
    setSaveError('');
    try {
      const cleanSite = (siteText.trim() || formatTeethToArabicSite(selectedTeeth)).slice(0, 120);
      await onSave({
        treatmentSite: cleanSite,
        treatmentTeeth: selectedTeeth,
        treatmentColor: selectedColor,
      });
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'تعذر حفظ موضع العلاج.');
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
        className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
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

          {/* Interactive 2D Anatomical Dental Chart */}
          <DentalChartCanvas2D
            dentition={dentition}
            selectedTeeth={selectedTeeth}
            selectedColor={selectedColor}
            toothMetaByFdi={toothMetaByFdi}
            onToothClick={toggleTooth}
            hoveredFdi={hoveredFdi}
            onHoverTooth={setHoveredFdi}
          />

          {/* Compact FDI Quick-Pick Bar */}
          <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3" dir="ltr">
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
              placeholder="مثال: Lower Right First Molar (#46)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>

        {/* Footer */}
        {saveError && (
          <div className="border-t border-rose-200 bg-rose-50 px-5 py-2.5 text-xs font-medium text-rose-700">
            {saveError}
          </div>
        )}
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
