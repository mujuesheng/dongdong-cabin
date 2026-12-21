import { memo, useMemo } from 'react';
import katex from 'katex';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Safely render mixed Chinese prose + inline `$...$` / display `$$...$$` KaTeX formulas.
 * All non-math text is strictly HTML-escaped; KaTeX errors gracefully fall back to escaped code.
 */
function renderMixedMathToHtml(text: string): string {
  if (!text) return '';
  if (!text.includes('$')) {
    return escapeHtml(text).replace(/\n/g, '<br />');
  }

  let out = '';
  let i = 0;
  const n = text.length;

  while (i < n) {
    if (text[i] === '$' && (i === 0 || text[i - 1] !== '\\')) {
      const isDisplay = i + 1 < n && text[i + 1] === '$';
      const delimLen = isDisplay ? 2 : 1;
      let j = i + delimLen;
      let found = -1;

      while (j < n) {
        if (text[j] === '\\') {
          j += 2;
          continue;
        }
        if (!isDisplay && text[j] === '\n') {
          break;
        }
        if (isDisplay && text[j] === '$' && j + 1 < n && text[j + 1] === '$') {
          found = j;
          break;
        }
        if (!isDisplay && text[j] === '$') {
          found = j;
          break;
        }
        j++;
      }

      if (found > i + delimLen) {
        const expr = text.slice(i + delimLen, found).trim();
        if (expr.length > 0) {
          try {
            out += katex.renderToString(expr, {
              displayMode: isDisplay,
              throwOnError: false,
              strict: false,
              trust: false,
            });
          } catch {
            out += `<code>${escapeHtml(expr)}</code>`;
          }
          i = found + delimLen;
          continue;
        }
      }
    }

    const ch = text[i];
    if (ch === '\n') {
      out += '<br />';
    } else if (ch === '&') {
      out += '&amp;';
    } else if (ch === '<') {
      out += '&lt;';
    } else if (ch === '>') {
      out += '&gt;';
    } else if (ch === '"') {
      out += '&quot;';
    } else if (ch === "'") {
      out += '&#39;';
    } else {
      out += ch;
    }
    i++;
  }

  return out;
}

export const GaokaoRichText = memo(function GaokaoRichText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const html = useMemo(() => renderMixedMathToHtml(text), [text]);
  return (
    <span
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});
