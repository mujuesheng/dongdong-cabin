/**
 * Hybrid LaTeX + AI Auto-Grading Engine for 《吉米多维奇数学分析》
 *
 * - Mode 1 (Local Mathematical & Symbolic-Numeric Grader):
 *   Pure TypeScript recursive-descent LaTeX-to-AST parser & evaluator
 *   (strictly AST-interpreted without dynamic JS code execution), works 100% offline & on GitHub Pages.
 * - Mode 2 (External LLM AI Deep Grader):
 *   Optional user-supplied API key (DeepSeek / OpenAI / Gemini / Custom OpenAI-compatible)
 *   stored in localStorage, with strict JSON validation and automatic graceful fallback to Mode 1.
 */

import katex from 'katex';
import type { DemidovichProblem } from './demidovichBank';

// ============================================================================
// 1. Public Types & AI Grader Configuration
// ============================================================================

export type GraderMode = 'local' | 'ai';
export type AiProviderId = 'deepseek' | 'openai' | 'gemini' | 'custom';

export interface AiGraderConfig {
  mode: GraderMode;
  provider: AiProviderId;
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface DemidovichStepResult {
  label: string;
  hit: boolean;
  tip: string;
}

export interface DemidovichGradeBreakdown {
  method: number; // 0..25
  steps: number; // 0..30
  answer: number; // 0..35
  latex: number; // 0..10
}

export interface DemidovichGradeReport {
  mode: GraderMode;
  totalScore: number; // 0..100
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  passed: boolean;
  verdictTitle: string;
  summary: string;
  breakdown: DemidovichGradeBreakdown;
  finalAnswerMatched: boolean | null;
  extractedCandidate?: string;
  constantCMissing?: boolean;
  stepResults: DemidovichStepResult[];
  suggestions: string[];
  aiNote?: string;
}

export const AI_PROVIDER_PRESETS: Readonly<
  Record<AiProviderId, { label: string; baseUrl: string; model: string; hint: string }>
> = {
  deepseek: {
    label: 'DeepSeek (推荐)',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    hint: '兼容 OpenAI 接口，性价比高，数学推理稳健',
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    hint: '标准 OpenAI Chat Completions 接口',
  },
  gemini: {
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-2.0-flash',
    hint: '使用 Gemini REST generateContent 接口',
  },
  custom: {
    label: '自定义 OpenAI 兼容网关',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    hint: '支持任意 OpenAI 协议中转 / 本地 Ollama / vLLM',
  },
};

const AI_CONFIG_STORAGE_KEY = 'dongdong_demidovich_ai_cfg_v1';

export function getDefaultAiConfig(): AiGraderConfig {
  return {
    mode: 'local',
    provider: 'deepseek',
    apiKey: '',
    baseUrl: AI_PROVIDER_PRESETS.deepseek.baseUrl,
    model: AI_PROVIDER_PRESETS.deepseek.model,
  };
}

export function validateAiBaseUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password || parsed.search || parsed.hash) {
      return null;
    }
    const protocol = parsed.protocol.toLowerCase();
    const hostname = parsed.hostname.toLowerCase();
    if (protocol === 'https:') {
      return parsed.toString().replace(/\/+$/, '');
    }
    if (
      protocol === 'http:' &&
      (hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname === '[::1]' ||
        hostname === '::1')
    ) {
      return parsed.toString().replace(/\/+$/, '');
    }
    return null;
  } catch {
    return null;
  }
}

export function loadAiGraderConfig(): AiGraderConfig {
  const def = getDefaultAiConfig();
  if (typeof window === 'undefined') return def;
  try {
    const raw = window.localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (!raw) return def;
    const parsedRaw: unknown = JSON.parse(raw);
    if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
      return def;
    }
    const parsed = parsedRaw as Partial<AiGraderConfig>;
    const provider: AiProviderId =
      parsed.provider === 'deepseek' ||
      parsed.provider === 'openai' ||
      parsed.provider === 'gemini' ||
      parsed.provider === 'custom'
        ? parsed.provider
        : def.provider;
    return {
      mode: parsed.mode === 'ai' ? 'ai' : 'local',
      provider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
          ? parsed.baseUrl.trim()
          : AI_PROVIDER_PRESETS[provider].baseUrl,
      model:
        typeof parsed.model === 'string' && parsed.model.trim()
          ? parsed.model.trim()
          : AI_PROVIDER_PRESETS[provider].model,
    };
  } catch {
    return def;
  }
}

export function saveAiGraderConfig(cfg: AiGraderConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

// ============================================================================
// 2. Safe Mixed Chinese + KaTeX Renderer
// ============================================================================

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isEscapedDollar(text: string, dollarPos: number): boolean {
  let backslashes = 0;
  for (let k = dollarPos - 1; k >= 0 && text[k] === '\\'; k--) {
    backslashes++;
  }
  return backslashes % 2 === 1;
}

function renderProseSegment(segment: string): string {
  return escapeHtml(segment).replace(/\n/g, '<br/>');
}

/**
 * Safely renders mixed Chinese prose + `$$...$$` display math + `$...$` inline math
 * to HTML using KaTeX (`throwOnError: true`), collecting all parse errors without crashing.
 */
export function renderMixedLatexToHtml(text: string): { html: string; errors: string[] } {
  const errors: string[] = [];
  if (!text) return { html: '', errors };

  const out: string[] = [];
  let i = 0;
  const n = text.length;
  let proseBuf = '';

  const flushProse = () => {
    if (proseBuf) {
      out.push(renderProseSegment(proseBuf));
      proseBuf = '';
    }
  };

  while (i < n) {
    // Handle backslash runs immediately preceding `$`:
    // odd count (`\$`, `\\\$`) escapes the `$` as literal prose;
    // even count (`\\$`) emits literal backslashes and lets `$` start math on the next iteration.
    if (text[i] === '\\') {
      let bsEnd = i;
      while (bsEnd < n && text[bsEnd] === '\\') bsEnd++;
      if (bsEnd < n && text[bsEnd] === '$') {
        const bsCount = bsEnd - i;
        const literalBs = Math.floor(bsCount / 2);
        if (literalBs > 0) {
          proseBuf += '\\'.repeat(literalBs);
        }
        if (bsCount % 2 === 1) {
          proseBuf += '$';
          i = bsEnd + 1;
        } else {
          i = bsEnd;
        }
        continue;
      }
      proseBuf += text.slice(i, bsEnd);
      i = bsEnd;
      continue;
    }

    // Display math $$ ... $$
    if (text[i] === '$' && i + 1 < n && text[i + 1] === '$') {
      let end = -1;
      for (let j = i + 2; j < n - 1; j++) {
        if (text[j] === '$' && text[j + 1] === '$' && !isEscapedDollar(text, j)) {
          end = j;
          break;
        }
      }
      if (end !== -1) {
        flushProse();
        const expr = text.slice(i + 2, end).trim();
        if (expr.length > 0) {
          try {
            out.push(
              katex.renderToString(expr, {
                displayMode: true,
                throwOnError: true,
                strict: 'ignore',
              })
            );
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            errors.push(`块级公式错误: ${msg}`);
            out.push(
              `<div class="my-1.5 rounded-lg border border-rose-400/50 bg-rose-950/50 px-2.5 py-1.5 font-mono text-xs text-rose-200">$$${escapeHtml(expr)}$$<div class="mt-0.5 text-[10px] text-rose-300">${escapeHtml(msg)}</div></div>`
            );
          }
        }
        i = end + 2;
        continue;
      } else {
        errors.push('存在未闭合的 $$ 块级公式定界符');
        proseBuf += '$$';
        i += 2;
        continue;
      }
    }

    // Inline math $ ... $
    if (text[i] === '$') {
      let end = -1;
      for (let j = i + 1; j < n; j++) {
        if (text[j] === '$' && !isEscapedDollar(text, j)) {
          end = j;
          break;
        }
        if (text[j] === '\n') {
          // Inline math should not silently swallow multi-line paragraphs when unclosed
          break;
        }
      }
      if (end !== -1 && end > i + 1) {
        flushProse();
        const expr = text.slice(i + 1, end).trim();
        if (expr.length > 0) {
          try {
            out.push(
              katex.renderToString(expr, {
                displayMode: false,
                throwOnError: true,
                strict: 'ignore',
              })
            );
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            errors.push(`行内公式错误: ${msg}`);
            out.push(
              `<span class="rounded border border-rose-400/50 bg-rose-950/60 px-1 font-mono text-xs text-rose-200" title="${escapeHtml(msg)}">$${escapeHtml(expr)}$</span>`
            );
          }
        }
        i = end + 1;
        continue;
      } else if (end === -1) {
        errors.push('存在未闭合的 $ 数学公式定界符');
      }
    }

    proseBuf += text[i];
    i++;
  }

  flushProse();
  return { html: out.join(''), errors };
}

/**
 * Renders a pure LaTeX math string (without surrounding $ signs).
 */
export function renderPureLatexToHtml(
  latex: string,
  displayMode = false
): { html: string; error: string | null } {
  try {
    const html = katex.renderToString(latex, {
      displayMode,
      throwOnError: true,
      strict: 'ignore',
    });
    return { html, error: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      html: `<span class="font-mono text-xs text-rose-300">${escapeHtml(latex)}</span>`,
      error: msg,
    };
  }
}

// ============================================================================
// 3. Pure-TS Recursive-Descent LaTeX-to-AST Mathematical Evaluator (Zero eval)
// ============================================================================

type MathAstNode =
  | { type: 'num'; value: number }
  | { type: 'const'; name: 'pi' | 'e' | 'inf' }
  | { type: 'var'; name: string }
  | { type: 'unary'; op: '+' | '-'; arg: MathAstNode }
  | { type: 'binary'; op: '+' | '-' | '*' | '/' | '^'; left: MathAstNode; right: MathAstNode }
  | { type: 'func'; name: string; arg: MathAstNode; extra?: MathAstNode }
  | { type: 'fact'; arg: MathAstNode };

type TokenKind =
  | 'num'
  | 'var'
  | 'const'
  | 'func'
  | 'frac'
  | 'sqrt'
  | 'op'
  | 'lparen'
  | 'rparen'
  | 'lbrace'
  | 'rbrace'
  | 'lbrack'
  | 'rbrack'
  | 'absOpen'
  | 'absClose'
  | 'bar'
  | 'bang'
  | 'underscore'
  | 'eof';

interface MathToken {
  kind: TokenKind;
  value: string;
}

const KNOWN_FUNCTIONS = new Set([
  'ln',
  'log',
  'lg',
  'exp',
  'sin',
  'cos',
  'tan',
  'tg',
  'cot',
  'ctg',
  'sec',
  'csc',
  'arcsin',
  'arccos',
  'arctan',
  'arctg',
  'arcctg',
  'arccot',
  'acot',
  'asin',
  'acos',
  'atan',
  'sinh',
  'sh',
  'cosh',
  'ch',
  'tanh',
  'th',
  'arsinh',
  'asinh',
  'arcsinh',
  'arcosh',
  'acosh',
  'arccosh',
  'artanh',
  'atanh',
  'arctanh',
  'abs',
]);

const COSMETIC_COMMANDS = new Set([
  'limits',
  'nolimits',
  'space',
  'enspace',
  'thinspace',
  'medspace',
  'thickspace',
  'strut',
  'displaystyle',
  'textstyle',
  'scriptstyle',
  'scriptscriptstyle',
  'quad',
  'qquad',
  'big',
  'Big',
  'bigg',
  'Bigg',
  'bigl',
  'bigr',
  'Bigl',
  'Bigr',
  'biggl',
  'biggr',
  'Biggl',
  'Biggr',
  'bigm',
  'Bigm',
  'biggm',
  'Biggm',
  'left',
  'right',
  'middle',
  'rm',
  'bf',
  'it',
  'cal',
  'mathbf',
  'mathrm',
  'mathit',
  'mathcal',
  'boldsymbol',
  'bm',
  'operatorname',
  'text',
  'mbox',
  'hbox',
  'phantom',
  'vphantom',
  'hphantom',
  'allowbreak',
  'nonumber',
  'notag',
]);

const LATEX_ENV_RE = /\\(?:begin|end)\{(?:aligned|align\*?|gather\*?|equation\*?)\}/g;

function stripLatexEnvironments(raw: string): string {
  return raw
    .replace(LATEX_ENV_RE, ' ')
    .replace(/&/g, ' ')
    .replace(/(?:\\\\(?:\[[^\]]*\])?\s*)+$/g, '')
    .trim();
}

