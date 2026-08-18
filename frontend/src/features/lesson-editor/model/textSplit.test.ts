import { describe, expect, it } from 'vitest';
import { selectionSegments } from './textSelection';
import { splitTextBlockAtSelection } from './textSplit';

function container(html: string): HTMLElement {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
}

function findText(el: HTMLElement, marker: string): Text {
  const visit = (node: Node): Text | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      if ((node as Text).data.indexOf(marker) >= 0) return node as Text;
      return null;
    }
    for (const child of Array.from(node.childNodes)) {
      const found = visit(child);
      if (found) return found;
    }
    return null;
  };
  const found = visit(el);
  if (!found) throw new Error(`marker "${marker}" not found`);
  return found;
}

function makeRange(
  el: HTMLElement,
  startAt: { marker: string; offset?: number },
  endAt: { marker: string; offset?: number },
): Range {
  const start = findText(el, startAt.marker);
  const end = findText(el, endAt.marker);
  const range = document.createRange();
  range.setStart(start, start.data.indexOf(startAt.marker) + (startAt.offset ?? 0));
  range.setEnd(end, end.data.indexOf(endAt.marker) + (endAt.offset ?? 0));
  return range;
}

function paragraphRange(el: HTMLElement, marker: string): Range {
  const node = findText(el, marker);
  let p = node.parentElement;
  while (p != null && p.tagName.toLowerCase() !== 'p') p = p.parentElement;
  if (p == null) throw new Error(`marker "${marker}" has no <p> ancestor`);
  const range = document.createRange();
  range.setStart(p, 0);
  range.setEnd(p, p.childNodes.length);
  return range;
}

function textNodeSegment(el: HTMLElement, marker: string): Text {
  return findText(el, marker);
}

describe('selectionSegments — Range with element (<p>) boundaries', () => {
  it('CASE A: whole paragraph P→P range covers the single text node fully', () => {
    const root = container('<p>10+14</p>');
    const segments = selectionSegments(paragraphRange(root, '10+14'));
    expect(segments).toHaveLength(1);
    expect(segments[0].node.data).toBe('10+14');
    expect(segments[0].start).toBe(0);
    expect(segments[0].end).toBe(5);
  });

  it('CASE B: P→P range on the middle paragraph covers only its text node', () => {
    const root = container('<p>Реши:</p><p>10+14</p><p>Ответ: 24</p>');
    const segments = selectionSegments(paragraphRange(root, '10+14'));
    expect(segments).toHaveLength(1);
    expect(segments[0].node.data).toBe('10+14');
    expect(segments[0].start).toBe(0);
    expect(segments[0].end).toBe(5);
  });

  it('CASE E: P→P range on the first paragraph never leaks into the second', () => {
    const root = container('<p>10+14</p><p>5+5</p>');
    const segments = selectionSegments(paragraphRange(root, '10+14'));
    expect(segments).toHaveLength(1);
    expect(segments[0].node.data).toBe('10+14');
  });

  it('CASE C: P→P range over inline wrappers covers every text node in order', () => {
    const root = container('<p><strong>10</strong>+<em>14</em></p>');
    const segments = selectionSegments(paragraphRange(root, '10'));
    expect(segments.map((segment) => segment.node.data)).toEqual(['10', '+', '14']);
    expect(segments.every((segment) => segment.start === 0)).toBe(true);
    expect(segments.map((segment) => segment.end)).toEqual([2, 1, 2]);
  });

  it('collapsed P→P range on an empty paragraph yields no segments', () => {
    const root = container('<p></p>');
    const p = root.firstElementChild as HTMLElement;
    const range = document.createRange();
    range.setStart(p, 0);
    range.setEnd(p, 0);
    expect(selectionSegments(range)).toEqual([]);
  });
});

describe('splitTextBlockAtSelection — paragraph mode (caret Range over <p>)', () => {
  it('CASE A: single paragraph converts whole — before/after empty', () => {
    const root = container('<p>10+14</p>');
    const split = splitTextBlockAtSelection(root, paragraphRange(root, '10+14'));
    expect(split).not.toBeNull();
    expect(split?.selectedText).toBe('10+14');
    expect(split?.before).toEqual([]);
    expect(split?.after).toEqual([]);
    expect(split?.selected).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: '10+14' }] },
    ]);
  });

  it('CASE B: caret paragraph keeps sibling paragraphs verbatim in before/after', () => {
    const root = container('<p>Реши:</p><p>10+14</p><p>Ответ: 24</p>');
    const split = splitTextBlockAtSelection(root, paragraphRange(root, '10+14'));
    expect(split?.selectedText).toBe('10+14');
    expect(split?.before).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: 'Реши:' }] },
    ]);
    expect(split?.after).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: 'Ответ: 24' }] },
    ]);
    expect(split?.selected).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: '10+14' }] },
    ]);
  });

  it('CASE C: inline marks survive the split in the selected part', () => {
    const root = container('<p><strong>10</strong>+<em>14</em></p>');
    const split = splitTextBlockAtSelection(root, paragraphRange(root, '10'));
    expect(split?.selectedText).toBe('10+14');
    expect(split?.before).toEqual([]);
    expect(split?.after).toEqual([]);
    expect(split?.selected).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: '10', marks: ['bold'] },
          { type: 'text', text: '+' },
          { type: 'text', text: '14', marks: ['italic'] },
        ],
      },
    ]);
  });

  it('CASE D: a trailing <br> is dropped from before/after (no duplication)', () => {
    const root = container('<p>10+14<br></p>');
    const split = splitTextBlockAtSelection(root, paragraphRange(root, '10+14'));
    expect(split?.selectedText).toBe('10+14');
    expect(split?.before).toEqual([]);
    expect(split?.after).toEqual([]);
    expect(split?.selected).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: '10+14' }] },
    ]);
  });

  it('CASE E: a following paragraph stays in after, never in selected', () => {
    const root = container('<p>10+14</p><p>5+5</p>');
    const split = splitTextBlockAtSelection(root, paragraphRange(root, '10+14'));
    expect(split?.selectedText).toBe('10+14');
    expect(split?.before).toEqual([]);
    expect(split?.after).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: '5+5' }] },
    ]);
    expect(split?.selected).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: '10+14' }] },
    ]);
  });

  it('CASE F: whitespace across inline nodes normalizes in selectedText', () => {
    const root = container('<p>10 <strong>+</strong> 14</p>');
    const split = splitTextBlockAtSelection(root, paragraphRange(root, '10'));
    expect(split?.selectedText).toBe('10 + 14');
    expect(split?.selected).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: '10 ' },
          { type: 'text', text: '+', marks: ['bold'] },
          { type: 'text', text: ' 14' },
        ],
      },
    ]);
  });

  it('returns null for a collapsed caret range', () => {
    const root = container('<p>10+14</p>');
    const node = textNodeSegment(root, '10+14');
    const range = document.createRange();
    range.setStart(node, 2);
    range.collapse(true);
    expect(splitTextBlockAtSelection(root, range)).toBeNull();
  });
});

describe('splitTextBlockAtSelection — selection mode regression', () => {
  it('a partial selection converts only the selection, not the whole paragraph', () => {
    const root = container('<p>Реши: 10+14</p>');
    const range = makeRange(root, { marker: '10+14' }, { marker: '10+14', offset: 5 });
    const split = splitTextBlockAtSelection(root, range);
    expect(split?.selectedText).toBe('10+14');
    expect(split?.before).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: 'Реши: ' }] },
    ]);
    expect(split?.after).toEqual([]);
    expect(split?.selected).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: '10+14' }] },
    ]);
  });
});