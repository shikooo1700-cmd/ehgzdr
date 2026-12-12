import type { AtRule, Plugin, Root, Rule } from 'postcss';
import postcss from 'postcss';

interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function linearToSrgb(c: number): number {
  const clamped = clamp(c, 0, 1);
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

function oklabToRgba(L: number, a: number, b: number, alpha = 1): RGBA {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = linearToSrgb(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
  const g = linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
  const bl = linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);

  return {
    r: Math.round(r * 255),
    g: Math.round(g * 255),
    b: Math.round(bl * 255),
    a: clamp(alpha, 0, 1),
  };
}

function oklchToRgba(L: number, C: number, hDeg: number, alpha = 1): RGBA {
  const hRad = (hDeg * Math.PI) / 180;
  return oklabToRgba(L, C * Math.cos(hRad), C * Math.sin(hRad), alpha);
}

function parsePercentageOrFloat(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed.endsWith('%')) {
    return parseFloat(trimmed.slice(0, -1)) / 100;
  }
  return parseFloat(trimmed);
}

function parseColor(rawExpr: string, vars: Map<string, string>, depth = 0): RGBA | null {
  if (depth > 8) return null;
  let expr = rawExpr.trim();
  if (!expr) return null;

  // Resolve var(--name, fallback)
  if (expr.startsWith('var(') && expr.endsWith(')')) {
    const inner = expr.slice(4, -1).trim();
    const commaIdx = findTopLevelComma(inner);
    const varName = (commaIdx === -1 ? inner : inner.slice(0, commaIdx)).trim();
    const fallback = commaIdx === -1 ? '' : inner.slice(commaIdx + 1).trim();
    const resolved = vars.get(varName);
    if (resolved) {
      return parseColor(resolved, vars, depth + 1);
    }
    if (fallback) {
      return parseColor(fallback, vars, depth + 1);
    }
    return null;
  }

  const lower = expr.toLowerCase();
  if (lower === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (lower === 'black') return { r: 0, g: 0, b: 0, a: 1 };
  if (lower === 'white') return { r: 255, g: 255, b: 255, a: 1 };
  if (lower === 'currentcolor') return { r: 100, g: 116, b: 139, a: 1 };

  // Hex #rgb, #rgba, #rrggbb, #rrggbbaa
  if (lower.startsWith('#')) {
    const hex = lower.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
      if ([r, g, b, a].some(Number.isNaN)) return null;
      return { r, g, b, a };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      if ([r, g, b, a].some(Number.isNaN)) return null;
      return { r, g, b, a };
    }
    return null;
  }

  // rgb(...) / rgba(...)
  const rgbMatch = /^rgba?\((.+)\)$/i.exec(expr);
  if (rgbMatch) {
    const body = rgbMatch[1].trim();
    const slashSplit = body.split('/');
    const rgbParts = slashSplit[0].includes(',')
      ? slashSplit[0].split(',').map((s) => s.trim())
      : slashSplit[0].trim().split(/\s+/);
    if (rgbParts.length >= 3) {
      const r = rgbParts[0].endsWith('%')
        ? Math.round((parseFloat(rgbParts[0]) / 100) * 255)
        : Math.round(parseFloat(rgbParts[0]));
      const g = rgbParts[1].endsWith('%')
        ? Math.round((parseFloat(rgbParts[1]) / 100) * 255)
        : Math.round(parseFloat(rgbParts[1]));
      const b = rgbParts[2].endsWith('%')
        ? Math.round((parseFloat(rgbParts[2]) / 100) * 255)
        : Math.round(parseFloat(rgbParts[2]));
      let a = 1;
      if (slashSplit[1]) {
        a = parsePercentageOrFloat(slashSplit[1]);
      } else if (rgbParts[3] !== undefined) {
        a = parsePercentageOrFloat(rgbParts[3]);
      }
      if ([r, g, b, a].some(Number.isNaN)) return null;
      return { r: clamp(r, 0, 255), g: clamp(g, 0, 255), b: clamp(b, 0, 255), a: clamp(a, 0, 1) };
    }
    return null;
  }

  // oklch(L C H [/ alpha])
  const oklchMatch = /^oklch\((.+)\)$/i.exec(expr);
  if (oklchMatch) {
    const [main, alphaRaw] = oklchMatch[1].split('/');
    const parts = main.trim().split(/\s+/);
    if (parts.length >= 3) {
      const L = parsePercentageOrFloat(parts[0]);
      const C = parts[1].endsWith('%') ? (parseFloat(parts[1]) / 100) * 0.4 : parseFloat(parts[1]);
      const h = parseFloat(parts[2]);
      const a = alphaRaw ? parsePercentageOrFloat(alphaRaw) : 1;
      if (![L, C, h, a].some(Number.isNaN)) {
        return oklchToRgba(L, C, h, a);
      }
    }
    return null;
  }

  // oklab(L a b [/ alpha])
  const oklabMatch = /^oklab\((.+)\)$/i.exec(expr);
  if (oklabMatch) {
    const [main, alphaRaw] = oklabMatch[1].split('/');
    const parts = main.trim().split(/\s+/);
    if (parts.length >= 3) {
      const L = parsePercentageOrFloat(parts[0]);
      const aVal = parts[1].endsWith('%') ? (parseFloat(parts[1]) / 100) * 0.4 : parseFloat(parts[1]);
      const bVal = parts[2].endsWith('%') ? (parseFloat(parts[2]) / 100) * 0.4 : parseFloat(parts[2]);
      const alpha = alphaRaw ? parsePercentageOrFloat(alphaRaw) : 1;
      if (![L, aVal, bVal, alpha].some(Number.isNaN)) {
        return oklabToRgba(L, aVal, bVal, alpha);
      }
    }
    return null;
  }

  return null;
}

