const ARABIC_INDIC_DIGITS: Readonly<Record<string, string>> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

/**
 * Converts Arabic-Indic/Persian digits to ASCII digits and normalizes decimal separators.
 */
export function normalizeNumericDigits(raw: string): string {
  let out = '';
  for (const ch of raw) {
    if (ARABIC_INDIC_DIGITS[ch] !== undefined) {
      out += ARABIC_INDIC_DIGITS[ch];
    } else if (ch === '٫' || ch === '،') {
      out += '.';
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Keeps only ASCII digits and at most one decimal point so users can type
 * Arabic or English digits freely (e.g. consultation fee, invoices, amounts).
 */
export function sanitizeDecimalInput(raw: string): string {
  const normalized = normalizeNumericDigits(raw).replace(/[\s,]+/g, '');
  let result = '';
  let hasDot = false;
  for (const ch of normalized) {
    if (ch >= '0' && ch <= '9') {
      result += ch;
    } else if (ch === '.' && !hasDot) {
      result += '.';
      hasDot = true;
    }
  }
  return result;
}

/**
 * Keeps only ASCII digits (supporting Arabic/Persian keyboard digits).
 */
export function sanitizeIntegerInput(raw: string): string {
  return normalizeNumericDigits(raw).replace(/\D+/g, '');
}

/**
 * Parses a decimal string (supporting Arabic/Persian digits) into a finite number.
 */
export function parseNumericValue(raw: string): number | undefined {
  const cleaned = sanitizeDecimalInput(raw);
  if (!cleaned || cleaned === '.') return undefined;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : undefined;
}