function normalizeLatexInput(raw: string): string {
  let s = raw.trim();
  // Strip wrapping $ or $$
  s = s.replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '').trim();
  // Strip multi-line alignment environments, alignment tabs, and trailing line breaks
  s = stripLatexEnvironments(s);
  // Normalize common LaTeX display/sizing commands
  s = s
    .replace(/\\displaystyle/g, ' ')
    .replace(/\\textstyle/g, ' ')
    .replace(/\\scriptstyle/g, ' ')
    .replace(/\\operatorname\{([a-zA-Z]+)\}/g, '\\$1')
    .replace(/\\(?:text|mbox|mathrm)\{\s*const\.?\s*\}/gi, ' C ')
    .replace(/\\(?:text|mbox)\{\s*([eC])\s*\}/g, ' $1 ')
    .replace(/\\(?:text|mbox)\{\s*([a-zA-Z]+)\s*\}/g, (match, fn: string) => {
      const lower = fn.toLowerCase();
      return KNOWN_FUNCTIONS.has(lower) ? ` \\${lower} ` : match;
    })
    .replace(/\\mathrm\{([a-zA-Z]+)\}/g, '$1')
    .replace(/\\left\s*\|/g, ' «ABS_L» ')
    .replace(/\\right\s*\|/g, ' «ABS_R» ')
    .replace(/(?:\\left\s*)?\\lvert/g, ' «ABS_L» ')
    .replace(/(?:\\right\s*)?\\rvert/g, ' «ABS_R» ')
    .replace(/\\left\s*\(/g, '(')
    .replace(/\\right\s*\)/g, ')')
    .replace(/\\left\s*\[/g, '(')
    .replace(/\\right\s*\]/g, ')')
    .replace(/\\left\s*\\\{/g, '(')
    .replace(/\\right\s*\\\}/g, ')')
    .replace(/\\(?:Big|big|Bigg|bigg)[lr]?\s*\(/g, '(')
    .replace(/\\(?:Big|big|Bigg|bigg)[lr]?\s*\)/g, ')')
    .replace(/\\(?:Big|big|Bigg|bigg)[lr]?\s*\[/g, '(')
    .replace(/\\(?:Big|big|Bigg|bigg)[lr]?\s*\]/g, ')')
    .replace(/\\(?:Big|big|Bigg|bigg)[lr]?\s*\|/g, '|')
    .replace(/\\left\s*\./g, ' ')
    .replace(/\\right\s*\./g, ' ')
    .replace(/\\[,;:!]/g, ' ')
    .replace(/\\q?quad/g, ' ')
    .replace(/\\cdot/g, '*')
    .replace(/\\times/g, '*')
    .replace(/\\div/g, '/')
    .replace(/\\ast/g, '*')
    .replace(/−/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, '\\pi')
    .replace(/∞/g, '\\infty')
    .replace(/\\(?:d|t|c)?frac([0-9])([0-9])/g, '\\frac{$1}{$2}')
    .replace(/（/g, '(')
    .replace(/）/g, ')');
  return s;
}

const GREEK_VAR_NAMES = ['varphi', 'alpha', 'theta', 'beta', 'phi'] as const;
const GREEK_VAR_SET = new Set<string>(GREEK_VAR_NAMES);
const MAX_MATH_TOKENS = 1024;
const MAX_MATH_AST_NODES = 1024;
const MAX_MATH_RECURSION_DEPTH = 128;