function findTopLevelComma(str: string): number {
  let depth = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) return i;
  }
  return -1;
}

function splitTopLevelCommas(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      parts.push(str.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(str.slice(start).trim());
  return parts;
}

function splitTopLevelSpaces(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') {
      if (start === -1) start = i;
      depth++;
    } else if (ch === ')') {
      depth = Math.max(0, depth - 1);
    } else if (/\s/.test(ch) && depth === 0) {
      if (start !== -1) {
        parts.push(str.slice(start, i));
        start = -1;
      }
    } else if (start === -1) {
      start = i;
    }
  }
  if (start !== -1) parts.push(str.slice(start));
  return parts;
}

function parseColorMixStop(
  stop: string,
  vars: Map<string, string>
): { colorExpr: string; pct: number | null } {
  const trimmed = stop.trim();
  const varPctMatch = /\s+(var\(--[^)]+\))$/.exec(trimmed);
  if (varPctMatch) {
    const inner = varPctMatch[1].slice(4, -1).trim();
    const commaIdx = findTopLevelComma(inner);
    const varName = (commaIdx === -1 ? inner : inner.slice(0, commaIdx)).trim();
    const fallback = commaIdx === -1 ? '' : inner.slice(commaIdx + 1).trim();
    const resolvedPct = (vars.get(varName) || fallback || '100%').trim();
    if (resolvedPct.endsWith('%')) {
      return {
        colorExpr: trimmed.slice(0, varPctMatch.index).trim(),
        pct: parseFloat(resolvedPct.slice(0, -1)) / 100,
      };
    }
  }
  const pctMatch = /\s+(\d+(?:\.\d+)?|\.\d+)%$/.exec(trimmed);
  if (pctMatch) {
    return {
      colorExpr: trimmed.slice(0, pctMatch.index).trim(),
      pct: parseFloat(pctMatch[1]) / 100,
    };
  }
  const leadingPctMatch = /^(\d+(?:\.\d+)?|\.\d+)%\s+(.+)$/.exec(trimmed);
  if (leadingPctMatch) {
    return {
      colorExpr: leadingPctMatch[2].trim(),
      pct: parseFloat(leadingPctMatch[1]) / 100,
    };
  }
  return { colorExpr: trimmed, pct: null };
}

function formatRgba(c: RGBA): string {
  const alpha = Math.round(c.a * 1000) / 1000;
  if (alpha >= 1) {
    return `rgb(${c.r}, ${c.g}, ${c.b})`;
  }
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
}

