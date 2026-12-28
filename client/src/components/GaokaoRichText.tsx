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

type RichToken =
  | { kind: 'html'; html: string }
  | { kind: 'boldMarker' };

/**
 * Safely render mixed Chinese prose + inline `$...$` / display `$$...$$` KaTeX formulas
 * + paired `**bold**` emphasis outside math blocks.
 * All non-math text is strictly HTML-escaped; KaTeX errors gracefully fall back to escaped code.
 */
function renderMixedMathToHtml(text: string): string {
  if (!text) return '';
  if (!text.includes('$') && !text.includes('**')) {
    return escapeHtml(text).replace(/\n/g, '<br />');
  }

  const tokens: RichToken[] = [];
  let textBuf = '';
  const flushTextBuf = () => {
    if (textBuf.length > 0) {
      tokens.push({ kind: 'html', html: textBuf });
      textBuf = '';
    }
  };

  let i = 0;
  const n = text.length;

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
          textBuf += '\\'.repeat(literalBs);
        }
        if (bsCount % 2 === 1) {
          textBuf += '$';
          i = bsEnd + 1;
        } else {
          i = bsEnd;
        }
        continue;
      }
    }

    if (text[i] === '$') {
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
          flushTextBuf();
          try {
            tokens.push({
              kind: 'html',
              html: katex.renderToString(expr, {
                displayMode: isDisplay,
                throwOnError: false,
                strict: false,
                trust: false,
              }),
            });
          } catch {
            tokens.push({ kind: 'html', html: `<code>${escapeHtml(expr)}</code>` });
          }
          i = found + delimLen;
          continue;
        }
      }
    }

    if (text[i] === '*' && i + 1 < n && text[i + 1] === '*') {
      flushTextBuf();
      tokens.push({ kind: 'boldMarker' });
      i += 2;
      continue;
    }

    const ch = text[i];
    if (ch === '\n') {
      textBuf += '<br />';
    } else if (ch === '&') {
      textBuf += '&amp;';
    } else if (ch === '<') {
      textBuf += '&lt;';
    } else if (ch === '>') {
      textBuf += '&gt;';
    } else if (ch === '"') {
      textBuf += '&quot;';
    } else if (ch === "'") {
      textBuf += '&#39;';
    } else {
      textBuf += ch;
    }
    i++;
  }
  flushTextBuf();

  // Pair every complete open/close `**` outside math blocks; leave any trailing unpaired `**` literal.
  const markerIndices: number[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    if (tokens[idx].kind === 'boldMarker') {
      markerIndices.push(idx);
    }
  }
  const pairedTotal = markerIndices.length - (markerIndices.length % 2);
  const markerTag = new Map<number, string>();
  for (let k = 0; k < pairedTotal; k += 2) {
    markerTag.set(markerIndices[k], '<strong class="font-bold text-inherit">');
    markerTag.set(markerIndices[k + 1], '</strong>');
  }

  let out = '';
  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];
    if (tok.kind === 'html') {
      out += tok.html;
    } else {
      out += markerTag.get(idx) ?? '**';
    }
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