function tokenizeMath(raw: string): MathToken[] {
  const s = normalizeLatexInput(raw);
  const tokens: MathToken[] = [];
  const pushToken = (tok: MathToken) => {
    if (tokens.length >= MAX_MATH_TOKENS) {
      throw new Error('Expression exceeds maximum token limit');
    }
    tokens.push(tok);
  };
  let i = 0;
  const n = s.length;

  while (i < n) {
    const ch = s[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (s.startsWith('«ABS_L»', i)) {
      pushToken({ kind: 'absOpen', value: '|' });
      i += 7;
      continue;
    }
    if (s.startsWith('«ABS_R»', i)) {
      pushToken({ kind: 'absClose', value: '|' });
      i += 7;
      continue;
    }

    // Number literal (supports scientific notation like 1e-5, 2.5E+3 ONLY when [eE] is immediately
    // followed by [+-]?[0-9], preserving implicit multiplication such as 2e^x and 2ex)
    if (/[0-9]/.test(ch) || (ch === '.' && i + 1 < n && /[0-9]/.test(s[i + 1]))) {
      let j = i;
      let hasDot = false;
      while (j < n && (/[0-9]/.test(s[j]) || (s[j] === '.' && !hasDot))) {
        if (s[j] === '.') hasDot = true;
        j++;
      }
      if (j < n && (s[j] === 'e' || s[j] === 'E')) {
        let k = j + 1;
        if (k < n && (s[k] === '+' || s[k] === '-')) k++;
        if (k < n && /[0-9]/.test(s[k])) {
          while (k < n && /[0-9]/.test(s[k])) k++;
          j = k;
        }
      }
      pushToken({ kind: 'num', value: s.slice(i, j) });
      i = j;
      continue;
    }

    // LaTeX command \...
    if (ch === '\\') {
      let j = i + 1;
      while (j < n && /[a-zA-Z]/.test(s[j])) j++;
      const cmd = s.slice(i + 1, j);
      i = j;

      if (!cmd) {
        // Escaped single symbol like \{ or \}
        if (i < n) {
          const sym = s[i++];
          if (sym === '{') pushToken({ kind: 'lparen', value: '(' });
          else if (sym === '}') pushToken({ kind: 'rparen', value: ')' });
        }
        continue;
      }

      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac' || cmd === 'cfrac') {
        pushToken({ kind: 'frac', value: 'frac' });
      } else if (cmd === 'sqrt') {
        pushToken({ kind: 'sqrt', value: 'sqrt' });
      } else if (cmd === 'pi') {
        pushToken({ kind: 'const', value: 'pi' });
      } else if (cmd === 'infty') {
        pushToken({ kind: 'const', value: 'inf' });
      } else if (KNOWN_FUNCTIONS.has(cmd)) {
        pushToken({ kind: 'func', value: cmd });
      } else if (cmd === 'alpha' || cmd === 'beta' || cmd === 'theta' || cmd === 'varphi' || cmd === 'phi') {
        pushToken({ kind: 'var', value: cmd });
      } else if (
        cmd === 'text' ||
        cmd === 'mbox' ||
        cmd === 'hbox' ||
        cmd === 'phantom' ||
        cmd === 'vphantom' ||
        cmd === 'hphantom'
      ) {
        // Skip \text{...} / \mbox{...} / \hbox{...} / \phantom{...} if it appears inside a formula
        while (i < n && /\s/.test(s[i])) i++;
        if (s[i] === '{') {
          let depth = 1;
          i++;
          while (i < n && depth > 0) {
            if (s[i] === '{') depth++;
            else if (s[i] === '}') depth--;
            i++;
          }
        }
      } else if (COSMETIC_COMMANDS.has(cmd)) {
        // Explicitly allowlisted cosmetic/formatting command
      } else {
        throw new Error(`Unknown command: \\${cmd}`);
      }
      continue;
    }

    // Identifiers: check multi-letter known functions / constants first, then split into single-letter vars
    if (/[a-zA-Z]/.test(ch)) {
      let j = i;
      while (j < n && /[a-zA-Z]/.test(s[j])) j++;
      const word = s.slice(i, j);
      const lower = word.toLowerCase();
      i = j;

      if (lower === 'pi') {
        pushToken({ kind: 'const', value: 'pi' });
      } else if (lower === 'inf' || lower === 'infinity') {
        pushToken({ kind: 'const', value: 'inf' });
      } else if (lower === 'sqrt') {
        pushToken({ kind: 'sqrt', value: 'sqrt' });
      } else if (KNOWN_FUNCTIONS.has(lower)) {
        pushToken({ kind: 'func', value: lower });
      } else if (GREEK_VAR_SET.has(lower)) {
        pushToken({ kind: 'var', value: lower });
      } else {
        // Handle implicit multiplication of concatenated symbols like "2xy", "ax", "nx", "ex"
        for (let k = 0; k < word.length; k++) {
          const remLower = word.slice(k).toLowerCase();
          // Check unescaped Greek names before KNOWN_FUNCTIONS so "theta" isn't split into "th" + "e" + "t" + "a"
          let matchedGreek = '';
          for (const g of GREEK_VAR_NAMES) {
            if (remLower.startsWith(g)) {
              matchedGreek = g;
              break;
            }
          }
          if (matchedGreek) {
            pushToken({ kind: 'var', value: matchedGreek });
            k += matchedGreek.length - 1;
            continue;
          }
          // Check if suffix starts a known function (e.g., xln or asinx)
          let matchedFunc = '';
          for (const fn of KNOWN_FUNCTIONS) {
            if (remLower === fn || (remLower.startsWith(fn) && fn.length >= 2)) {
              if (fn.length > matchedFunc.length) matchedFunc = fn;
            }
          }
          if (matchedFunc) {
            pushToken({ kind: 'func', value: matchedFunc });
            k += matchedFunc.length - 1;
            continue;
          }
          const c = word[k];
          if (c === 'e') {
            pushToken({ kind: 'const', value: 'e' });
          } else {
            pushToken({ kind: 'var', value: c });
          }
        }
      }
      continue;
    }

    // Operators and delimiters
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      pushToken({ kind: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(') {
      pushToken({ kind: 'lparen', value: '(' });
      i++;
      continue;
    }
    if (ch === ')') {
      pushToken({ kind: 'rparen', value: ')' });
      i++;
      continue;
    }
    if (ch === '{') {
      pushToken({ kind: 'lbrace', value: '{' });
      i++;
      continue;
    }
    if (ch === '}') {
      pushToken({ kind: 'rbrace', value: '}' });
      i++;
      continue;
    }
    if (ch === '[') {
      pushToken({ kind: 'lbrack', value: '[' });
      i++;
      continue;
    }
    if (ch === ']') {
      pushToken({ kind: 'rbrack', value: ']' });
      i++;
      continue;
    }
    if (ch === '|') {
      pushToken({ kind: 'bar', value: '|' });
      i++;
      continue;
    }
    if (ch === '!') {
      pushToken({ kind: 'bang', value: '!' });
      i++;
      continue;
    }
    if (ch === '_') {
      pushToken({ kind: 'underscore', value: '_' });
      i++;
      continue;
    }

    // Unrecognized character fails parsing cleanly by returning an invalid marker
    throw new Error(`Unexpected token "${ch}"`);
  }

  tokens.push({ kind: 'eof', value: '' });
  return tokens;
}

class LatexMathParser {
  private readonly tokens: MathToken[];
  private pos = 0;
  private barDepth = 0;
  private nodeCount = 0;
  private recursionDepth = 0;

  constructor(tokens: MathToken[]) {
    if (tokens.length > MAX_MATH_TOKENS + 1) {
      throw new Error('Expression exceeds maximum token limit');
    }
    this.tokens = tokens;
  }

  private createNode<T extends MathAstNode>(node: T): T {
    this.nodeCount++;
    if (this.nodeCount > MAX_MATH_AST_NODES) {
      throw new Error('Expression exceeds maximum AST node limit');
    }
    return node;
  }

  private withDepth<T>(fn: () => T): T {
    this.recursionDepth++;
    if (this.recursionDepth > MAX_MATH_RECURSION_DEPTH) {
      throw new Error('Expression exceeds maximum recursion depth');
    }
    try {
      return fn();
    } finally {
      this.recursionDepth--;
    }
  }

  private peek(offset = 0): MathToken {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  private consume(): MathToken {
    const tok = this.peek();
    if (this.pos < this.tokens.length - 1) this.pos++;
    return tok;
  }

  private expect(kind: TokenKind, value?: string): MathToken {
    const tok = this.peek();
    if (tok.kind !== kind || (value !== undefined && tok.value !== value)) {
      throw new Error(`Expected ${kind}${value ? `(${value})` : ''}, got ${tok.kind}(${tok.value})`);
    }
    return this.consume();
  }

  public parse(): MathAstNode {
    const node = this.parseAddSub();
    if (this.peek().kind !== 'eof') {
      throw new Error(`Trailing token ${this.peek().value}`);
    }
    return node;
  }

  private parseAddSub(): MathAstNode {
    return this.withDepth(() => {
      let left = this.parseMulDiv();
      while (this.peek().kind === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
        const op = this.consume().value as '+' | '-';
        const right = this.parseMulDiv();
        left = this.createNode({ type: 'binary', op, left, right });
      }
      return left;
    });
  }

  private canStartImplicitMul(tok: MathToken): boolean {
    return (
      tok.kind === 'num' ||
      tok.kind === 'var' ||
      tok.kind === 'const' ||
      tok.kind === 'func' ||
      tok.kind === 'frac' ||
      tok.kind === 'sqrt' ||
      tok.kind === 'lparen' ||
      tok.kind === 'lbrace' ||
      tok.kind === 'absOpen' ||
      (tok.kind === 'bar' && this.barDepth === 0)
    );
  }

  private parseMulDiv(): MathAstNode {
    let left = this.parseUnary();
    while (true) {
      const tok = this.peek();
      if (tok.kind === 'op' && (tok.value === '*' || tok.value === '/')) {
        const op = this.consume().value as '*' | '/';
        const right = this.parseUnary();
        left = this.createNode({ type: 'binary', op, left, right });
      } else if (this.canStartImplicitMul(tok)) {
        const right = this.parseUnary();
        left = this.createNode({ type: 'binary', op: '*', left, right });
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): MathAstNode {
    return this.withDepth(() => {
      const tok = this.peek();
      if (tok.kind === 'op' && (tok.value === '+' || tok.value === '-')) {
        const op = this.consume().value as '+' | '-';
        const arg = this.parseUnary();
        return this.createNode({ type: 'unary', op, arg });
      }
      return this.parsePower();
    });
  }

  private parsePower(): MathAstNode {
    let base = this.parsePostfix();
    if (this.peek().kind === 'op' && this.peek().value === '^') {
      this.consume();
      const exp = this.parseExponent();
      base = this.createNode({ type: 'binary', op: '^', left: base, right: exp });
    }
    return base;
  }

  private parseExponent(): MathAstNode {
    return this.withDepth(() => {
      const tok = this.peek();
      if (tok.kind === 'lbrace') {
        this.consume();
        const inner = this.parseAddSub();
        this.expect('rbrace');
        return inner;
      }
      if (tok.kind === 'op' && (tok.value === '+' || tok.value === '-')) {
        const op = this.consume().value as '+' | '-';
        return this.createNode({ type: 'unary', op, arg: this.parseExponent() });
      }
      return this.parsePower();
    });
  }

  private parsePostfix(): MathAstNode {
    let node = this.parsePrimary();
    while (this.peek().kind === 'bang') {
      this.consume();
      node = this.createNode({ type: 'fact', arg: node });
    }
    return node;
  }

  private parseBracedOrPrimary(): MathAstNode {
    if (this.peek().kind === 'lbrace') {
      this.consume();
      const expr = this.parseAddSub();
      this.expect('rbrace');
      return expr;
    }
    return this.parsePrimary();
  }

  private parseFunctionArg(fnName?: string): MathAstNode {
    const allowArgPower = fnName === 'ln' || fnName === 'log' || fnName === 'lg';
    const maybeAttachArgPower = (node: MathAstNode): MathAstNode => {
      if (allowArgPower && this.peek().kind === 'op' && this.peek().value === '^') {
        this.consume();
        const exp = this.parseExponent();
        return this.createNode({ type: 'binary', op: '^', left: node, right: exp });
      }
      return node;
    };
    const tok = this.peek();
    if (tok.kind === 'lparen') {
      this.consume();
      const inner = this.parseAddSub();
      this.expect('rparen');
      return maybeAttachArgPower(inner);
    }
    if (tok.kind === 'lbrace') {
      this.consume();
      const inner = this.parseAddSub();
      this.expect('rbrace');
      return maybeAttachArgPower(inner);
    }
    if (tok.kind === 'absOpen') {
      this.consume();
      const inner = this.parseAddSub();
      this.expect('absClose');
      return maybeAttachArgPower(this.createNode({ type: 'func', name: 'abs', arg: inner }));
    }
    if (tok.kind === 'bar') {
      this.consume();
      this.barDepth++;
      const inner = this.parseAddSub();
      this.expect('bar');
      this.barDepth--;
      return maybeAttachArgPower(this.createNode({ type: 'func', name: 'abs', arg: inner }));
    }
    // Unparenthesized argument e.g. \sin 2x, \sin -x, \ln\frac{a}{b}, \arctan e^x, \cos\frac{t}{2}
    let arg = this.parseUnary();
    while (true) {
      const next = this.peek();
      if (
        next.kind === 'num' ||
        next.kind === 'var' ||
        next.kind === 'const' ||
        next.kind === 'frac' ||
        next.kind === 'sqrt'
      ) {
        const rhs = this.parsePower();
        arg = this.createNode({ type: 'binary', op: '*', left: arg, right: rhs });
      } else {
        break;
      }
    }
    return arg;
  }

  private parsePrimary(): MathAstNode {
    return this.withDepth(() => {
      const tok = this.peek();

      if (tok.kind === 'num') {
        this.consume();
        const val = parseFloat(tok.value);
        if (!Number.isFinite(val)) {
          throw new Error('Numeric literal overflow');
        }
        return this.createNode({ type: 'num', value: val });
      }

      if (tok.kind === 'const') {
        this.consume();
        return this.createNode({ type: 'const', name: tok.value as 'pi' | 'e' | 'inf' });
      }

      if (tok.kind === 'var') {
        this.consume();
        return this.createNode({ type: 'var', name: tok.value });
      }

      if (tok.kind === 'frac') {
        this.consume();
        const num = this.parseBracedOrPrimary();
        const den = this.parseBracedOrPrimary();
        return this.createNode({ type: 'binary', op: '/', left: num, right: den });
      }

      if (tok.kind === 'sqrt') {
        this.consume();
        let degree: MathAstNode | undefined;
        if (this.peek().kind === 'lbrack') {
          this.consume();
          degree = this.parseAddSub();
          this.expect('rbrack');
        }
        const radicand = this.parseBracedOrPrimary();
        return this.createNode({ type: 'func', name: 'sqrt', arg: radicand, extra: degree });
      }

      if (tok.kind === 'func') {
        const fnName = this.consume().value;
        // Support subscripted logarithms like \log_a x, \log_{2} x, \log_{10}(x+1),
        // trig/log power shorthand like \sin^2 x or \cos^2(x) or \ln^2 x or \log_a^2 x,
        // and inverse function notation like \sin^{-1} x -> \arcsin(x)
        let baseNode: MathAstNode | undefined;
        let powerExp: MathAstNode | null = null;
        if (fnName === 'log' && this.peek().kind === 'underscore') {
          this.consume();
          baseNode = this.parseBracedOrPrimary();
        }
        if (this.peek().kind === 'op' && this.peek().value === '^') {
          this.consume();
          powerExp = this.parseExponent();
        }
        if (fnName === 'log' && !baseNode && this.peek().kind === 'underscore') {
          this.consume();
          baseNode = this.parseBracedOrPrimary();
        }
        const arg = this.parseFunctionArg(fnName);
        if (powerExp) {
          const isNegOne =
            (powerExp.type === 'unary' &&
              powerExp.op === '-' &&
              powerExp.arg.type === 'num' &&
              powerExp.arg.value === 1) ||
            (powerExp.type === 'num' && powerExp.value === -1);
          const inverseMap: Record<string, string> = {
            sin: 'arcsin',
            cos: 'arccos',
            tan: 'arctan',
            tg: 'arctan',
            cot: 'arccot',
            ctg: 'arcctg',
            sinh: 'arsinh',
            sh: 'arsinh',
            cosh: 'arcosh',
            ch: 'arcosh',
            tanh: 'artanh',
            th: 'artanh',
          };
          if (isNegOne && Object.prototype.hasOwnProperty.call(inverseMap, fnName)) {
            return this.createNode({ type: 'func', name: inverseMap[fnName], arg });
          }
          const callNode: MathAstNode = baseNode
            ? this.createNode({ type: 'func', name: fnName, arg, extra: baseNode })
            : this.createNode({ type: 'func', name: fnName, arg });
          return this.createNode({ type: 'binary', op: '^', left: callNode, right: powerExp });
        }
        return baseNode
          ? this.createNode({ type: 'func', name: fnName, arg, extra: baseNode })
          : this.createNode({ type: 'func', name: fnName, arg });
      }

      if (tok.kind === 'lparen') {
        this.consume();
        const inner = this.parseAddSub();
        this.expect('rparen');
        return inner;
      }

      if (tok.kind === 'lbrace') {
        this.consume();
        const inner = this.parseAddSub();
        this.expect('rbrace');
        return inner;
      }

      if (tok.kind === 'lbrack') {
        this.consume();
        const inner = this.parseAddSub();
        this.expect('rbrack');
        return inner;
      }

      if (tok.kind === 'absOpen') {
        this.consume();
        const inner = this.parseAddSub();
        this.expect('absClose');
        return this.createNode({ type: 'func', name: 'abs', arg: inner });
      }

      if (tok.kind === 'bar' && this.barDepth === 0) {
        this.consume();
        this.barDepth++;
        const inner = this.parseAddSub();
        this.expect('bar');
        this.barDepth--;
        return this.createNode({ type: 'func', name: 'abs', arg: inner });
      }

      throw new Error(`Unexpected token in primary: ${tok.kind}(${tok.value})`);
    });
  }
}

export function parseLatexMathAst(expr: string): MathAstNode | null {
  try {
    const tokens = tokenizeMath(expr);
    if (tokens.length <= 1) return null;
    const parser = new LatexMathParser(tokens);
    return parser.parse();
  } catch {
    return null;
  }
}

function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || Math.abs(n - Math.round(n)) > 1e-9 || n > 170) {
    return Number.NaN;
  }
  const k = Math.round(n);
  let res = 1;
  for (let i = 2; i <= k; i++) res *= i;
  return res;
}

export function evalMathAst(
  node: MathAstNode,
  env: Readonly<Record<string, number>>,
  depth = 0
): number {
  if (depth > MAX_MATH_RECURSION_DEPTH) {
    return Number.NaN;
  }
  switch (node.type) {
    case 'num':
      return node.value;
    case 'const':
      if (node.name === 'pi') return Math.PI;
      if (node.name === 'e') return Math.E;
      return Number.POSITIVE_INFINITY;
    case 'var': {
      if (Object.prototype.hasOwnProperty.call(env, node.name)) return env[node.name];
      // Case-insensitive single-letter fallback (e.g. user wrote `r` for `R`)
      const lower = node.name.toLowerCase();
      for (const k of Object.keys(env)) {
        if (k.toLowerCase() === lower) return env[k];
      }
      return Number.NaN;
    }
    case 'unary': {
      const v = evalMathAst(node.arg, env, depth + 1);
      return node.op === '-' ? -v : v;
    }
    case 'fact':
      return factorial(evalMathAst(node.arg, env, depth + 1));
    case 'binary': {
      const l = evalMathAst(node.left, env, depth + 1);
      const r = evalMathAst(node.right, env, depth + 1);
      switch (node.op) {
        case '+':
          return l + r;
        case '-':
          return l - r;
        case '*':
          return l * r;
        case '/':
          return r === 0 ? Number.NaN : l / r;
        case '^': {
          if (l < 0 && Math.abs(r - Math.round(r)) < 1e-9) {
            return Math.pow(l, Math.round(r));
          }
          return Math.pow(l, r);
        }
      }
    }
    case 'func': {
      const v = evalMathAst(node.arg, env, depth + 1);
      switch (node.name) {
        case 'sqrt': {
          if (node.extra) {
            const deg = evalMathAst(node.extra, env, depth + 1);
            if (!Number.isFinite(deg) || deg === 0) return Number.NaN;
            if (v < 0 && Math.abs(deg - Math.round(deg)) < 1e-9 && Math.round(deg) % 2 !== 0) {
              return -Math.pow(-v, 1 / deg);
            }
            return Math.pow(v, 1 / deg);
          }
          return Math.sqrt(v);
        }
        case 'ln':
          return Math.log(v);
        case 'lg':
          return Math.log10(v);
        case 'log': {
          if (node.extra) {
            const baseVal = evalMathAst(node.extra, env, depth + 1);
            if (
              !Number.isFinite(baseVal) ||
              baseVal <= 0 ||
              baseVal === 1 ||
              !Number.isFinite(v) ||
              v <= 0
            ) {
              return Number.NaN;
            }
            return Math.log(v) / Math.log(baseVal);
          }
          return Math.log(v);
        }
        case 'exp':
          return Math.exp(v);
        case 'sin':
          return Math.sin(v);
        case 'cos':
          return Math.cos(v);
        case 'tan':
        case 'tg':
          return Math.tan(v);
        case 'cot':
        case 'ctg':
          return 1 / Math.tan(v);
        case 'sec':
          return 1 / Math.cos(v);
        case 'csc':
          return 1 / Math.sin(v);
        case 'arcsin':
        case 'asin':
          return Math.asin(v);
        case 'arccos':
        case 'acos':
          return Math.acos(v);
        case 'arctan':
        case 'atan':
        case 'arctg':
          return Math.atan(v);
        case 'arcctg':
        case 'arccot':
        case 'acot':
          return Math.PI / 2 - Math.atan(v);
        case 'sinh':
        case 'sh':
          return Math.sinh(v);
        case 'cosh':
        case 'ch':
          return Math.cosh(v);
        case 'tanh':
        case 'th':
          return Math.tanh(v);
        case 'arsinh':
        case 'asinh':
        case 'arcsinh':
          return Math.asinh(v);
        case 'arcosh':
        case 'acosh':
        case 'arccosh':
          return Math.acosh(v);
        case 'artanh':
        case 'atanh':
        case 'arctanh':
          return Math.atanh(v);
        case 'abs':
          return Math.abs(v);
        default:
          return Number.NaN;
      }
    }
  }
}

// ============================================================================
// 4. Candidate Answer Extraction & Symbolic-Numeric Equivalence Verification
// ============================================================================

function extractBalancedGroup(src: string, openIdx: number): string | null {
  if (src[openIdx] !== '{') return null;
  let depth = 0;
  for (let i = openIdx; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) {
        return src.slice(openIdx + 1, i);
      }
    }
  }
  return null;
}

const DOMAIN_QUALIFIER_PREDICATE_RE =
  /(?:[<>≠≤≥∈]|\\(?:neq|ne|le|leq|leqslant|ge|geq|geqslant|lt|gt|in|notin|to|rightarrow)\b|!=|>=|<=|其中|当|where\b|for\b|(?:任意)?常数|\bconst\b)/i;

function isWhitespaceChar(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v' || ch === '\u00a0';
}

function stripTrailingLatexCommand(s: string, cmd: string): string {
  let end = s.length;
  while (end > 0 && isWhitespaceChar(s[end - 1])) end--;
  if (end >= cmd.length && s.slice(end - cmd.length, end) === cmd) {
    return s.slice(0, end - cmd.length);
  }
  return s;
}

function stripTrailingQualifierSep(s: string): string {
  let end = s.length;
  while (end > 0) {
    while (end > 0 && isWhitespaceChar(s[end - 1])) end--;
    if (end === 0) break;
    const ch = s[end - 1];
    if (
      end >= 2 &&
      s[end - 2] === '\\' &&
      (ch === ',' || ch === ';' || ch === ':' || ch === '!')
    ) {
      // Only strip as a LaTeX spacing command when preceded by an odd number of backslashes
      let bs = 0;
      let p = end - 2;
      while (p >= 0 && s[p] === '\\') {
        bs++;
        p--;
      }
      if (bs % 2 === 1) {
        end -= 2;
        continue;
      }
    }
    if (ch === ',' || ch === ';' || ch === '，' || ch === '；') {
      end--;
      continue;
    }
    if (end >= 6 && s.slice(end - 6, end) === '\\qquad') {
      end -= 6;
      continue;
    }
    if (end >= 5 && s.slice(end - 5, end) === '\\quad') {
      end -= 5;
      continue;
    }
    if (end >= 8 && s.slice(end - 8, end) === '\\enspace') {
      end -= 8;
      continue;
    }
    if (ch === '}') {
      let p = end - 2;
      while (p >= 0 && isWhitespaceChar(s[p])) p--;
      if (p >= 0 && (s[p] === ',' || s[p] === ';' || s[p] === '，' || s[p] === '；')) {
        p--;
        while (p >= 0 && isWhitespaceChar(s[p])) p--;
        if (p >= 5 && s[p] === '{') {
          const cmd = s.slice(p - 5, p);
          if (cmd === '\\text' || cmd === '\\mbox') {
            end = p - 5;
            continue;
          }
        }
      }
    }
    break;
  }
  return s.slice(0, end).trim();
}

/**
 * Linear-time O(N) scan finding the rightmost `\text{ (` / `\mbox{ (` (or `（`)
 * before `limit` that has a closing `}` strictly before `limit`.
 */
function findLastTextOpenParenGroup(
  s: string,
  limit: number
): { cmdStart: number; openParen: number; closeBrace: number } | null {
  let lastMatch: { cmdStart: number; openParen: number; closeBrace: number } | null = null;
  let cachedCloseBrace = -1;
  let i = 0;
  while (i + 6 <= limit) {
    if (
      s[i] === '\\' &&
      (s.startsWith('\\text{', i) || s.startsWith('\\mbox{', i))
    ) {
      let j = i + 6;
      while (j < limit && isWhitespaceChar(s[j])) j++;
      if (j < limit && (s[j] === '(' || s[j] === '（')) {
        if (cachedCloseBrace < j + 1) {
          cachedCloseBrace = s.indexOf('}', j + 1);
        }
        if (cachedCloseBrace === -1 || cachedCloseBrace >= limit) {
          break;
        }
        lastMatch = { cmdStart: i, openParen: j, closeBrace: cachedCloseBrace };
        i = j + 1;
        continue;
      }
      i = j;
      continue;
    }
    i++;
  }
  return lastMatch;
}

/**
 * Linear-time O(N) scan finding the first top-level qualifier separator at or after `startFrom`.
 */
function findFirstQualifierSep(
  s: string,
  startFrom: number
): { sepStart: number; sepEnd: number } | null {
  let i = startFrom;
  const n = s.length;
  while (i < n) {
    const ch = s[i];
    if (ch === ',' || ch === ';' || ch === '，' || ch === '；') {
      return { sepStart: i, sepEnd: i + 1 };
    }
    if (ch === '\\') {
      let j = i + 1;
      while (j < n && /[a-zA-Z]/.test(s[j])) j++;
      if (j === i + 1) {
        // Escaped single symbol like \, or \; or \\
        i += 2;
        continue;
      }
      const cmdLower = s.slice(i + 1, j).toLowerCase();
      if (
        (cmdLower === 'qquad' || cmdLower === 'quad' || cmdLower === 'enspace') &&
        (j === n || !/[a-zA-Z0-9_]/.test(s[j]))
      ) {
        return { sepStart: i, sepEnd: j };
      }
      if ((cmdLower === 'text' || cmdLower === 'mbox') && j < n && s[j] === '{') {
        let p = j + 1;
        while (p < n && isWhitespaceChar(s[p])) p++;
        if (p < n && (s[p] === ',' || s[p] === ';' || s[p] === '，' || s[p] === '；')) {
          let q = p + 1;
          while (q < n && isWhitespaceChar(s[q])) q++;
          if (q < n && s[q] === '}') {
            return { sepStart: i, sepEnd: q + 1 };
          }
        }
        i = p;
        continue;
      }
      i = j;
      continue;
    }
    i++;
  }
  return null;
}

function stripTrailingDomainQualifier(expr: string): string {
  let current = expr.trim();
  let iterations = 0;
  while (current && iterations++ < 16) {
    let stripped = false;
    const len = current.length;
    const closeChar = current[len - 1];

    if (closeChar === ')' || closeChar === '）') {
      const openChar = closeChar === ')' ? '(' : '（';
      let depth = 0;
      let openIdx = -1;
      for (let i = len - 1; i >= 0; i--) {
        if (current[i] === closeChar) depth++;
        else if (current[i] === openChar) {
          depth--;
          if (depth === 0) {
            openIdx = i;
            break;
          }
        }
      }
      if (openIdx > 0) {
        const rawInner = current.slice(openIdx + 1, len - 1);
        const inner = stripTrailingLatexCommand(rawInner, '\\right').trim();
        if (DOMAIN_QUALIFIER_PREDICATE_RE.test(inner)) {
          const before = stripTrailingQualifierSep(
            stripTrailingLatexCommand(current.slice(0, openIdx), '\\left')
          );
          if (before) {
            current = before;
            stripped = true;
          }
        }
      }
      if (!stripped) {
        // Mixed \text{（}...） or \text{(}...） qualifier (linear-time scan)
        const mixed = findLastTextOpenParenGroup(current, len - 1);
        if (mixed) {
          const inner = (
            current.slice(mixed.openParen + 1, mixed.closeBrace) +
            current.slice(mixed.closeBrace + 1, len - 1)
          ).trim();
          const before = stripTrailingQualifierSep(current.slice(0, mixed.cmdStart));
          if (before && DOMAIN_QUALIFIER_PREDICATE_RE.test(inner)) {
            current = before;
            stripped = true;
          }
        }
      }
    }
    if (stripped) continue;

    // \text{（...）} single-group OR \text{（}...\text{...）} split-group trailing qualifier
    if (closeChar === '}') {
      let closeParenPos = len - 2;
      while (closeParenPos >= 0 && isWhitespaceChar(current[closeParenPos])) closeParenPos--;
      if (
        closeParenPos >= 0 &&
        (current[closeParenPos] === ')' || current[closeParenPos] === '）')
      ) {
        let openBrace = closeParenPos - 1;
        while (openBrace >= 0 && current[openBrace] !== '{' && current[openBrace] !== '}') {
          openBrace--;
        }
        if (openBrace >= 5 && current[openBrace] === '{') {
          const tailCmd = current.slice(openBrace - 5, openBrace);
          if (tailCmd === '\\text' || tailCmd === '\\mbox') {
            const tailCmdStart = openBrace - 5;
            const tailRaw = current.slice(openBrace + 1, closeParenPos);
            const tailTrimmedStart = tailRaw.trimStart();

            // Single-group: \text{（...）} or \text{(...)}
            if (tailTrimmedStart.startsWith('(') || tailTrimmedStart.startsWith('（')) {
              const before = stripTrailingQualifierSep(current.slice(0, tailCmdStart));
              const inner = tailTrimmedStart.slice(1).trim();
              if (before && DOMAIN_QUALIFIER_PREDICATE_RE.test(inner)) {
                current = before;
                continue;
              }
            }

            // Split-group: \text{（}...\text{...）} (e.g. \text{（}C\text{为常数）})
            const splitHead = findLastTextOpenParenGroup(current, tailCmdStart);
            if (splitHead) {
              const before = stripTrailingQualifierSep(current.slice(0, splitHead.cmdStart));
              const inner = (
                current.slice(splitHead.openParen + 1, splitHead.closeBrace) +
                current.slice(splitHead.closeBrace + 1, tailCmdStart) +
                tailRaw
              ).trim();
              if (before && DOMAIN_QUALIFIER_PREDICATE_RE.test(inner)) {
                current = before;
                continue;
              }
            }
          }
        }
      }
    }

    // Separator-delimited trailing qualifier (tail must contain no `(` or `)`)
    const tailStartMin = Math.max(current.lastIndexOf('('), current.lastIndexOf(')')) + 1;
    const sep = findFirstQualifierSep(current, tailStartMin);
    if (sep) {
      const head = current.slice(0, sep.sepStart).trim();
      const tail = current.slice(sep.sepEnd).trim();
      const looksLikeEquationOrLimit = /(?:=|≈|\\(?:lim|approx|equiv|Rightarrow|implies)\b)/i.test(
        tail
      );
      const isValidArrowQualifier =
        !/\\(?:to|rightarrow)\b/i.test(tail) ||
        (/^(?:(?:\\(?:text|mbox)\{)?\s*(?:当|其中|as\b|for\b|where\b)|[a-zA-Z]\s*\\(?:to|rightarrow)\b)/i.test(
          tail
        ) &&
          !/\\(?:frac|sin|cos|tan|cot|sec|csc|ln|log|exp|sqrt)\b/i.test(tail));
      const isValidConstQualifier =
        !/(?:(?:任意)?常数|\bconst\b)/i.test(tail) || !/[+-]/.test(tail);
      if (
        head &&
        tail &&
        !looksLikeEquationOrLimit &&
        isValidArrowQualifier &&
        isValidConstQualifier &&
        DOMAIN_QUALIFIER_PREDICATE_RE.test(tail)
      ) {
        current = head;
        continue;
      }
    }

    break;
  }
  return current;
}

function stripTrailingPunctuation(s: string): string {
  return s
    .trim()
    .replace(/^\$\$|\$\$$/g, '')
    .replace(/^\$|\$$/g, '')
    .replace(/[。.;，,]+$/g, '')
    .trim();
}

function findLastTopLevelRelation(str: string): { start: number; end: number } | null {
  let braceDepth = 0;
  let lastRel: { start: number; end: number } | null = null;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '\\') {
      let j = i + 1;
      while (j < str.length && /[a-zA-Z]/.test(str[j])) j++;
      if (j === i + 1) {
        // Escaped single character (e.g. \{ or \})
        i++;
        continue;
      }
      const cmd = str.slice(i + 1, j);
      if (
        braceDepth === 0 &&
        (cmd === 'approx' ||
          cmd === 'equiv' ||
          cmd === 'Rightarrow' ||
          cmd === 'implies' ||
          cmd === 'to' ||
          cmd === 'rightarrow')
      ) {
        lastRel = { start: i, end: j };
      }
      i = j - 1;
      continue;
    }
    if (ch === '{') {
      braceDepth++;
    } else if (ch === '}') {
      if (braceDepth > 0) braceDepth--;
    } else if (ch === '≈' && braceDepth === 0) {
      lastRel = { start: i, end: i + 1 };
    } else if (ch === '=' && braceDepth === 0) {
      const prev = i > 0 ? str[i - 1] : '';
      if (prev === '<' || prev === '>' || prev === '!') continue;
      lastRel = { start: i, end: i + 1 };
    }
  }
  return lastRel;
}

