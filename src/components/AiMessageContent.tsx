import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

/** Converts common LaTeX tokens into crisp readable Unicode engineering math (XSS-safe plain text). */
export function formatLatexToReadable(tex: string): string {
  let s = tex.trim();
  // Replace \frac{a}{b} iteratively for simple nested/flat fractions
  for (let i = 0; i < 4; i++) {
    const next = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1) / ($2)');
    if (next === s) break;
    s = next;
  }
  s = s.replace(/\\sqrt\{([^{}]+)\}/g, '√($1)');
  s = s.replace(/\\text\{([^{}]+)\}/g, '$1');
  s = s.replace(/\\mathrm\{([^{}]+)\}/g, '$1');
  const map: Array<[RegExp, string]> = [
    [/\\Omega/g, 'Ω'],
    [/\\omega/g, 'ω'],
    [/\\mu/g, 'µ'],
    [/\\tau/g, 'τ'],
    [/\\pi/g, 'π'],
    [/\\beta/g, 'β'],
    [/\\alpha/g, 'α'],
    [/\\Delta/g, 'Δ'],
    [/\\Sigma/g, 'Σ'],
    [/\\theta/g, 'θ'],
    [/\\times/g, '×'],
    [/\\cdot/g, '·'],
    [/\\approx/g, '≈'],
    [/\\leq|\\le/g, '≤'],
    [/\\geq|\\ge/g, '≥'],
    [/\\neq|\\ne/g, '≠'],
    [/\\pm/g, '±'],
    [/\\rightarrow|\\to/g, '→'],
    [/\\leftarrow/g, '←'],
    [/\\Rightarrow/g, '⇒'],
    [/\\infty/g, '∞'],
    [/\\degree|\^\\circ/g, '°'],
    [/\\%/g, '%'],
    [/\\left|\\right/g, ''],
    [/\\,/g, ' '],
    [/\\;/g, ' '],
    [/\\!/g, ''],
  ];
  for (const [re, rep] of map) s = s.replace(re, rep);
  // Clean remaining braces around simple subscripts/superscripts like R_{1} -> R₁ or V_{out} -> V_out
  s = s.replace(/\^\{2\}/g, '²').replace(/\^2\b/g, '²');
  s = s.replace(/\^\{3\}/g, '³').replace(/\^3\b/g, '³');
  s = s.replace(/\{([^{}]+)\}/g, '$1');
  return s;
}