function evaluateColorMix(inner: string, vars: Map<string, string>): string | null {
  const args = splitTopLevelCommas(inner);
  if (args.length !== 3) return null;

  const stop1 = parseColorMixStop(args[1], vars);
  const stop2 = parseColorMixStop(args[2], vars);

  const c1 = parseColor(stop1.colorExpr, vars);
  const c2 = parseColor(stop2.colorExpr, vars);
  if (!c1 || !c2) return null;

  let p1 = stop1.pct;
  let p2 = stop2.pct;
  if (p1 === null && p2 === null) {
    p1 = 0.5;
    p2 = 0.5;
  } else if (p1 !== null && p2 === null) {
    p2 = Math.max(0, 1 - p1);
  } else if (p1 === null && p2 !== null) {
    p1 = Math.max(0, 1 - p2);
  }
  const sum = (p1 ?? 0) + (p2 ?? 0);
  if (sum <= 0) return 'rgba(0, 0, 0, 0)';

  const w1 = (p1 ?? 0) / sum;
  const w2 = (p2 ?? 0) / sum;
  const alphaMultiplier = Math.min(1, sum);

  // Fast exact path when mixing with transparent
  if (c2.a === 0) {
    return formatRgba({ r: c1.r, g: c1.g, b: c1.b, a: c1.a * w1 * alphaMultiplier });
  }
  if (c1.a === 0) {
    return formatRgba({ r: c2.r, g: c2.g, b: c2.b, a: c2.a * w2 * alphaMultiplier });
  }

  const outAlpha = (c1.a * w1 + c2.a * w2) * alphaMultiplier;
  if (outAlpha <= 0) return 'rgba(0, 0, 0, 0)';

  const r = Math.round((c1.r * c1.a * w1 + c2.r * c2.a * w2) / (c1.a * w1 + c2.a * w2));
  const g = Math.round((c1.g * c1.a * w1 + c2.g * c2.a * w2) / (c1.a * w1 + c2.a * w2));
  const b = Math.round((c1.b * c1.a * w1 + c2.b * c2.a * w2) / (c1.a * w1 + c2.a * w2));
  return formatRgba({ r: clamp(r, 0, 255), g: clamp(g, 0, 255), b: clamp(b, 0, 255), a: outAlpha });
}

function replaceColorMixCalls(value: string, vars: Map<string, string>): string {
  let result = value;
  let searchEnd = result.length;
  let guard = 0;

  while (guard++ < 48) {
    const idx = result.toLowerCase().lastIndexOf('color-mix(', searchEnd);
    if (idx === -1) break;

    const openParenIdx = idx + 'color-mix'.length;
    let depth = 0;
    let endIdx = -1;
    for (let i = openParenIdx; i < result.length; i++) {
      if (result[i] === '(') depth++;
      else if (result[i] === ')') {
        depth--;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      }
    }
    if (endIdx === -1) {
      searchEnd = idx - 1;
      continue;
    }

    const inner = result.slice(openParenIdx + 1, endIdx);
    const evaluated = evaluateColorMix(inner, vars);
    if (evaluated) {
      result = result.slice(0, idx) + evaluated + result.slice(endIdx + 1);
      searchEnd = result.length;
    } else {
      if (idx === 0) break;
      searchEnd = idx - 1;
    }
  }
  return result;
}

function expandWhereInSingleSelector(selector: string): string[] {
  const idx = selector.indexOf(':where(');
  if (idx === -1) return [selector];

  const openIdx = idx + ':where'.length;
  let depth = 0;
  let endIdx = -1;
  for (let i = openIdx; i < selector.length; i++) {
    if (selector[i] === '(') depth++;
    else if (selector[i] === ')') {
      depth--;
      if (depth === 0) {
        endIdx = i;
        break;
      }
    }
  }
  if (endIdx === -1) return [selector];

  const inner = selector.slice(openIdx + 1, endIdx);
  const options = splitTopLevelCommas(inner);
  const prefix = selector.slice(0, idx);
  const suffix = selector.slice(endIdx + 1);

  const expanded: string[] = [];
  for (const opt of options) {
    const combined = `${prefix}${opt}${suffix}`;
    expanded.push(...expandWhereInSingleSelector(combined));
  }
  return expanded;
}

function unwrapWhereSelectorList(selector: string): string {
  if (!selector.includes(':where(')) return selector;
  const parts = splitTopLevelCommas(selector);
  const out: string[] = [];
  for (const part of parts) {
    out.push(...expandWhereInSingleSelector(part));
  }
  return out.join(', ');
}