function unwrapOuterParens(expr: string): string {
  let s = expr.trim();
  while (s.length >= 2) {
    if (s.startsWith('\\left(') && s.endsWith('\\right)')) {
      const inner = s.slice('\\left('.length, s.length - '\\right)'.length);
      let depth = 1;
      let wrapsAll = true;
      for (let i = 0; i < inner.length; i++) {
        if (inner[i] === '(') depth++;
        else if (inner[i] === ')') {
          depth--;
          if (depth === 0) {
            wrapsAll = false;
            break;
          }
        }
      }
      if (wrapsAll && depth === 1) {
        s = inner.trim();
        continue;
      }
    }
    if (s[0] === '(' && s[s.length - 1] === ')') {
      let depth = 0;
      let wrapsAll = true;
      for (let i = 0; i < s.length; i++) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')') {
          depth--;
          if (depth === 0 && i < s.length - 1) {
            wrapsAll = false;
            break;
          }
        }
      }
      if (wrapsAll && depth === 0) {
        s = s.slice(1, -1).trim();
        continue;
      }
    }
    break;
  }
  return s;
}

function astUsesVar(node: MathAstNode, varNameLower: string, depth = 0): boolean {
  if (depth > MAX_MATH_RECURSION_DEPTH) {
    return false;
  }
  switch (node.type) {
    case 'num':
    case 'const':
      return false;
    case 'var':
      return node.name.toLowerCase() === varNameLower;
    case 'unary':
    case 'fact':
      return astUsesVar(node.arg, varNameLower, depth + 1);
    case 'binary':
      return (
        astUsesVar(node.left, varNameLower, depth + 1) ||
        astUsesVar(node.right, varNameLower, depth + 1)
      );
    case 'func':
      return (
        astUsesVar(node.arg, varNameLower, depth + 1) ||
        (node.extra ? astUsesVar(node.extra, varNameLower, depth + 1) : false)
      );
  }
}