const CodeBlock: React.FC<{ code: string; lang: string }> = ({ code, lang }) => {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    try {
      void navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div dir="ltr" className="my-2 rounded-md border border-[#1c2b47] bg-[#060b14] overflow-hidden">
      <div className="flex items-center justify-between px-2.5 py-1 border-b border-[#1c2b47] bg-[#0a1220] text-[10px] font-mono text-slate-400">
        <span>{lang || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy code"
          className="inline-flex items-center gap-1 text-slate-400 hover:text-cyan-300 transition-colors"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-2.5 text-[11px] font-mono leading-relaxed text-cyan-100 overflow-x-auto lab-scroll">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function renderInlineTokens(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Match inline math ($...$), inline code (`...`), bold (**...**), or italic (*...*)
  const tokenRe = /(\$[^$\n]+\$|`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const raw = match[0];
    const key = `${keyPrefix}_${idx++}`;
    if (raw.startsWith('$') && raw.endsWith('$')) {
      nodes.push(
        <span
          key={key}
          dir="ltr"
          className="inline-block px-1.5 py-0.5 mx-0.5 rounded bg-[#0c1a2e] border border-cyan-500/25 font-mono text-[11px] text-cyan-200"
        >
          {formatLatexToReadable(raw.slice(1, -1))}
        </span>
      );
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          dir="ltr"
          className="px-1 py-0.5 rounded bg-[#0b1322] border border-[#1c2b47] font-mono text-[11px] text-emerald-200"
        >
          {raw.slice(1, -1)}
        </code>
      );
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-slate-50">
          {raw.slice(2, -2)}
        </strong>
      );
    } else if (raw.startsWith('*') && raw.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic text-slate-200">
          {raw.slice(1, -1)}
        </em>
      );
    }
    lastIdx = tokenRe.lastIndex;
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }
  return nodes;
}

function renderProseBlock(block: string, blockKey: string): React.ReactNode {
  const lines = block.split('\n');
  const elements: React.ReactNode[] = [];
  let listItems: Array<{ ordered: boolean; text: string }> = [];
  let listIdx = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const Tag = isOrdered ? 'ol' : 'ul';
    elements.push(
      <Tag
        key={`${blockKey}_l_${listIdx++}`}
        className={`my-1.5 space-y-1 ps-5 ${isOrdered ? 'list-decimal' : 'list-disc'} text-[12px] leading-relaxed text-slate-200`}
      >
        {listItems.map((it, i) => (
          <li key={i}>{renderInlineTokens(it.text, `${blockKey}_li_${listIdx}_${i}`)}</li>
        ))}
      </Tag>
    );
    listItems = [];
  };

  lines.forEach((rawLine, lineIdx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      return;
    }
    const ulMatch = /^[-*•]\s+(.*)$/.exec(line);
    const olMatch = /^(\d+)[.)]\s+(.*)$/.exec(line);
    const headingMatch = /^(#{1,3})\s+(.*)$/.exec(line);

    if (ulMatch) {
      listItems.push({ ordered: false, text: ulMatch[1] });
    } else if (olMatch) {
      listItems.push({ ordered: true, text: olMatch[2] });
    } else if (headingMatch) {
      flushList();
      const level = headingMatch[1].length;
      elements.push(
        <div
          key={`${blockKey}_h_${lineIdx}`}
          className={`${level === 1 ? 'text-[13px]' : 'text-[12px]'} font-semibold text-cyan-200 mt-2.5 mb-1`}
        >
          {renderInlineTokens(headingMatch[2], `${blockKey}_ht_${lineIdx}`)}
        </div>
      );
    } else {
      flushList();
      elements.push(
        <p key={`${blockKey}_p_${lineIdx}`} className="text-[12px] leading-relaxed text-slate-200 my-1">
          {renderInlineTokens(line, `${blockKey}_pt_${lineIdx}`)}
        </p>
      );
    }
  });
  flushList();

  return <React.Fragment key={blockKey}>{elements}</React.Fragment>;
}

/**
 * Safely renders AI Markdown responses including fenced code blocks and $$...$$ / $...$ math equations
 * using pure React elements (no raw HTML injection).
 */
export const AiMessageContent: React.FC<{ content: string }> = ({ content }) => {
  // Split out fenced code blocks and display math blocks ($$...$$)
  const parts: Array<{ kind: 'code' | 'math' | 'prose'; text: string; lang?: string }> = [];
  const blockRe = /```(\w*)\n([\s\S]*?)```|\$\$([\s\S]*?)\$\$/g;
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = blockRe.exec(content)) !== null) {
    if (m.index > last) {
      parts.push({ kind: 'prose', text: content.slice(last, m.index) });
    }
    if (m[2] !== undefined) {
      parts.push({ kind: 'code', lang: m[1] || '', text: m[2].replace(/\n$/, '') });
    } else if (m[3] !== undefined) {
      parts.push({ kind: 'math', text: m[3] });
    }
    last = blockRe.lastIndex;
  }
  if (last < content.length) {
    parts.push({ kind: 'prose', text: content.slice(last) });
  }

  return (
    <div dir="auto" className="space-y-1 break-words">
      {parts.map((part, idx) => {
        if (part.kind === 'code') {
          return <CodeBlock key={idx} code={part.text} lang={part.lang ?? ''} />;
        }
        if (part.kind === 'math') {
          return (
            <div
              key={idx}
              dir="ltr"
              className="my-2 px-3 py-2 rounded-md border border-cyan-500/30 bg-[#091426] font-mono text-[12px] text-cyan-200 text-center overflow-x-auto lab-scroll"
            >
              {formatLatexToReadable(part.text)}
            </div>
          );
        }
        return renderProseBlock(part.text, `b_${idx}`);
      })}
    </div>
  );
};
