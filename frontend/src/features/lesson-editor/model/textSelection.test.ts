import { describe, expect, it } from 'vitest';
import {
  clearFontSizeInRange,
  clearTextColorInRange,
  getCurrentRange,
  getSelectedTextNodes,
  getSelectionMarks,
  restoreSelection,
  setFontSizeInRange,
  setTextColorInRange,
  toggleLegacyMarkInRange,
} from './textSelection';
import { htmlToBlockChildren, htmlToInlineNodes } from './textAstHtml';

/* ── DOM helpers (jsdom, no window selection dependency) ─────────────────── */

function container(html: string): HTMLElement {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
}

function findText(el: HTMLElement, marker: string): { node: Text; index: number } {
  const visit = (node: Node): { node: Text; index: number } | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      const index = (node as Text).data.indexOf(marker);
      if (index >= 0) return { node: node as Text, index };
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
  range.setStart(start.node, start.index + (startAt.offset ?? 0));
  range.setEnd(end.node, end.index + (endAt.offset ?? 0));
  return range;
}

function selectAll(el: HTMLElement, marker: string): Range {
  return makeRange(el, { marker }, { marker, offset: marker.length });
}

describe('getSelectionMarks — ancestor chain state (item 16/17)', () => {
  it('reports active/inactive/mixed for legacy marks', () => {
    const root = container('<p><strong>Hello</strong> world</p>');
    const all = makeRange(root, { marker: 'Hello' }, { marker: ' world', offset: 6 });
    expect(getSelectionMarks(all, root).bold).toBe('mixed');
    expect(getSelectionMarks(all, root).italic).toBe('inactive');

    const boldOnly = selectAll(root, 'Hello');
    const state = getSelectionMarks(boldOnly, root);
    expect(state.bold).toBe('active');
    expect(state.textColor).toBeUndefined();
    expect(state.fontSize).toBeUndefined();
  });

  it('resolves object marks from the ancestor chain (strong > span)', () => {
    const root = container('<p><strong><span style="color: #FF0000">Hello</span></strong></p>');
    const state = getSelectionMarks(selectAll(root, 'Hello'), root);
    expect(state.bold).toBe('active');
    expect(state.textColor).toBe('#FF0000');
  });

  it('canonicalizes rgb() colors and px sizes like the HTML parser', () => {
    const root = container('<p><span style="color: rgb(255, 87, 51); font-size: 24px">x</span></p>');
    const state = getSelectionMarks(selectAll(root, 'x'), root);
    expect(state.textColor).toBe('#ff5733');
    expect(state.fontSize).toBe(24);
  });

  it('reports mixed colors and mixed sizes', () => {
    const root = container('<p><span style="color: #FF0000">A</span><span style="color: #00FF00">B</span></p>');
    const state = getSelectionMarks(makeRange(root, { marker: 'A' }, { marker: 'B', offset: 1 }), root);
    expect(state.textColor).toBe('mixed');

    const root2 = container('<p><span style="font-size: 24px">A</span><span style="font-size: 28px">B</span></p>');
    expect(getSelectionMarks(makeRange(root2, { marker: 'A' }, { marker: 'B', offset: 1 }), root2).fontSize).toBe('mixed');
  });

  it('returns the collapsed-caret state inside a marked text node', () => {
    const root = container('<p><strong>Hello</strong></p>');
    const found = findText(root, 'Hello');
    const range = document.createRange();
    range.setStart(found.node, 2);
    range.collapse(true);
    expect(getSelectionMarks(range, root).bold).toBe('active');
  });
});

describe('apply: partial selection inside a single text node (items 3/4)', () => {
  it('bold on a partial single text node yields three logical runs', () => {
    const root = container('<p>Hello world</p>');
    toggleLegacyMarkInRange(makeRange(root, { marker: 'lo wo' }, { marker: 'lo wo', offset: 5 }), root, 'bold');
    expect(root.innerHTML).toBe('<p>Hel<strong>lo wo</strong>rld</p>');
  });
});

describe('A–F: legacy mark application over single-node selections', () => {
  it('A. full text bold', () => {
    const root = container('<p>Hello world</p>');
    toggleLegacyMarkInRange(selectAll(root, 'Hello world'), root, 'bold');
    expect(root.innerHTML).toBe('<p><strong>Hello world</strong></p>');
  });

  it('L. toggle inactive mark adds it', () => {
    const root = container('<p>Hello</p>');
    toggleLegacyMarkInRange(selectAll(root, 'Hello'), root, 'bold');
    expect(root.innerHTML).toBe('<p><strong>Hello</strong></p>');
  });

  it('B. partial text bold', () => {
    const root = container('<p>Hello world</p>');
    toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'bold');
    expect(root.innerHTML).toBe('<p>Hello <strong>world</strong></p>');
  });

  it('C. partial text italic', () => {
    const root = container('<p>Hello world</p>');
    toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'italic');
    expect(root.innerHTML).toBe('<p>Hello <em>world</em></p>');
  });

  it('D. partial text underline', () => {
    const root = container('<p>Hello world</p>');
    toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'underline');
    expect(root.innerHTML).toBe('<p>Hello <u>world</u></p>');
  });

  it('E. partial text strikethrough', () => {
    const root = container('<p>Hello world</p>');
    toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'strikethrough');
    expect(root.innerHTML).toBe('<p>Hello <s>world</s></p>');
  });

  it('F. partial text inlineCode', () => {
    const root = container('<p>Hello world</p>');
    toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'inlineCode');
    expect(root.innerHTML).toBe('<p>Hello <code>world</code></p>');
  });
});