function stripConstantC(expr: string, allowVars: readonly string[]): { cleaned: string; hasC: boolean } {
  const hasLowerC = allowVars.includes('c') || allowVars.includes('C');
  if (hasLowerC) return { cleaned: expr, hasC: false };

  let cleaned = unwrapOuterParens(expr.trim());
  let hasC = false;

  // Strip leading C / \text{const} (e.g. "C + \sin x", "\text{const} + \sin x", "C - \cos x"), keeping unary '-' and stripping leading '+'
  const leadRegex =
    /^\\?(?:(?:mathrm|text|mbox)\{\s*)?(?:[Cc](?:_\{?[0-9]+\}?)?|const\.?)(?:\s*\})?\s*(?=[+-])/i;
  if (leadRegex.test(cleaned)) {
    cleaned = cleaned.replace(leadRegex, '').replace(/^\+\s*/, '').trim();
    hasC = true;
  }

  // Strip standalone mid-expression or trailing additive ±C / ±\text{const} (e.g. "-\cos x + C + 1", "\sin x + C_1", "\sin x + \text{const}")
  const additiveCRegex =
    /[+-]\s*\\?(?:(?:mathrm|text|mbox)\{\s*)?(?:[Cc](?:_\{?[0-9]+\}?)?|const\.?)(?:\s*\})?(?=\s*[+-]|\s*$)/gi;
  const afterAdditive = cleaned.replace(additiveCRegex, '').replace(/^\+\s*/, '').trim();
  if (afterAdditive !== cleaned) {
    cleaned = afterAdditive;
    hasC = true;
  }

  return {
    cleaned,
    hasC:
      hasC ||
      /[+-]\s*\\?(?:(?:mathrm|text|mbox)\{\s*)?(?:[Cc]\b|const\.?(?:\s*\}|\b))/i.test(expr),
  };
}