function getParentMediaCondition(rule: Rule): string | null {
  let cur: { type?: string; params?: string; name?: string; parent?: unknown } | undefined =
    rule.parent as { type?: string; params?: string; name?: string; parent?: unknown } | undefined;
  const conditions: string[] = [];
  while (cur) {
    if (cur.type === 'atrule' && cur.name === 'media' && cur.params) {
      conditions.unshift(cur.params);
    }
    cur = cur.parent as typeof cur;
  }
  return conditions.length > 0 ? conditions.join(' and ') : null;
}

export function chrome80TailwindCompat(): Plugin {
  return {
    postcssPlugin: 'chrome80-tailwind-compat',
    Once(root: Root) {
      const vars = new Map<string, string>();
      const propertyInitials: Array<{ prop: string; value: string }> = [];
      const toRemoveAtRules: AtRule[] = [];

      // 1. Collect @property initial-values & :root variables
      root.walk((node) => {
        if (node.type === 'atrule' && node.name === 'property') {
          const propName = node.params.trim();
          let syntax = '';
          let initialVal: string | null = null;
          node.walkDecls((d) => {
            if (d.prop === 'syntax') syntax = d.value.replace(/['"]/g, '').trim();
            if (d.prop === 'initial-value') initialVal = d.value.trim();
          });
          if (propName.startsWith('--') && initialVal !== null) {
            // In Chrome 83, calc(1px + 0) fails if unitless 0 is used for <length>
            if (syntax === '<length>' && initialVal === '0') {
              initialVal = '0px';
            }
            propertyInitials.push({ prop: propName, value: initialVal });
            if (!vars.has(propName)) {
              vars.set(propName, initialVal);
            }
          }
          toRemoveAtRules.push(node);
        } else if (
          node.type === 'rule' &&
          (node.selector.includes(':root') || node.selector.includes(':host'))
        ) {
          node.walkDecls((decl) => {
            if (decl.prop.startsWith('--')) {
              vars.set(decl.prop, decl.value);
            }
          });
        }
      });

      for (const atRule of toRemoveAtRules) {
        atRule.remove();
      }

      // Prepend universal CSS variable initialization so Chrome 83 has all Tailwind v4 defaults
      if (propertyInitials.length > 0) {
        const initRule = postcss.rule({
          selector: '*, ::before, ::after, ::backdrop',
        });
        for (const item of propertyInitials) {
          initRule.append(postcss.decl({ prop: item.prop, value: item.value }));
        }
        root.prepend(initRule);
      }

      // 2. Transform selectors, color-mix(), gradient color spaces, standalone transform props, and collect flex gap utilities
      const gapUtilities: Array<{
        selector: string;
        media: string | null;
        rowGap?: string;
        colGap?: string;
      }> = [];

      const transformFallbackRules: Array<{
        selector: string;
        media: string | null;
        transformVal: string;
      }> = [];

      root.walkRules((rule) => {
        if (rule.selector.includes(':where(')) {
          rule.selector = unwrapWhereSelectorList(rule.selector);
        }

        let rowGap: string | undefined;
        let colGap: string | undefined;
        let hasStandaloneTranslate = false;
        let hasStandaloneScale = false;
        let standaloneRotateVal: string | null = null;

        rule.walkDecls((decl) => {
          if (decl.value.toLowerCase().includes('color-mix(')) {
            decl.value = replaceColorMixCalls(decl.value, vars);
          }

          if (
            (decl.prop === '--tw-gradient-position' || decl.prop === 'background-image') &&
            /\sin\s+(?:oklab|oklch|srgb)/i.test(decl.value)
          ) {
            decl.value = decl.value.replace(
              /\s+in\s+(?:oklab|oklch|srgb(?:-linear)?|lab|lch|hsl|hwb)(?:\s+(?:shorter|longer|increasing|decreasing)\s+hue)?/gi,
              ''
            );
          }

          if (decl.prop === 'gap') {
            const parts = splitTopLevelSpaces(decl.value);
            rowGap = parts[0];
            colGap = parts[1] ?? parts[0];
          } else if (decl.prop === 'row-gap') {
            rowGap = decl.value.trim();
          } else if (decl.prop === 'column-gap') {
            colGap = decl.value.trim();
          } else if (decl.prop === 'translate') {
            hasStandaloneTranslate = true;
          } else if (decl.prop === 'scale') {
            hasStandaloneScale = true;
          } else if (decl.prop === 'rotate') {
            standaloneRotateVal = decl.value.trim();
          }
        });

        const media = getParentMediaCondition(rule);

        // Record flex-gap fallback for utility classes like .gap-2, .sm\:gap-3, .gap-x-4, .gap-y-2
        if ((rowGap || colGap) && /^\.[^\s,>+~]+$/.test(rule.selector.trim())) {
          gapUtilities.push({
            selector: rule.selector.trim(),
            media,
            rowGap,
            colGap,
          });
        }

        // Record @supports not (translate: 0) transform fallbacks for Chrome 83
        if (hasStandaloneTranslate || hasStandaloneScale || standaloneRotateVal !== null) {
          const parts: string[] = [];
          if (hasStandaloneTranslate) {
            parts.push('translate3d(var(--tw-translate-x, 0), var(--tw-translate-y, 0), 0)');
          }
          if (hasStandaloneScale) {
            parts.push('scale(var(--tw-scale-x, 1), var(--tw-scale-y, 1))');
          }
          if (standaloneRotateVal !== null) {
            parts.push(
              standaloneRotateVal === 'none' ? 'rotate(0deg)' : `rotate(${standaloneRotateVal})`
            );
          }
          transformFallbackRules.push({
            selector: rule.selector,
            media,
            transformVal: parts.join(' '),
          });
        }
      });

      // 3. Emit @supports not (translate: 0) transform fallback for Chrome < 104
      if (transformFallbackRules.length > 0) {
        const supportsRule = postcss.atRule({
          name: 'supports',
          params: 'not (translate: 0)',
        });
        for (const item of transformFallbackRules) {
          const r = postcss.rule({
            selector: item.selector,
          });
          r.append(postcss.decl({ prop: 'transform', value: item.transformVal }));
          if (item.media) {
            const m = postcss.atRule({ name: 'media', params: item.media });
            m.append(r);
            supportsRule.append(m);
          } else {
            supportsRule.append(r);
          }
        }
        root.append(supportsRule);
      }

      // 4. Emit html.no-flex-gap margin fallback rules for Chrome 83 Flexbox gap
      for (const g of gapUtilities) {
        const sel = g.selector;
        const containerNodes: Rule[] = [];

        if (g.colGap) {
          const rowRtl = postcss.rule({
            selector: `html.no-flex-gap ${sel}.flex:not(.flex-col):not(.flex-row-reverse) > * + *, html.no-flex-gap ${sel}.inline-flex:not(.flex-col):not(.flex-row-reverse) > * + *`,
          });
          rowRtl.append(postcss.decl({ prop: 'margin-right', value: g.colGap }));
          containerNodes.push(rowRtl);

          const rowLtr = postcss.rule({
            selector: `html.no-flex-gap [dir="ltr"] ${sel}.flex:not(.flex-col):not(.flex-row-reverse) > * + *, html.no-flex-gap [dir="ltr"] ${sel}.inline-flex:not(.flex-col):not(.flex-row-reverse) > * + *, html.no-flex-gap ${sel}[dir="ltr"].flex:not(.flex-col):not(.flex-row-reverse) > * + *, html.no-flex-gap ${sel}[dir="ltr"].inline-flex:not(.flex-col):not(.flex-row-reverse) > * + *`,
          });
          rowLtr.append(postcss.decl({ prop: 'margin-right', value: '0' }));
          rowLtr.append(postcss.decl({ prop: 'margin-left', value: g.colGap }));
          containerNodes.push(rowLtr);
        }

        if (g.rowGap) {
          const colRule = postcss.rule({
            selector: `html.no-flex-gap ${sel}.flex-col > * + *`,
          });
          colRule.append(postcss.decl({ prop: 'margin-top', value: g.rowGap }));
          colRule.append(postcss.decl({ prop: 'margin-right', value: '0' }));
          colRule.append(postcss.decl({ prop: 'margin-left', value: '0' }));
          containerNodes.push(colRule);

          const wrapRule = postcss.rule({
            selector: `html.no-flex-gap ${sel}.flex-wrap:not(.flex-col) > *`,
          });
          wrapRule.append(postcss.decl({ prop: 'margin-bottom', value: g.rowGap }));
          containerNodes.push(wrapRule);
        }

        if (g.media) {
          const mediaAt = postcss.atRule({ name: 'media', params: g.media });
          for (const n of containerNodes) mediaAt.append(n);
          root.append(mediaAt);
        } else {
          for (const n of containerNodes) root.append(n);
        }
      }
    },
  };
}

chrome80TailwindCompat.postcss = true;