describe('G–H: object marks over single-node selections', () => {
  it('G. partial text color', () => {
    const root = container('<p>Hello world</p>');
    setTextColorInRange(selectAll(root, 'world'), root, '#FF0000');
    expect(root.innerHTML).toBe('<p>Hello <span style="color: #FF0000">world</span></p>');
  });

  it('keeps the applied color verbatim (case untouched)', () => {
    const root = container('<p>Hello</p>');
    setTextColorInRange(selectAll(root, 'Hello'), root, '#ff5733');
    expect(root.innerHTML).toBe('<p><span style="color: #ff5733">Hello</span></p>');
  });

  it('a different color inside an existing color span wins (innermost)', () => {
    const root = container('<p><span style="color: #FF0000">Hello world</span></p>');
    setTextColorInRange(selectAll(root, 'world'), root, '#00FF00');
    expect(root.innerHTML).toBe(
      '<p><span style="color: #FF0000">Hello <span style="color: #00FF00">world</span></span></p>',
    );
  });

  it('H. partial text fontSize', () => {
    const root = container('<p>Hello world</p>');
    setFontSizeInRange(selectAll(root, 'world'), root, 24);
    expect(root.innerHTML).toBe('<p>Hello <span style="font-size: 24px">world</span></p>');
  });
});

describe('I–J: selections crossing multiple text nodes', () => {
  it('I. selection across two text nodes', () => {
    const root = container('<p>Hello<em>world</em></p>');
    toggleLegacyMarkInRange(
      makeRange(root, { marker: 'llo', offset: 0 }, { marker: 'wor', offset: 3 }),
      root,
      'bold',
    );
    expect(root.innerHTML).toBe('<p>He<strong>llo</strong><em><strong>wor</strong>ld</em></p>');
  });

  it('J. selection across differently formatted nodes', () => {
    const root = container('<p>Hello <em>beautiful</em> world</p>');
    toggleLegacyMarkInRange(
      makeRange(root, { marker: 'lo', offset: 0 }, { marker: ' wo', offset: 3 }),
      root,
      'bold',
    );
    expect(root.innerHTML).toBe(
      '<p>Hel<strong>lo </strong><em><strong>beautiful</strong></em><strong> wo</strong>rld</p>',
    );
  });

  it('M. mixed selection applies the mark everywhere', () => {
    const root = container('<p><strong>Hello</strong> world</p>');
    toggleLegacyMarkInRange(makeRange(root, { marker: 'Hello' }, { marker: ' world', offset: 6 }), root, 'bold');
    expect(root.innerHTML).toBe('<p><strong>Hello</strong><strong> world</strong></p>');
    // AST-level: adjacent identical runs merge back into a single bold run
    const blocks = htmlToBlockChildren(root.innerHTML);
    expect(blocks).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: 'Hello world', marks: ['bold'] }] },
    ]);
  });
});