/**
 * Scans prose for unescaped `$$...$$` and `$...$` math segments while skipping escaped `\$`.
 */
function extractMathSegments(src: string): Array<{ expr: string; display: boolean }> {
  const segments: Array<{ expr: string; display: boolean }> = [];
  let i = 0;
  const n = src.length;

  while (i < n) {
    if (src[i] === '\\') {
      let bsEnd = i;
      while (bsEnd < n && src[bsEnd] === '\\') bsEnd++;
      if (bsEnd < n && src[bsEnd] === '$') {
        i = (bsEnd - i) % 2 === 1 ? bsEnd + 1 : bsEnd;
        continue;
      }
      i = bsEnd;
      continue;
    }

    if (src[i] === '$') {
      const isDisplay = i + 1 < n && src[i + 1] === '$';
      const delimLen = isDisplay ? 2 : 1;
      let j = i + delimLen;
      let end = -1;

      while (j < n) {
        if (src[j] === '\\') {
          j += 2;
          continue;
        }
        if (!isDisplay && src[j] === '\n') {
          break;
        }
        if (isDisplay && src[j] === '$' && j + 1 < n && src[j + 1] === '$') {
          end = j;
          break;
        }
        if (!isDisplay && src[j] === '$') {
          end = j;
          break;
        }
        j++;
      }

      if (end > i + delimLen) {
        const expr = src.slice(i + delimLen, end);
        if (expr.trim()) {
          segments.push({ expr, display: isDisplay });
        }
        i = end + delimLen;
        continue;
      }
      i += delimLen;
      continue;
    }

    i++;
  }

  return segments;
}

const STANDALONE_CONSTANT_TOKEN_RE =
  /^(?:\\(?:mathrm|text|mbox)\{\s*(?:[Cc](?:_\{?[0-9]+\}?)?|const\.?)\s*\}|[Cc](?:_\{?[0-9]+\}?)?|const\.?)$/i;

function isStandaloneConstantToken(raw: string): boolean {
  const s = unwrapOuterParens(raw.trim());
  if (!s) return false;
  return STANDALONE_CONSTANT_TOKEN_RE.test(s);
}

/**
 * Extracts the student's final candidate mathematical expression from multi-line LaTeX.
 */
export function extractCandidateAnswer(submission: string): string {
  const trimmed = submission.trim();
  if (!trimmed) return '';

  // Priority 1: last \boxed{...}
  const boxedIdx = trimmed.lastIndexOf('\\boxed{');
  if (boxedIdx !== -1) {
    const inner = extractBalancedGroup(trimmed, boxedIdx + '\\boxed'.length);
    if (inner !== null && inner.trim()) {
      const cleanedBox = stripTrailingDomainQualifier(
        stripTrailingPunctuation(stripLatexEnvironments(inner))
      );
      const rel = findLastTopLevelRelation(cleanedBox);
      if (rel && rel.end < cleanedBox.length) {
        const rhs = stripTrailingDomainQualifier(
          stripTrailingPunctuation(cleanedBox.slice(rel.end))
        );
        if (rhs) return rhs;
      }
      return cleanedBox;
    }
  }

  // Priority 2: explicit conclusion line (答： / 答案： / 结论： / \therefore)
  // Only accept a single-line match if no later math block follows it and it parses as valid math.
  const conclusionMatches = [...trimmed.matchAll(/(?:答|答案|结论|结果|故|因此|\\therefore)\s*[：:]?\s*([^\n]+)/gi)];
  if (conclusionMatches.length > 0) {
    const lastMatch = conclusionMatches[conclusionMatches.length - 1];
    const matchEnd = (lastMatch.index ?? 0) + lastMatch[0].length;
    const hasLaterMathBlock = extractMathSegments(trimmed.slice(matchEnd)).length > 0;
    if (!hasLaterMathBlock) {
      const lastLine = lastMatch[1].trim();
      // Iterate backwards over $...$ blocks so trailing prose qualifiers like `其中 $C$ 为任意常数`
      // or `($C \in \mathbb{R}$)` / `($|x| < 1$)` are skipped in favor of the actual answer expression.
      const mathBlocks = extractMathSegments(lastLine);
      const lineCandidates =
        mathBlocks.length > 0 ? mathBlocks.map((seg) => seg.expr) : [lastLine];
      for (let i = lineCandidates.length - 1; i >= 0; i--) {
        const strippedRaw = stripTrailingDomainQualifier(
          stripTrailingPunctuation(stripLatexEnvironments(lineCandidates[i]))
        );
        if (!strippedRaw) continue;
        const rel = findLastTopLevelRelation(strippedRaw);
        const rhs = rel && rel.end < strippedRaw.length ? strippedRaw.slice(rel.end) : strippedRaw;
        const cleaned = stripTrailingDomainQualifier(stripTrailingPunctuation(rhs));
        if (!cleaned || isStandaloneConstantToken(cleaned)) continue;
        const strippedC = stripConstantC(cleaned, []).cleaned;
        if (strippedC && parseLatexMathAst(strippedC)) {
          return cleaned;
        }
      }
    }
  }

  // Priority 3: scan math blocks / rows backwards, skipping trailing qualifiers and standalone constant tokens
  const allMathBlocks = extractMathSegments(trimmed).flatMap((seg) => {
    if (seg.display) {
      const cleanedBlock = seg.expr.replace(LATEX_ENV_RE, ' ').trim();
      return cleanedBlock
        .split(/\\\\(?:\[[^\]]*\])?/)
        .map((row) => row.replace(/&/g, ' ').trim())
        .filter(Boolean);
    }
    const inline = stripLatexEnvironments(seg.expr);
    return inline ? [inline] : [];
  });
  const searchPool =
    allMathBlocks.length > 0
      ? allMathBlocks
      : trimmed
          .replace(LATEX_ENV_RE, '\n')
          .split(/\\\\(?:\[[^\]]*\])?|\n/)
          .map((l) => l.replace(/&/g, ' ').trim())
          .filter(Boolean);

  if (searchPool.length > 0) {
    let fallbackRelRhs = '';
    for (let i = searchPool.length - 1; i >= 0; i--) {
      const seg = stripTrailingDomainQualifier(stripTrailingPunctuation(searchPool[i]));
      if (!seg) continue;
      const rel = findLastTopLevelRelation(seg);
      if (rel && rel.end < seg.length) {
        const rhs = stripTrailingDomainQualifier(stripTrailingPunctuation(seg.slice(rel.end)));
        if (rhs) {
          if (!fallbackRelRhs) fallbackRelRhs = rhs;
          if (!isStandaloneConstantToken(rhs)) {
            const strippedRhs = stripConstantC(rhs, []).cleaned;
            if (strippedRhs && parseLatexMathAst(strippedRhs)) {
              return rhs;
            }
          }
        }
        continue;
      }
      if (!isStandaloneConstantToken(seg)) {
        const strippedSeg = stripConstantC(seg, []).cleaned;
        if (strippedSeg && parseLatexMathAst(strippedSeg)) {
          return seg;
        }
      }
    }

    if (fallbackRelRhs) return fallbackRelRhs;

    // Priority 4: last math block or last non-empty line
    return stripTrailingDomainQualifier(stripTrailingPunctuation(searchPool[searchPool.length - 1]));
  }
  return stripTrailingDomainQualifier(stripTrailingPunctuation(stripLatexEnvironments(trimmed)));
}

function buildSamplePoints(
  vars: readonly string[],
  domain: Readonly<Record<string, readonly [number, number]>>,
  count = 12
): Array<Record<string, number>> {
  if (vars.length === 0) return [{}];
  const points: Array<Record<string, number>> = [];
  const golden = 0.6180339887498949;

  for (let i = 0; i < count; i++) {
    const pt: Record<string, number> = {};
    for (let vIdx = 0; vIdx < vars.length; vIdx++) {
      const vName = vars[vIdx];
      const [lo, hi] = domain[vName] ?? [0.5, 2.5];
      if (vName === 'n' || vName === 'k') {
        // Sample integers in [ceil(lo), floor(hi)]
        const intLo = Math.ceil(lo);
        const intHi = Math.max(intLo, Math.floor(hi));
        const span = intHi - intLo + 1;
        pt[vName] = intLo + (i % span);
      } else {
        // Low-discrepancy interior point avoiding endpoints
        const frac = ((i + 1) * golden + vIdx * 0.37123) % 1;
        const margin = 0.08;
        const t = margin + frac * (1 - 2 * margin);
        pt[vName] = lo + t * (hi - lo);
      }
    }
    points.push(pt);
  }
  return points;
}

