import React from 'react';

function renderInline(text: string, baseKey: number): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const re = /(\*\*(.+?)\*\*|\*(.+?)\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = baseKey * 1000;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[2] !== undefined) parts.push(<strong key={key++}>{m[2]}</strong>);
    else if (m[3] !== undefined) parts.push(<em key={key++}>{m[3]}</em>);
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

type LineType = 'blank' | 'bullet' | 'ordered' | 'text';

function classifyLine(line: string): LineType {
  if (line.trim() === '') return 'blank';
  if (/^[\*\-]\s+/.test(line.trim())) return 'bullet';
  if (/^\d+\.\s+/.test(line.trim())) return 'ordered';
  return 'text';
}

export function SimpleMarkdown({ text, className }: { text: string; className?: string }) {
  const lines = text.split('\n');

  type Segment =
    | { type: 'bullet'; items: string[] }
    | { type: 'ordered'; items: string[] }
    | { type: 'para'; lines: string[] };

  const segments: Segment[] = [];

  for (const line of lines) {
    const kind = classifyLine(line);
    const last = segments[segments.length - 1];

    if (kind === 'blank') {
      // end current paragraph on blank line
      if (last?.type === 'para') segments.push({ type: 'para', lines: [] });
      continue;
    }

    if (kind === 'bullet') {
      const content = line.trim().replace(/^[\*\-]\s+/, '');
      if (last?.type === 'bullet') last.items.push(content);
      else segments.push({ type: 'bullet', items: [content] });
      continue;
    }

    if (kind === 'ordered') {
      const content = line.trim().replace(/^\d+\.\s+/, '');
      if (last?.type === 'ordered') last.items.push(content);
      else segments.push({ type: 'ordered', items: [content] });
      continue;
    }

    // plain text line
    if (last?.type === 'para' && last.lines.length > 0) {
      last.lines.push(line);
    } else {
      segments.push({ type: 'para', lines: [line] });
    }
  }

  const nodes = segments.flatMap((seg, i) => {
    if (seg.type === 'bullet') {
      return (
        <ul key={i} className="list-disc list-outside pl-4 space-y-0.5 my-1">
          {seg.items.map((item, j) => (
            <li key={j} className="leading-snug">{renderInline(item, i * 100 + j)}</li>
          ))}
        </ul>
      );
    }
    if (seg.type === 'ordered') {
      return (
        <ol key={i} className="list-decimal list-outside pl-4 space-y-0.5 my-1">
          {seg.items.map((item, j) => (
            <li key={j} className="leading-snug">{renderInline(item, i * 100 + j)}</li>
          ))}
        </ol>
      );
    }
    // para
    const nonEmpty = seg.lines.filter((l) => l.trim() !== '');
    if (nonEmpty.length === 0) return null;
    return (
      <p key={i} className="leading-snug my-1 first:mt-0 last:mb-0">
        {nonEmpty.flatMap((l, j) => [
          ...renderInline(l, i * 100 + j),
          j < nonEmpty.length - 1 ? <br key={`br-${i}-${j}`} /> : null,
        ])}
      </p>
    );
  }).filter(Boolean);

  return <div className={className}>{nodes}</div>;
}