describe('K–R: toggle semantics, unwrap, no nested duplicates (items 9/10)', () => {
  it('K. toggle active mark removes it', () => {
    const root = container('<p><strong>Hello world</strong></p>');
    toggleLegacyMarkInRange(selectAll(root, 'Hello world'), root, 'bold');
    expect(root.innerHTML).toBe('<p>Hello world</p>');
  });

  it('partial toggle on active text unwraps only the selection', () => {
    const root = container('<p><strong>Hello world</strong></p>');
    toggleLegacyMarkInRange(makeRange(root, { marker: 'lo wo' }, { marker: 'lo wo', offset: 5 }), root, 'bold');
    expect(root.innerHTML).toBe('<p><strong>Hel</strong>lo wo<strong>rld</strong></p>');
  });

  it('partial toggle on active text with leading segment only', () => {
    const root = container('<p><strong>Hello world</strong></p>');
    toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'bold');
    expect(root.innerHTML).toBe('<p><strong>Hello </strong>world</p>');
  });

  it('R. applying a mark twice never nests duplicate legacy tags', () => {
    const root = container('<p><strong>Hell</strong>o</p>');
    // whole-run selection is active → apply route skips the already-marked node
    toggleLegacyMarkInRange(makeRange(root, { marker: 'Hell' }, { marker: 'o', offset: 1 }), root, 'bold');
    expect(root.innerHTML).toBe('<p><strong>Hell</strong><strong>o</strong></p>');
  });

  it('apply/remove round-trip leaves no residue', () => {
    const root = container('<p>Hello world</p>');
    toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'bold');
    toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'bold');
    expect(root.innerHTML).toBe('<p>Hello world</p>');
  });

  it('S. no duplicate color spans when the color already matches', () => {
    const root = container('<p><span style="color: #FF0000">Hello world</span></p>');
    setTextColorInRange(selectAll(root, 'world'), root, '#FF0000');
    expect(root.innerHTML).toBe('<p><span style="color: #FF0000">Hello world</span></p>');
  });

  it('T. no duplicate font-size spans when the size already matches', () => {
    const root = container('<p><span style="font-size: 24px">Hello world</span></p>');
    setFontSizeInRange(selectAll(root, 'world'), root, 24);
    expect(root.innerHTML).toBe('<p><span style="font-size: 24px">Hello world</span></p>');
  });

  it('clearTextColor removes the color but keeps color on untouched parts', () => {
    const root = container('<p><span style="color: #FF0000; font-size: 24px">Hello world</span></p>');
    clearTextColorInRange(selectAll(root, 'world'), root);
    expect(root.innerHTML).toBe(
      '<p><span style="color: #FF0000; font-size: 24px">Hello </span><span style="font-size: 24px">world</span></p>',
    );
  });

  it('clearFontSize removes only the size property', () => {
    const root = container('<p><span style="color: #FF0000; font-size: 24px">Hello world</span></p>');
    clearFontSizeInRange(selectAll(root, 'world'), root);
    expect(root.innerHTML).toBe(
      '<p><span style="color: #FF0000; font-size: 24px">Hello </span><span style="color: #FF0000">world</span></p>',
    );
  });
});

describe('N–Q: link safety (items 11–13)', () => {
  it('N. bold inside a link keeps the link intact', () => {
    const root = container('<p><a href="https://example.com">Hello world</a></p>');
    toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'bold');
    expect(root.innerHTML).toBe('<p><a href="https://example.com">Hello <strong>world</strong></a></p>');
  });

  it('O. color inside a link', () => {
    const root = container('<p><a href="https://example.com">Hello world</a></p>');
    setTextColorInRange(selectAll(root, 'world'), root, '#FF0000');
    expect(root.innerHTML).toBe('<p><a href="https://example.com">Hello <span style="color: #FF0000">world</span></a></p>');
  });

  it('P. fontSize inside a link', () => {
    const root = container('<p><a href="https://example.com">Hello world</a></p>');
    setFontSizeInRange(selectAll(root, 'world'), root, 24);
    expect(root.innerHTML).toBe('<p><a href="https://example.com">Hello <span style="font-size: 24px">world</span></a></p>');
  });

  it('Q. formatting one link never touches a neighboring link', () => {
    const root = container('<p>normal <a href="a">link A</a> <a href="b">link B</a></p>');
    toggleLegacyMarkInRange(selectAll(root, 'link A'), root, 'bold');
    expect(root.innerHTML).toBe(
      '<p>normal <a href="a"><strong>link A</strong></a> <a href="b">link B</a></p>',
    );
  });

  it('removing an outer mark around a link moves the whole link out', () => {
    const root = container('<p><strong><a href="https://example.com">Hello</a></strong></p>');
    toggleLegacyMarkInRange(selectAll(root, 'Hello'), root, 'bold');
    expect(root.innerHTML).toBe('<p><a href="https://example.com">Hello</a></p>');
  });

  it('formats across a bare-text + link boundary without touching outside text', () => {
    const root = container('<p>Hello <a href="https://example.com">world</a>!</p>');
    toggleLegacyMarkInRange(
      makeRange(root, { marker: 'lo', offset: 0 }, { marker: 'wor', offset: 3 }),
      root,
      'bold',
    );
    expect(root.innerHTML).toBe(
      '<p>Hel<strong>lo </strong><a href="https://example.com"><strong>wor</strong>ld</a>!</p>',
    );
  });
});