export interface EquivalenceCheckResult {
  matched: boolean;
  parsedOk: boolean;
  constantCMissing: boolean;
  extractedCandidate: string;
}

export function checkNumericEquivalence(
  problem: DemidovichProblem,
  submission: string
): EquivalenceCheckResult | null {
  const evalSpec = problem.evalSpec;
  if (!evalSpec) return null;

  const extractedRaw = extractCandidateAnswer(submission);
  if (!extractedRaw) {
    return {
      matched: false,
      parsedOk: false,
      constantCMissing: false,
      extractedCandidate: '',
    };
  }

  const targetAst = parseLatexMathAst(problem.evalSpec.expr);
  if (!targetAst) {
    return {
      matched: false,
      parsedOk: false,
      constantCMissing: false,
      extractedCandidate: extractedRaw,
    };
  }

  let candidateExpr = unwrapOuterParens(stripTrailingDomainQualifier(extractedRaw));
  let hasC = false;
  if (problem.evalSpec.upToConstant) {
    const stripped = stripConstantC(candidateExpr, problem.evalSpec.vars);
    candidateExpr = stripTrailingDomainQualifier(stripped.cleaned);
    let hasTrailingBoxedC = false;
    const trimmedSub = submission.trim();
    const lastBoxedIdx = trimmedSub.lastIndexOf('\\boxed{');
    if (lastBoxedIdx !== -1) {
      const openIdx = lastBoxedIdx + '\\boxed'.length;
      let depth = 0;
      let closeIdx = -1;
      for (let i = openIdx; i < trimmedSub.length; i++) {
        if (trimmedSub[i] === '{') depth++;
        else if (trimmedSub[i] === '}') {
          depth--;
          if (depth === 0) {
            closeIdx = i;
            break;
          }
        }
      }
      if (closeIdx !== -1) {
        hasTrailingBoxedC = /^\s*[+-]\s*\\?(?:(?:mathrm|text|mbox)\{\s*)?[Cc](?:_\{?[0-9]+\}?)?(?:\s*\})?\b/.test(
          trimmedSub.slice(closeIdx + 1)
        );
      }
    }
    hasC = stripped.hasC || hasTrailingBoxedC;
  }

  const candAst = parseLatexMathAst(candidateExpr);
  if (!candAst) {
    return {
      matched: false,
      parsedOk: false,
      constantCMissing: Boolean(problem.evalSpec.upToConstant && !hasC),
      extractedCandidate: extractedRaw,
    };
  }

  const cInVars = problem.evalSpec.vars.some((v) => v.toLowerCase() === 'c');
  const astStillHasC = Boolean(
    problem.evalSpec.upToConstant && !cInVars && astUsesVar(candAst, 'c')
  );
  if (astStillHasC) {
    hasC = true;
  }

  const points = buildSamplePoints(problem.evalSpec.vars, problem.evalSpec.domain, 12);
  const minValid = problem.evalSpec.vars.length === 0 ? 1 : 8;

  const evaluatePass = (extraEnv?: Readonly<Record<string, number>>): boolean => {
    try {
      const diffs: number[] = [];
      const targetVals: number[] = [];
      const tVals: number[] = [];
      const cVals: number[] = [];
      let validCount = 0;

      for (const pt of points) {
        const tVal = evalMathAst(targetAst, pt);
        const cVal = evalMathAst(candAst, extraEnv ? { ...pt, ...extraEnv } : pt);
        if (Number.isNaN(tVal)) continue;
        if (!Number.isFinite(tVal)) {
          if (cVal === tVal) {
            validCount++;
            diffs.push(0);
            continue;
          }
          return false;
        }
        if (!Number.isFinite(cVal)) {
          return false;
        }
        validCount++;
        targetVals.push(Math.abs(tVal));
        tVals.push(tVal);
        cVals.push(cVal);
        diffs.push(cVal - tVal);
      }

      if (validCount < minValid) return false;

      const scale = Math.max(1, ...targetVals);
      if (evalSpec.upToConstant) {
        const meanDiff = diffs.reduce((acc, d) => acc + d, 0) / diffs.length;
        if (!Number.isFinite(meanDiff) || Math.abs(meanDiff) > 1e6 * scale) {
          return false;
        }
        const maxDev = Math.max(...diffs.map((d) => Math.abs(d - meanDiff)));
        if (!Number.isFinite(maxDev) || maxDev > 1e-4 * scale) {
          return false;
        }
        if (tVals.length > 0) {
          const maxPairDev = Math.max(
            ...tVals.map((tv, idx) => Math.abs((cVals[idx] - cVals[0]) - (tv - tVals[0])))
          );
          if (!Number.isFinite(maxPairDev) || maxPairDev > 1e-4 * scale) {
            return false;
          }
        }
        return true;
      }
      const maxErr = Math.max(...diffs.map((d) => Math.abs(d)));
      return Number.isFinite(maxErr) && maxErr <= 1e-4 * scale;
    } catch {
      return false;
    }
  };

  if (astStillHasC) {
    // Verify constant offset across all sample points at TWO distinct positive values of C
    // (accepts forms like \ln|Cx| while rejecting invalid multiplicative forms like C * \sin x)
    const matched =
      evaluatePass({ C: 1.7, c: 1.7 }) && evaluatePass({ C: 3.1, c: 3.1 });
    return {
      matched,
      parsedOk: true,
      constantCMissing: false,
      extractedCandidate: extractedRaw,
    };
  }

  const matched = evaluatePass();
  return {
    matched,
    parsedOk: true,
    constantCMissing: Boolean(problem.evalSpec.upToConstant && matched && !hasC),
    extractedCandidate: extractedRaw,
  };
}

// ============================================================================
// 5. Mode 1: Local Mathematical & Rubric Grader
// ============================================================================

function scoreToGrade(score: number): 'S' | 'A' | 'B' | 'C' | 'D' {
  if (score >= 90) return 'S';
  if (score >= 80) return 'A';
  if (score >= 70) return 'B';
  if (score >= 60) return 'C';
  return 'D';
}

function normalizeForPatternMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/\\dfrac/g, '\\frac')
    .replace(/\\tfrac/g, '\\frac')
    .replace(/\\left/g, '')
    .replace(/\\right/g, '');
}

export function gradeLocally(
  problem: DemidovichProblem,
  submission: string
): DemidovichGradeReport {
  const trimmed = submission.trim();
  const { errors: katexErrors } = renderMixedLatexToHtml(trimmed);

  // Empty submission guard
  if (!trimmed) {
    return {
      mode: 'local',
      totalScore: 0,
      grade: 'D',
      passed: false,
      verdictTitle: '尚未填写作答内容',
      summary: '请先在左侧编辑器中写出推导步骤与最终结论，再点击 AI 自动评阅。',
      breakdown: { method: 0, steps: 0, answer: 0, latex: 0 },
      finalAnswerMatched: problem.evalSpec ? false : null,
      stepResults: problem.keySteps.map((s) => ({
        label: s.label,
        hit: false,
        tip: '尚未体现该关键步骤',
      })),
      suggestions: ['可点击上方“插入标准答题模板”快速开始作答。'],
      aiNote: '本地符号数值引擎（免费免配置）',
    };
  }

  // 1. Step rubric evaluation
  const compactSubmission = normalizeForPatternMatch(trimmed);
  const lowerSubmission = trimmed.toLowerCase();
  let weightedHit = 0;
  let totalWeight = 0;

  const stepResults: DemidovichStepResult[] = problem.keySteps.map((step) => {
    totalWeight += step.weight;
    const hit = step.patterns.some((pat) => {
      const normPat = normalizeForPatternMatch(pat);
      return compactSubmission.includes(normPat) || lowerSubmission.includes(pat.toLowerCase());
    });
    if (hit) weightedHit += step.weight;
    return {
      label: step.label,
      hit,
      tip: hit ? '步骤关键要点已准确体现' : `建议补充：${step.label}`,
    };
  });

  const stepRatio = totalWeight > 0 ? weightedHit / totalWeight : 0;

  // 2. Final answer symbolic-numeric check (if evalSpec exists)
  const equiv = checkNumericEquivalence(problem, trimmed);
  const finalAnswerMatched = equiv ? equiv.matched : null;
  const constantCMissing = equiv ? equiv.constantCMissing : false;

  // 3. Compute 4-dimension scores
  // LaTeX quality (0..10)
  const hasMathSyntax = /\$|\\[a-zA-Z]+|[=^/]/.test(trimmed);
  let latexScore = 10;
  if (katexErrors.length > 0) {
    latexScore = Math.max(2, 10 - katexErrors.length * 3);
  } else if (!hasMathSyntax) {
    latexScore = 6;
  }

  let methodScore = 0;
  let stepsScore = 0;
  let answerScore = 0;

  const lineCount = trimmed.split('\n').filter((l) => l.trim().length > 0).length;
  const hasRichDerivation = trimmed.length >= 36 || lineCount >= 2;

  if (problem.evalSpec) {
    // Computational problem
    if (finalAnswerMatched) {
      answerScore = constantCMissing ? 30 : 35; // -5 penalty if +C omitted on indefinite integral
      // Even if concise, a verified answer implies valid method
      methodScore = Math.round(Math.max(17, 25 * Math.min(1, stepRatio + (hasRichDerivation ? 0.25 : 0.1))));
      stepsScore = Math.round(Math.max(16, 30 * Math.min(1, stepRatio + (hasRichDerivation ? 0.15 : 0))));
      if (stepRatio >= 0.95) {
        methodScore = 25;
        stepsScore = 30;
      }
    } else {
      answerScore = equiv?.parsedOk ? 6 : 3;
      methodScore = Math.round(25 * stepRatio * 0.85);
      stepsScore = Math.round(30 * stepRatio * 0.85);
    }
  } else {
    // Proof / Mixed analytical problem (rubric-driven)
    const lengthBonus = trimmed.length >= 60 ? 1 : trimmed.length >= 30 ? 0.8 : 0.5;
    methodScore = Math.round(25 * Math.min(1, stepRatio * 1.05));
    stepsScore = Math.round(30 * stepRatio * lengthBonus);
    // Conclusion score depends on hitting the concluding step & sufficient rigor
    const lastStepHit = stepResults.length > 0 ? stepResults[stepResults.length - 1].hit : false;
    answerScore = Math.round(35 * (stepRatio * 0.7 + (lastStepHit ? 0.3 : 0)));
  }

  const totalScore = Math.max(
    0,
    Math.min(100, methodScore + stepsScore + answerScore + latexScore)
  );
  const grade = scoreToGrade(totalScore);
  const passed = totalScore >= 60;

  // 4. Construct verdict & suggestions
  const suggestions: string[] = [];
  if (constantCMissing) {
    suggestions.push('不定积分结果已通过数值等价校验，但遗漏了任意常数 $+ C$，扣 5 分，记得随手补上哦！');
  }
  if (finalAnswerMatched === false) {
    if (equiv && !equiv.parsedOk) {
      suggestions.push(
        `未能从作答末尾解析出可校验的数学表达式（提取片段：“${equiv.extractedCandidate || '空'}”），建议使用 \\boxed{...} 标出最终结果。`
      );
    } else {
      suggestions.push('最终结论在 12 个测试采样点上与标准解存在偏差，请复查符号、系数或边界代入。');
    }
  }
  for (const sr of stepResults) {
    if (!sr.hit) {
      suggestions.push(sr.tip);
    }
  }
  if (katexErrors.length > 0) {
    suggestions.push(`检测到 ${katexErrors.length} 处 KaTeX 公式语法问题：${katexErrors[0]}`);
  }
  if (suggestions.length === 0) {
    suggestions.push('思路严谨、步骤完整且 LaTeX 排版赏心悦目，可以挑战下一题啦！');
  }

  let verdictTitle = '继续加油，再推一步！';
  let summary = '部分关键步骤或最终结果尚未对齐，请对照下方得分细则与提示进行订正。';
  if (totalScore >= 92) {
    verdictTitle = '完美满分级别 · 数学分析大师！';
    summary = '核心方法准确、推导逻辑闭环、最终结论与标准解完全等价，LaTeX 排版规范清晰。';
  } else if (totalScore >= 80) {
    verdictTitle = '优秀通关 · 推导扎实！';
    summary = constantCMissing
      ? '核心推导与原函数完全正确，仅在不定积分任意常数 +C 上略有疏漏。'
      : '核心结论正确且思路清晰，补充少量过渡说明即可冲击 S 级满分。';
  } else if (totalScore >= 60) {
    verdictTitle = '合格通过 · 仍有精进空间';
    summary = '已掌握本题主体解法，建议完善中间推导细节或对照标准解析优化表达。';
  }

  return {
    mode: 'local',
    totalScore,
    grade,
    passed,
    verdictTitle,
    summary,
    breakdown: {
      method: methodScore,
      steps: stepsScore,
      answer: answerScore,
      latex: latexScore,
    },
    finalAnswerMatched,
    extractedCandidate: equiv?.extractedCandidate,
    constantCMissing,
    stepResults,
    suggestions,
    aiNote: '本地符号数值引擎（12点域采样等价检验 · 免费免配置）',
  };
}