describe('regression: strong > link > underline (item 19)', () => {
  it('underline inside <strong><a>…</a></strong> round-trips to link children with marks', () => {
    const root = container('<p><strong><a href="https://example.com">Hello</a></strong></p>');
    toggleLegacyMarkInRange(selectAll(root, 'Hello'), root, 'underline');
    expect(root.innerHTML).toBe('<p><strong><a href="https://example.com"><u>Hello</u></a></strong></p>');

    const blocks = htmlToBlockChildren(root.innerHTML);
    expect(blocks).toEqual([
      {
        type: 'paragraph',
        children: [
          {
            type: 'link',
            url: 'https://example.com',
            children: [{ type: 'text', text: 'Hello', marks: ['bold', 'underline'] }],
          },
        ],
      },
    ]);
  });

  it('color + fontSize inside the link survive DOM → AST (canonical order)', () => {
    const root = container('<p><a href="https://example.com">Hello</a></p>');
    setTextColorInRange(selectAll(root, 'Hello'), root, '#FF0000');
    setFontSizeInRange(selectAll(root, 'Hello'), root, 24);
    const blocks = htmlToBlockChildren(root.innerHTML);
    expect(blocks[0]).toEqual({
      type: 'paragraph',
      children: [
        {
          type: 'link',
          url: 'https://example.com',
          children: [
            {
              type: 'text',
              text: 'Hello',
              marks: [{ type: 'textColor', color: '#FF0000' }, { type: 'fontSize', value: 24 }],
            },
          ],
        },
      ],
    });
  });
});

describe('engine guards', () => {
  it('collapsed ranges are no-ops', () => {
    const root = container('<p>Hello</p>');
    const found = findText(root, 'Hello');
    const range = document.createRange();
    range.setStart(found.node, 2);
    range.collapse(true);
    toggleLegacyMarkInRange(range, root, 'bold');
    setTextColorInRange(range, root, '#FF0000');
    expect(root.innerHTML).toBe('<p>Hello</p>');
  });

  it('getSelectedTextNodes returns only intersecting nodes in document order', () => {
    const root = container('<p>Hello <em>world</em></p>');
    const range = makeRange(root, { marker: 'llo', offset: -1 }, { marker: 'wor', offset: 2 });
    const nodes = getSelectedTextNodes(range);
    expect(nodes).toHaveLength(2);
    expect(nodes[0].substringData(1, 5)).toBe('ello ');
    expect(nodes[1].substringData(0, 2)).toBe('wo');
  });

  it('invalid color / fontSize behave as clear (model parity)', () => {
    const root = container('<p><span style="color: #FF0000">Hello</span></p>');
    setTextColorInRange(selectAll(root, 'Hello'), root, 'red');
    expect(root.innerHTML).toBe('<p>Hello</p>');

    const root2 = container('<p><span style="font-size: 24px">Hello</span></p>');
    setFontSizeInRange(selectAll(root2, 'Hello'), root2, 24.5);
    expect(root2.innerHTML).toBe('<p>Hello</p>');
  });

  it('ops return the post-mutation segments and restoreSelection reselects them', () => {
    const root = container('<p>Hello world</p>');
    // jsdom's Selection only reports anchor nodes that are connected to the document
    document.body.appendChild(root);
    try {
      const segments = toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'bold');
      expect(segments).toHaveLength(1);
      expect(segments[0].parentElement?.tagName.toLowerCase()).toBe('strong');
      restoreSelection(root, segments);
      const selection = document.getSelection();
      expect(selection?.anchorNode).toBe(segments[0]);
      expect(selection?.focusNode).toBe(segments[0]);
    } finally {
      root.remove();
    }
  });

  it('getCurrentRange reads the live window selection when inside the container', () => {
    const root = container('<p>Hello world</p>');
    document.body.appendChild(root);
    try {
      const range = selectAll(root, 'world');
      const selection = document.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      const current = getCurrentRange(root);
      expect(current).not.toBeNull();
      expect(current?.toString()).toBe('world');
      selection?.removeAllRanges();
      expect(getCurrentRange(root)).toBeNull();
    } finally {
      root.remove();
    }
  });
});

describe('round-trip check: engine output parses to the expected AST (legacy + object)', () => {
  it('bold + color on one selection produces one AST text run', () => {
    const root = container('<p>Hello world</p>');
    toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'bold');
    setTextColorInRange(selectAll(root, 'world'), root, '#FF0000');
    const nodes = htmlToInlineNodes('<p>' + root.innerHTML + '</p>');
    expect(nodes).toEqual([
      { type: 'text', text: 'Hello ' },
      { type: 'text', text: 'world', marks: ['bold', { type: 'textColor', color: '#FF0000' }] },
    ]);
  });
});

/* ── Helpers for the Milestone C regression suites ───────────────────────── */

/** Text node data in strict document order (catches loss / duplication / reorder). */
function textOrder(el: HTMLElement): string[] {
  const out: string[] = [];
  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) out.push((node as Text).data);
    for (const child of Array.from(node.childNodes)) walk(child);
  };
  walk(el);
  return out;
}

function allOrderedText(el: HTMLElement): string {
  return textOrder(el).join('');
}

/** Container attached to the document (jsdom Selection only works on connected nodes). */
function attachedContainer(html: string): HTMLElement {
  const root = container(html);
  document.body.appendChild(root);
  return root;
}

function selectionText(): string {
  return document.getSelection()?.toString() ?? '';
}

/** Apply an op, restore the selection, and assert it covers the same characters. */
function expectRestored(root: HTMLElement, apply: () => Text[]): void {
  const restored = apply();
  expect(restored.length).toBeGreaterThan(0);
  restoreSelection(root, restored);
  expect(selectionText()).toBe(restored.map((t) => t.data).join(''));
}

describe('P1: selection restoration after mutations', () => {
  it('restores a partial selection inside one text node (post-splitText)', () => {
    const root = attachedContainer('<p>Hello world</p>');
    try {
      const range = makeRange(root, { marker: 'lo wo' }, { marker: 'lo wo', offset: 5 });
      const segments = toggleLegacyMarkInRange(range, root, 'bold');
      expect(segments).toHaveLength(1);
      expect(segments[0].parentElement?.tagName.toLowerCase()).toBe('strong');
      expect(segments[0].data).toBe('lo wo');
      restoreSelection(root, segments);
      expect(selectionText()).toBe('lo wo');
      expect(document.getSelection()?.anchorNode).toBe(segments[0]);
      expect(document.getSelection()?.focusNode).toBe(segments[0]);
    } finally {
      root.remove();
    }
  });

  it('restores a selection crossing several text nodes', () => {
    const root = attachedContainer('<p>Hello<em>world</em></p>');
    try {
      const range = makeRange(root, { marker: 'llo', offset: 0 }, { marker: 'wor', offset: 3 });
      const segments = toggleLegacyMarkInRange(range, root, 'bold');
      expect(segments).toHaveLength(2);
      restoreSelection(root, segments);
      expect(selectionText()).toBe('llowor');
    } finally {
      root.remove();
    }
  });

  it('restores a selection inside a link', () => {
    const root = attachedContainer('<p><a href="https://example.com">Hello world</a></p>');
    try {
      const segments = toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'bold');
      expect(segments).toHaveLength(1);
      restoreSelection(root, segments);
      expect(selectionText()).toBe('world');
    } finally {
      root.remove();
    }
  });

  it('restores the selection after an unwrap (toggle-off)', () => {
    const root = attachedContainer('<p><strong>Hello world</strong></p>');
    try {
      const segments = toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'bold');
      expect(segments).toHaveLength(1);
      expect(segments[0].parentElement?.tagName.toLowerCase()).not.toBe('strong');
      restoreSelection(root, segments);
      expect(selectionText()).toBe('world');
    } finally {
      root.remove();
    }
  });

  it('every op family restores the same characters over the segmented DOM', () => {
    const root = attachedContainer('<p><span style="color: #FF0000; font-size: 24px">Hello world</span></p>');
    try {
      const range = makeRange(root, { marker: 'lo wo' }, { marker: 'lo wo', offset: 5 });
      expectRestored(root, () => setTextColorInRange(range, root, '#00FF00'));
      expect(selectionText()).toBe('lo wo');
      expectRestored(root, () => clearTextColorInRange(selectAll(root, 'lo wo'), root));
      expect(selectionText()).toBe('lo wo');
      expectRestored(root, () => setFontSizeInRange(selectAll(root, 'lo wo'), root, 32));
      expect(selectionText()).toBe('lo wo');
      expectRestored(root, () => clearFontSizeInRange(selectAll(root, 'lo wo'), root));
      expect(selectionText()).toBe('lo wo');
    } finally {
      root.remove();
    }
  });
});

describe('P2: mixed object-mark state distinguishes "no mark" from a value (Milestone C)', () => {
  it('normal + red → mixed', () => {
    const root = container('<p>normal <span style="color: #FF0000">red</span></p>');
    const state = getSelectionMarks(makeRange(root, { marker: 'normal ' }, { marker: 'red', offset: 3 }), root);
    expect(state.textColor).toBe('mixed');
  });

  it('red + normal → mixed', () => {
    const root = container('<p><span style="color: #FF0000">red</span> normal</p>');
    const state = getSelectionMarks(makeRange(root, { marker: 'red' }, { marker: ' normal', offset: 7 }), root);
    expect(state.textColor).toBe('mixed');
  });

  it('red + red → "#FF0000"', () => {
    const root = container('<p><span style="color: #FF0000">re</span><span style="color: #FF0000">d</span></p>');
    const state = getSelectionMarks(makeRange(root, { marker: 're' }, { marker: 'd', offset: 1 }), root);
    expect(state.textColor).toBe('#FF0000');
  });

  it('red + blue → mixed', () => {
    const root = container('<p><span style="color: #FF0000">re</span><span style="color: #0000FF">d</span></p>');
    const state = getSelectionMarks(makeRange(root, { marker: 're' }, { marker: 'd', offset: 1 }), root);
    expect(state.textColor).toBe('mixed');
  });

  it('normal + 24px → mixed', () => {
    const root = container('<p>normal <span style="font-size: 24px">A</span></p>');
    const state = getSelectionMarks(makeRange(root, { marker: 'normal ' }, { marker: 'A', offset: 1 }), root);
    expect(state.fontSize).toBe('mixed');
  });

  it('24px + normal → mixed', () => {
    const root = container('<p><span style="font-size: 24px">N</span> ordinary</p>');
    const state = getSelectionMarks(makeRange(root, { marker: 'N' }, { marker: ' ordinary', offset: 9 }), root);
    expect(state.fontSize).toBe('mixed');
  });

  it('24px + 24px → 24', () => {
    const root = container('<p><span style="font-size: 24px">A</span><span style="font-size: 24px">B</span></p>');
    const state = getSelectionMarks(makeRange(root, { marker: 'A' }, { marker: 'B', offset: 1 }), root);
    expect(state.fontSize).toBe(24);
  });

  it('24px + 32px → mixed', () => {
    const root = container('<p><span style="font-size: 24px">A</span><span style="font-size: 32px">B</span></p>');
    const state = getSelectionMarks(makeRange(root, { marker: 'A' }, { marker: 'B', offset: 1 }), root);
    expect(state.fontSize).toBe('mixed');
  });
});