// ============================================================================
// 6. Mode 2: External LLM AI Deep Grader (OpenAI-Compatible & Gemini REST)
// ============================================================================

function buildAiGradingPrompt(
  problem: DemidovichProblem,
  submission: string,
  localBaseline: DemidovichGradeReport
): string {
  const stepList = problem.keySteps.map((s, idx) => `${idx + 1}. ${s.label}`).join('\n');
  const equivNote =
    localBaseline.finalAnswerMatched === null
      ? '本题为证明/分析判别题，请重点审查逻辑严密性与定理条件验证。'
      : localBaseline.finalAnswerMatched
        ? `本地12点数值符号校验结果：通过等价检验${localBaseline.constantCMissing ? '（但遗漏了不定积分常数 +C）' : ''}。`
        : `本地12点数值符号校验结果：未通过（提取候选表达式为：${localBaseline.extractedCandidate || '未识别'}），请人工复核是否仅为书写形式差异或确实计算错误。`;

  return `你是一位严谨而温和的大学数学分析教授，正在批改学生在《吉米多维奇数学分析习题集》中的 LaTeX 作答。
请严格返回**纯 JSON 对象**（不要添加任何 Markdown 代码块或多余文字），字段定义如下：
{
  "totalScore": 0到100之间的整数,
  "grade": "S" | "A" | "B" | "C" | "D",
  "verdictTitle": "简短中文评语标题（8~18字）",
  "summary": "2~3句中文综合点评",
  "breakdown": { "method": 0..25, "steps": 0..30, "answer": 0..35, "latex": 0..10 },
  "finalAnswerMatched": true | false | null,
  "constantCMissing": true | false,
  "stepResults": [{ "label": "步骤名称", "hit": true/false, "tip": "简短点评" }],
  "suggestions": ["具体改进建议1", "具体改进建议2"]
}

【题目】${problem.number} ${problem.title}
${problem.statementLatex}

【标准答案】${problem.answerLatex}

【标准解析】
${problem.solutionLatex}

【核心得分点】
${stepList}

【本地符号校验参考】
${equivNote}

【学生 LaTeX 作答】
${submission}`;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function sanitizeAiReport(
  rawObj: Record<string, unknown>,
  localBaseline: DemidovichGradeReport,
  providerLabel: string,
  model: string
): DemidovichGradeReport {
  const bdRaw =
    rawObj.breakdown && typeof rawObj.breakdown === 'object'
      ? (rawObj.breakdown as Record<string, unknown>)
      : {};
  const method = clampInt(bdRaw.method, 0, 25, localBaseline.breakdown.method);
  const steps = clampInt(bdRaw.steps, 0, 30, localBaseline.breakdown.steps);
  const answer = clampInt(bdRaw.answer, 0, 35, localBaseline.breakdown.answer);
  const latex = clampInt(bdRaw.latex, 0, 10, localBaseline.breakdown.latex);
  const totalScore = clampInt(
    rawObj.totalScore,
    0,
    100,
    Math.min(100, method + steps + answer + latex)
  );

  const rawSteps = Array.isArray(rawObj.stepResults) ? rawObj.stepResults : [];
  const stepResults: DemidovichStepResult[] =
    rawSteps.length > 0
      ? rawSteps.slice(0, 8).map((item, idx) => {
          const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          return {
            label:
              typeof rec.label === 'string' && rec.label.trim()
                ? rec.label.trim()
                : localBaseline.stepResults[idx]?.label ?? `关键步骤 ${idx + 1}`,
            hit: typeof rec.hit === 'boolean' ? rec.hit : (localBaseline.stepResults[idx]?.hit ?? false),
            tip: typeof rec.tip === 'string' ? rec.tip.trim() : '',
          };
        })
      : localBaseline.stepResults;

  const rawSugs = Array.isArray(rawObj.suggestions) ? rawObj.suggestions : [];
  const suggestions = rawSugs
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .slice(0, 5);

  const finalAnswerMatched =
    typeof rawObj.finalAnswerMatched === 'boolean' || rawObj.finalAnswerMatched === null
      ? rawObj.finalAnswerMatched
      : localBaseline.finalAnswerMatched;

  return {
    mode: 'ai',
    totalScore,
    grade: scoreToGrade(totalScore),
    passed: totalScore >= 60,
    verdictTitle:
      typeof rawObj.verdictTitle === 'string' && rawObj.verdictTitle.trim()
        ? rawObj.verdictTitle.trim()
        : localBaseline.verdictTitle,
    summary:
      typeof rawObj.summary === 'string' && rawObj.summary.trim()
        ? rawObj.summary.trim()
        : localBaseline.summary,
    breakdown: { method, steps, answer, latex },
    finalAnswerMatched,
    extractedCandidate: localBaseline.extractedCandidate,
    constantCMissing:
      typeof rawObj.constantCMissing === 'boolean'
        ? rawObj.constantCMissing
        : localBaseline.constantCMissing,
    stepResults,
    suggestions: suggestions.length > 0 ? suggestions : localBaseline.suggestions,
    aiNote: `大模型 AI 深度评阅（${providerLabel} · ${model}）`,
  };
}

/**
 * Primary grading entry point: runs Local Mode directly or calls external LLM API
 * with automatic graceful fallback to Local Mode on missing key / network / parse errors.
 */
export async function gradeDemidovichSubmission(
  problem: DemidovichProblem,
  submission: string,
  config: AiGraderConfig,
  signal?: AbortSignal
): Promise<DemidovichGradeReport> {
  if (signal?.aborted) {
    const abortErr = new Error('Operation aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const localReport = gradeLocally(problem, submission);

  if (!submission.trim() || config.mode !== 'ai') {
    return localReport;
  }

  const apiKey = config.apiKey.trim();
  if (!apiKey) {
    return {
      ...localReport,
      aiNote: '未配置外部 AI API Key，已自动回退至本地符号数值引擎评阅',
    };
  }

  const prompt = buildAiGradingPrompt(problem, submission, localReport);
  const preset = Object.prototype.hasOwnProperty.call(AI_PROVIDER_PRESETS, config.provider)
    ? AI_PROVIDER_PRESETS[config.provider]
    : AI_PROVIDER_PRESETS.deepseek;
  const rawBaseUrl = config.baseUrl.trim() || preset.baseUrl;
  const baseUrl = validateAiBaseUrl(rawBaseUrl);
  if (!baseUrl) {
    return {
      ...localReport,
      aiNote:
        'API Base URL 不合法或协议不安全（仅允许 HTTPS，或本机 localhost / 127.0.0.1 / [::1] 的 HTTP），已自动回退至本地符号数值引擎评阅',
    };
  }
  const model = config.model.trim() || preset.model;

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 22000);
  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    let rawText = '';

    if (config.provider === 'gemini') {
      const url = `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    } else {
      const url = `${baseUrl}/chat/completions`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            {
              role: 'system',
              content:
                '你是严谨的大学数学分析教授，只返回合法 JSON 对象评阅报告，禁止附加多余文本。',
            },
            { role: 'user', content: prompt },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = data.choices?.[0]?.message?.content ?? '';
    }

    const parsedObj = extractJsonObject(rawText);
    if (!parsedObj) {
      throw new Error('模型未返回有效 JSON');
    }

    return sanitizeAiReport(parsedObj, localReport, preset.label, model);
  } catch (err) {
    if (signal?.aborted) {
      const abortErr = new Error('Operation aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    const reason =
      timedOut || (err instanceof Error && err.name === 'AbortError')
        ? '请求超时'
        : err instanceof Error
          ? err.message
          : '网络异常';
    return {
      ...localReport,
      aiNote: `外部 AI 请求失败（${reason}），已自动回退至本地符号数值引擎评阅`,
    };
  } finally {
    globalThis.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}