describe('P3: extractThrough keeps sibling order', () => {
  it('removing strong from B in <strong>A B C D</strong> keeps the text order', () => {
    const root = container('<p><strong>A B C D</strong></p>');
    toggleLegacyMarkInRange(selectAll(root, 'B'), root, 'bold');
    expect(root.innerHTML).toBe('<p><strong>A </strong>B<strong> C D</strong></p>');
    expect(allOrderedText(root)).toBe('A B C D');
  });

  it('several leading siblings keep their order', () => {
    const root = container('<p><strong>A B C</strong></p>');
    toggleLegacyMarkInRange(selectAll(root, 'C'), root, 'bold');
    expect(root.innerHTML).toBe('<p><strong>A B </strong>C</p>');
    expect(allOrderedText(root)).toBe('A B C');
  });

  it('several trailing siblings keep their order', () => {
    const root = container('<p><strong>A B C</strong></p>');
    toggleLegacyMarkInRange(selectAll(root, 'A'), root, 'bold');
    expect(root.innerHTML).toBe('<p>A<strong> B C</strong></p>');
    expect(allOrderedText(root)).toBe('A B C');
  });

  it('trailing siblings after a mid link extraction keep their order', () => {
    const root = container('<p><strong>A <a href="https://example.com">B C</a> D E</strong></p>');
    toggleLegacyMarkInRange(selectAll(root, 'B C'), root, 'bold');
    expect(root.innerHTML).toBe(
      '<p><strong>A </strong><a href="https://example.com">B C</a><strong> D E</strong></p>',
    );
    expect(allOrderedText(root)).toBe('A B C D E');
  });

  it('nested wrappers: unwrapping the inner mark keeps both marks and the order', () => {
    const root = container('<p><strong><em>A B C D</em></strong></p>');
    toggleLegacyMarkInRange(selectAll(root, 'B'), root, 'italic');
    expect(root.innerHTML).toBe('<p><strong><em>A </em>B<em> C D</em></strong></p>');
    expect(allOrderedText(root)).toBe('A B C D');
  });

  it('style wrapper: clearing the color in the middle keeps order and sibling styles', () => {
    const root = container('<p><span style="color: #FF0000; font-size: 24px">A B C D</span></p>');
    clearTextColorInRange(selectAll(root, 'B'), root);
    expect(root.innerHTML).toBe(
      '<p><span style="color: #FF0000; font-size: 24px">A </span><span style="font-size: 24px">B</span><span style="color: #FF0000; font-size: 24px"> C D</span></p>',
    );
    expect(allOrderedText(root)).toBe('A B C D');
  });
});

describe('P4: unwrap invariants (no loss, no duplication, no reorder)', () => {
  it('unwrapLegacyMark round-trips the full text without duplicates', () => {
    const root = container('<p><strong>A B C D</strong></p>');
    const before = allOrderedText(root);
    toggleLegacyMarkInRange(selectAll(root, 'B'), root, 'bold');
    expect(allOrderedText(root)).toBe(before);
    expect(textOrder(root)).toEqual(['A ', 'B', ' C D']);
  });

  it('unwrapLegacyMark keeps a link intact with href and untouched neighbors', () => {
    const root = container('<p>normal <strong><a href="https://a.example">A B</a></strong> <a href="https://b.example">C D</a></p>');
    toggleLegacyMarkInRange(selectAll(root, 'A B'), root, 'bold');
    expect(root.innerHTML).toBe(
      '<p>normal <a href="https://a.example">A B</a> <a href="https://b.example">C D</a></p>',
    );
    expect(allOrderedText(root)).toBe('normal A B C D');
  });

  it('unwrapLegacyMark preserves other marks and the sections outside the range', () => {
    const root = container('<p><em>pre</em> <strong><em>mid</em></strong> <em>post</em></p>');
    toggleLegacyMarkInRange(selectAll(root, 'mid'), root, 'bold');
    expect(root.innerHTML).toBe('<p><em>pre</em> <em>mid</em> <em>post</em></p>');
    expect(allOrderedText(root)).toBe('pre mid post');
  });

  it('unwrapStyleProperty never touches a neighboring mark span', () => {
    const root = container(
      '<p><span style="color: #FF0000">A</span> <span style="color: #00FF00">B</span> <span style="color: #0000FF">C</span></p>',
    );
    clearTextColorInRange(selectAll(root, 'B'), root);
    expect(root.innerHTML).toBe(
      '<p><span style="color: #FF0000">A</span> B <span style="color: #0000FF">C</span></p>',
    );
    expect(allOrderedText(root)).toBe('A B C');
  });

  it('unwrapStyleProperty keeps the other property on the extracted segment', () => {
    const root = container('<p><span style="color: #FF0000; font-size: 24px">Hello world</span></p>');
    clearFontSizeInRange(selectAll(root, 'world'), root);
    expect(root.innerHTML).toBe(
      '<p><span style="color: #FF0000; font-size: 24px">Hello </span><span style="color: #FF0000">world</span></p>',
    );
    expect(allOrderedText(root)).toBe('Hello world');
    const blocks = htmlToBlockChildren(root.innerHTML);
    expect((blocks[0] as { type: 'paragraph'; children: { type: 'text'; text: string; marks?: unknown[] }[] }).children[1].marks).toEqual([
      { type: 'textColor', color: '#FF0000' },
    ]);
  });

  it('unwrapStyleProperty on a link carrying its own style drops the property but keeps href', () => {
    const root = container('<p>A <a href="https://x.example" style="color: #FF0000">Hello</a> B</p>');
    clearTextColorInRange(selectAll(root, 'Hello'), root);
    expect(root.innerHTML).toBe('<p>A <a href="https://x.example">Hello</a> B</p>');

    const root2 = container('<p>A <a href="https://x.example" style="font-size: 20px">Hello</a> B</p>');
    clearFontSizeInRange(selectAll(root2, 'Hello'), root2);
    expect(root2.innerHTML).toBe('<p>A <a href="https://x.example">Hello</a> B</p>');
  });

  it('unwrapStyleProperty re-wraps siblings of a styled link with the same href', () => {
    const root = container('<p><a href="https://x.example" style="color: #FF0000">AB<strong>CD</strong>EF</a></p>');
    clearTextColorInRange(selectAll(root, 'CD'), root);
    expect(root.innerHTML).toBe(
      '<p><a href="https://x.example" style="color: #FF0000">AB</a><a href="https://x.example"><strong>CD</strong></a><a href="https://x.example" style="color: #FF0000">EF</a></p>',
    );
    expect(allOrderedText(root)).toBe('ABCDEF');
  });

  it('a styled link survives clear as a link in the canonical AST (url kept)', () => {
    const root = container('<p>A <a href="https://x.example" style="color: #FF0000">Hello</a> B</p>');
    clearTextColorInRange(selectAll(root, 'Hello'), root);
    const blocks = htmlToBlockChildren(root.innerHTML);
    expect(blocks).toEqual([
      {
        type: 'paragraph',
        children: [
          { type: 'text', text: 'A ' },
          { type: 'link', url: 'https://x.example', children: [{ type: 'text', text: 'Hello' }] },
          { type: 'text', text: ' B' },
        ],
      },
    ]);
  });
});

describe('P5: canonical AST after combined DOM operations', () => {
  type Run = { text: string; marks?: unknown[] };

  const runsOf = (html: string): Run[] => {
    const children = (htmlToBlockChildren(html)[0] as { children: Run[] }).children;
    return children.map(({ text, marks }) => ({ text, marks }));
  };

  const LINKED = [
    { type: 'textColor', color: '#FF0000' },
    { type: 'fontSize', value: 24 },
  ] as const;

  it('bold + textColor → canonical marks', () => {
    const root = container('<p>Hello world</p>');
    toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'bold');
    setTextColorInRange(selectAll(root, 'world'), root, '#FF0000');
    expect(runsOf(root.innerHTML)).toEqual([
      { text: 'Hello ' },
      { text: 'world', marks: ['bold', { type: 'textColor', color: '#FF0000' }] },
    ]);
  });

  it('bold + fontSize → canonical marks', () => {
    const root = container('<p>Hello world</p>');
    toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'bold');
    setFontSizeInRange(selectAll(root, 'world'), root, 24);
    expect(runsOf(root.innerHTML)).toEqual([
      { text: 'Hello ' },
      { text: 'world', marks: ['bold', { type: 'fontSize', value: 24 }] },
    ]);
  });

  it('textColor + fontSize → canonical marks', () => {
    const root = container('<p>Hello world</p>');
    setTextColorInRange(selectAll(root, 'world'), root, '#FF0000');
    setFontSizeInRange(selectAll(root, 'world'), root, 24);
    expect(runsOf(root.innerHTML)).toEqual([
      { text: 'Hello ' },
      { text: 'world', marks: [...LINKED] },
    ]);
  });

  it('bold + textColor + fontSize → canonical marks', () => {
    const root = container('<p>Hello world</p>');
    toggleLegacyMarkInRange(selectAll(root, 'world'), root, 'bold');
    setTextColorInRange(selectAll(root, 'world'), root, '#FF0000');
    setFontSizeInRange(selectAll(root, 'world'), root, 24);
    expect(runsOf(root.innerHTML)).toEqual([
      { text: 'Hello ' },
      { text: 'world', marks: ['bold', ...LINKED] },
    ]);
  });

  it('all five legacy marks + textColor + fontSize → canonical marks', () => {
    const root = container('<p>Hello world</p>');
    const range = selectAll(root, 'world');
    for (const mark of ['bold', 'italic', 'underline', 'strikethrough', 'inlineCode'] as const) {
      toggleLegacyMarkInRange(range, root, mark);
    }
    setTextColorInRange(selectAll(root, 'world'), root, '#FF0000');
    setFontSizeInRange(selectAll(root, 'world'), root, 24);
    expect(runsOf(root.innerHTML)).toEqual([
      { text: 'Hello ' },
      {
        text: 'world',
        marks: ['bold', 'italic', 'underline', 'strikethrough', 'inlineCode', ...LINKED],
      },
    ]);
  });

  it('the same combinations inside a link keep the canonical marks on link children', () => {
    const root = container('<p><a href="https://example.com">Hello world</a></p>');
    const range = selectAll(root, 'world');
    for (const mark of ['bold', 'italic', 'underline', 'strikethrough', 'inlineCode'] as const) {
      toggleLegacyMarkInRange(range, root, mark);
    }
    setTextColorInRange(selectAll(root, 'world'), root, '#FF0000');
    setFontSizeInRange(selectAll(root, 'world'), root, 24);
    const blocks = htmlToBlockChildren(root.innerHTML);
    expect(blocks[0]).toMatchObject({
      type: 'paragraph',
      children: [
        {
          type: 'link',
          url: 'https://example.com',
          children: [
            {
              type: 'text',
              text: 'Hello ',
            },
            {
              type: 'text',
              text: 'world',
              marks: ['bold', 'italic', 'underline', 'strikethrough', 'inlineCode', ...LINKED],
            },
          ],
        },
      ],
    });
  });
});

describe('P6: container is the formatting root — outside marks never leak in', () => {
  /** Container div nested inside <strong><div><p>…</p></div></strong>. */
  function nestedContainer(wrapperTag: string, styleAttr = ''): { outer: HTMLElement; root: HTMLElement } {
    const outer = container(
      `<${wrapperTag}${styleAttr}><div><p>Hello world</p></div></${wrapperTag}>`,
    );
    const root = (outer.children[0] as HTMLElement).children[0] as HTMLElement;
    return { outer, root };
  }

  it('getSelectionMarks ignores marks on ancestors above the container', () => {
    const { root } = nestedContainer('strong');
    const state = getSelectionMarks(selectAll(root, 'Hello world'), root);
    expect(state.bold).toBe('inactive');
    expect(state.textColor).toBeUndefined();
  });

  it('applying a mark wraps only inside the container', () => {
    const { outer, root } = nestedContainer('strong');
    toggleLegacyMarkInRange(selectAll(root, 'Hello world'), root, 'underline');
    expect(root.innerHTML).toBe('<p><u>Hello world</u></p>');
    expect(outer.innerHTML).toBe('<strong><div><p><u>Hello world</u></p></div></strong>');
  });

  it('object marks on outside wrappers are not seen and not cleared', () => {
    const { outer, root } = nestedContainer('span', ' style="color: #FF0000"');
    expect(getSelectionMarks(selectAll(root, 'Hello world'), root).textColor).toBeUndefined();
    clearTextColorInRange(selectAll(root, 'Hello world'), root);
    expect(root.innerHTML).toBe('<p>Hello world</p>');
    expect(outer.innerHTML).toBe('<span style="color: #FF0000"><div><p>Hello world</p></div></span>');
  });

  it('toggling a mark twice never pulls the container out of an outside wrapper', () => {
    const { outer, root } = nestedContainer('strong');
    toggleLegacyMarkInRange(selectAll(root, 'Hello world'), root, 'bold');
    expect(root.innerHTML).toBe('<p><strong>Hello world</strong></p>');
    toggleLegacyMarkInRange(selectAll(root, 'Hello world'), root, 'bold');
    expect(root.innerHTML).toBe('<p>Hello world</p>');
    expect(outer.innerHTML).toBe('<strong><div><p>Hello world</p></div></strong>');
  });
});