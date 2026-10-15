import { describe, expect, it } from 'vitest';
import {
  escapeHtml,
  blockChildrenToHtml,
  inlineNodesToHtml,
  htmlToBlockChildren,
  htmlToInlineNodes,
  inlineNodeToHtml,
  emptyParagraph,
} from './textAstHtml';
import type { InlineNode, TextMark } from './types';

describe('escapeHtml', () => {
  it('escapes &, <, > and quotes', () => {
    expect(escapeHtml('a < b & c "d"')).toBe('a &lt; b &amp; c &quot;d&quot;');
  });

  it('leaves plain text untouched', () => {
    expect(escapeHtml('Просто текст 123!')).toBe('Просто текст 123!');
  });
});

describe('AST → HTML', () => {
  it('serializes paragraph children into <p>', () => {
    const html = blockChildrenToHtml([
      { type: 'paragraph', children: [{ type: 'text', text: 'Привет', marks: ['bold'] }] },
    ]);
    expect(html).toBe('<p><strong>Привет</strong></p>');
  });

  it('serializes link nodes with escaped href', () => {
    const html = blockChildrenToHtml([
      { type: 'link', url: 'https://x.ru?a=1&b=2', children: [{ type: 'text', text: 'ссылка' }] },
    ]);
    expect(html).toBe('<p><a href="https://x.ru?a=1&amp;b=2">ссылка</a></p>');
  });

  it('serializes an empty paragraph with a <br> (blank line keeps its height)', () => {
    expect(blockChildrenToHtml([emptyParagraph()])).toBe('<p><br></p>');
  });

  it('round trips paragraphs with blank lines (empty paragraphs preserved)', () => {
    const children = [
      { type: 'paragraph' as const, children: [{ type: 'text' as const, text: 'Первая' }] },
      emptyParagraph(),
      { type: 'paragraph' as const, children: [{ type: 'text' as const, text: 'Вторая' }] },
    ];
    expect(htmlToBlockChildren(blockChildrenToHtml(children))).toEqual(children);
  });

  it('recursively nests marks', () => {
    const html = inlineNodesToHtml([{ type: 'text', text: 'x', marks: ['bold', 'italic'] }]);
    expect(html).toBe('<em><strong>x</strong></em>');
  });

  it('serializes textColor as a canonical inline style span', () => {
    const html = inlineNodeToHtml({ type: 'text', text: 'Hello', marks: [{ type: 'textColor', color: '#ff5733' }] });
    expect(html).toBe('<span style="color: #ff5733">Hello</span>');
  });

  it('keeps the color verbatim (case untouched)', () => {
    expect(
      inlineNodeToHtml({ type: 'text', text: 'X', marks: [{ type: 'textColor', color: '#FF5733' }] }),
    ).toBe('<span style="color: #FF5733">X</span>');
  });

  it('serializes fontSize with px units (integer value untouched)', () => {
    const html = inlineNodeToHtml({ type: 'text', text: 'Hello', marks: [{ type: 'fontSize', value: 24 }] });
    expect(html).toBe('<span style="font-size: 24px">Hello</span>');
  });

  it('combines color + fontSize in a single span', () => {
    const html = inlineNodeToHtml({
      type: 'text',
      text: 'Hello',
      marks: [
        { type: 'textColor', color: '#ff5733' },
        { type: 'fontSize', value: 24 },
      ],
    });
    expect(html).toBe('<span style="color: #ff5733; font-size: 24px">Hello</span>');
  });

  it('keeps legacy marks when textColor is present', () => {
    const html = inlineNodeToHtml({ type: 'text', text: 'Hello', marks: ['bold', { type: 'textColor', color: '#ff5733' }] });
    expect(html).toBe('<span style="color: #ff5733"><strong>Hello</strong></span>');
  });

  it('keeps legacy marks when fontSize is present', () => {
    const html = inlineNodeToHtml({ type: 'text', text: 'Hello', marks: ['bold', { type: 'fontSize', value: 24 }] });
    expect(html).toBe('<span style="font-size: 24px"><strong>Hello</strong></span>');
  });

  it('serializes all legacy marks + textColor + fontSize', () => {
    const html = inlineNodeToHtml({
      type: 'text',
      text: 'Hello',
      marks: [
        'bold',
        'italic',
        'underline',
        'strikethrough',
        'inlineCode',
        { type: 'textColor', color: '#ff5733' },
        { type: 'fontSize', value: 24 },
      ],
    });
    expect(html).toBe(
      '<span style="color: #ff5733; font-size: 24px"><code><s><u><em><strong>Hello</strong></em></u></s></code></span>',
    );
  });
});

describe('HTML → AST: object marks', () => {
  it('parses textColor span into a canonical mark', () => {
    expect(htmlToInlineNodes('<span style="color: #ff5733">Hello</span>')).toEqual([
      { type: 'text', text: 'Hello', marks: [{ type: 'textColor', color: '#ff5733' }] },
    ]);
  });

  it('parses fontSize span into a canonical mark', () => {
    expect(htmlToInlineNodes('<span style="font-size: 24px">Hello</span>')).toEqual([
      { type: 'text', text: 'Hello', marks: [{ type: 'fontSize', value: 24 }] },
    ]);
  });

  it('accepts both #RRGGBB cases and keeps them verbatim', () => {
    expect(htmlToInlineNodes('<span style="color: #FF5733">x</span>')).toEqual([
      { type: 'text', text: 'x', marks: [{ type: 'textColor', color: '#FF5733' }] },
    ]);
    expect(htmlToInlineNodes('<span style="color: #123ABC">x</span>')).toEqual([
      { type: 'text', text: 'x', marks: [{ type: 'textColor', color: '#123ABC' }] },
    ]);
  });

  it('combines color + fontSize from a single style attribute', () => {
    expect(
      htmlToInlineNodes('<span style="color: #ff5733; font-size: 24px">Hello</span>'),
    ).toEqual([
      {
        type: 'text',
        text: 'Hello',
        marks: [
          { type: 'textColor', color: '#ff5733' },
          { type: 'fontSize', value: 24 },
        ],
      },
    ]);
  });

  it('supports color + fontSize on nested legacy elements', () => {
    expect(
      htmlToInlineNodes('<span style="color: #ff5733; font-size: 24px"><strong>Hello</strong></span>'),
    ).toEqual([
      {
        type: 'text',
        text: 'Hello',
        marks: ['bold', { type: 'textColor', color: '#ff5733' }, { type: 'fontSize', value: 24 }],
      },
    ]);
  });

  it('ignores all non-canonical color values (no textColor mark)', () => {
    for (const color of ['red', '#FFF', '#FFFFFFAA', 'transparent', 'hsl(120, 100%, 50%)', 'var(--primary)', 'rgb(300, 0, 0)']) {
      expect(htmlToInlineNodes(`<span style="color: ${color}">x</span>`), `color=${color}`).toEqual([
        { type: 'text', text: 'x' },
      ]);
    }
  });

  it('ignores all non-canonical font-size values (no fontSize mark)', () => {
    for (const fontSize of ['7px', '97px', '0px', '-1px', '24.5px', '24', '2em', '1rem', 'large']) {
      expect(htmlToInlineNodes(`<span style="font-size: ${fontSize}">x</span>`), `fontSize=${fontSize}`).toEqual([
        { type: 'text', text: 'x' },
      ]);
    }
  });

  it('extracts only color and font-size from mixed styles', () => {
    expect(
      htmlToInlineNodes('<span style="color: #ff5733; font-size: 24px; background: red; position: absolute">x</span>'),
    ).toEqual([
      {
        type: 'text',
        text: 'x',
        marks: [
          { type: 'textColor', color: '#ff5733' },
          { type: 'fontSize', value: 24 },
        ],
      },
    ]);
  });

  it('applies canonical mark order after parse', () => {
    expect(htmlToInlineNodes('<span style="font-size: 24px; color: #ff5733"><code>x</code></span>')[0]).toEqual({
      type: 'text',
      text: 'x',
      marks: ['inlineCode', { type: 'textColor', color: '#ff5733' }, { type: 'fontSize', value: 24 }],
    });
  });

  it('innermost textColor wins over an outer span', () => {
    expect(
      htmlToInlineNodes('<span style="color: #ff5733"><span style="color: #00ff00">x</span></span>'),
    ).toEqual([{ type: 'text', text: 'x', marks: [{ type: 'textColor', color: '#00ff00' }] }]);
  });

  it('converts opaque browser-style rgb() to canonical #rrggbb deterministically', () => {
    expect(htmlToInlineNodes('<span style="color: rgb(255, 87, 51)">x</span>')).toEqual([
      { type: 'text', text: 'x', marks: [{ type: 'textColor', color: '#ff5733' }] },
    ]);
    expect(htmlToInlineNodes('<span style="color: rgba(255, 87, 51, 1)">x</span>')).toEqual([
      { type: 'text', text: 'x', marks: [{ type: 'textColor', color: '#ff5733' }] },
    ]);
  });

  it('rejects translucent rgba() — not convertible to canonical #RRGGBB', () => {
    expect(htmlToInlineNodes('<span style="color: rgba(255, 87, 51, 0.5)">x</span>')).toEqual([
      { type: 'text', text: 'x' },
    ]);
  });
});

describe('link children: object marks round-trip', () => {
  const link = (marks: TextMark[]): { type: 'link'; url: string; children: { type: 'text'; text: string; marks: TextMark[] }[] } => ({
    type: 'link',
    url: 'https://example.com',
    children: [{ type: 'text', text: 'SchoolPoint', marks }],
  });

  it('serializes textColor inside link.children', () => {
    expect(inlineNodesToHtml([link([{ type: 'textColor', color: '#ff5733' }])])).toBe(
      '<a href="https://example.com"><span style="color: #ff5733">SchoolPoint</span></a>',
    );
  });

  it('serializes fontSize inside link.children', () => {
    expect(inlineNodesToHtml([link([{ type: 'fontSize', value: 24 }])])).toBe(
      '<a href="https://example.com"><span style="font-size: 24px">SchoolPoint</span></a>',
    );
  });

  it('round trips color + fontSize + legacy inside link.children without loss', () => {
    const node = link(['bold', { type: 'textColor', color: '#ff5733' }, { type: 'fontSize', value: 24 }]);
    const parsed = htmlToInlineNodes(inlineNodesToHtml([node]));
    expect(parsed).toEqual([
      {
        type: 'link',
        url: 'https://example.com',
        children: [
          {
            type: 'text',
            text: 'SchoolPoint',
            marks: ['bold', { type: 'textColor', color: '#ff5733' }, { type: 'fontSize', value: 24 }],
          },
        ],
      },
    ]);
  });
});

describe('unified walker: marks inherited around links', () => {
  it('parses legacy marks inside link children', () => {
    expect(htmlToInlineNodes('<a href="https://example.com"><strong>Hello</strong></a>')).toEqual([
      { type: 'link', url: 'https://example.com', children: [{ type: 'text', text: 'Hello', marks: ['bold'] }] },
    ]);
  });

  it('inherits an outer legacy mark into link children', () => {
    expect(htmlToInlineNodes('<strong><a href="https://example.com">Hello</a></strong>')).toEqual([
      { type: 'link', url: 'https://example.com', children: [{ type: 'text', text: 'Hello', marks: ['bold'] }] },
    ]);
  });

  it('inherits an outer textColor into link children', () => {
    expect(htmlToInlineNodes('<span style="color: #FF0000"><a href="https://example.com">Hello</a></span>')).toEqual([
      {
        type: 'link',
        url: 'https://example.com',
        children: [{ type: 'text', text: 'Hello', marks: [{ type: 'textColor', color: '#FF0000' }] }],
      },
    ]);
  });

  it('inherits an outer fontSize into link children', () => {
    expect(htmlToInlineNodes('<span style="font-size: 24px"><a href="https://example.com">Hello</a></span>')).toEqual([
      {
        type: 'link',
        url: 'https://example.com',
        children: [{ type: 'text', text: 'Hello', marks: [{ type: 'fontSize', value: 24 }] }],
      },
    ]);
  });

  it('inherits outer bold + color + fontSize into link children', () => {
    expect(
      htmlToInlineNodes(
        '<strong><span style="color: #FF0000; font-size: 24px"><a href="https://example.com">Hello</a></span></strong>',
      ),
    ).toEqual([
      {
        type: 'link',
        url: 'https://example.com',
        children: [
          {
            type: 'text',
            text: 'Hello',
            marks: ['bold', { type: 'textColor', color: '#FF0000' }, { type: 'fontSize', value: 24 }],
          },
        ],
      },
    ]);
  });

  it('keeps marks inside the link on text nodes — the link node itself never carries marks', () => {
    expect(
      htmlToInlineNodes('<a href="https://example.com"><span style="color: #FF0000"><strong>Hello</strong></span></a>'),
    ).toEqual([
      {
        type: 'link',
        url: 'https://example.com',
        children: [{ type: 'text', text: 'Hello', marks: ['bold', { type: 'textColor', color: '#FF0000' }] }],
      },
    ]);
  });

  it('applies a nested same-type mark only once (no duplication)', () => {
    expect(
      htmlToInlineNodes('<strong><a href="https://example.com"><strong>Hello</strong></a></strong>'),
    ).toEqual([
      { type: 'link', url: 'https://example.com', children: [{ type: 'text', text: 'Hello', marks: ['bold'] }] },
    ]);
  });

  it('an inner same-type object mark replaces the outer one (innermost wins)', () => {
    expect(
      htmlToInlineNodes('<span style="color: #ff0000"><a href="https://example.com"><span style="color: #00FF00">x</span></a></span>'),
    ).toEqual([
      {
        type: 'link',
        url: 'https://example.com',
        children: [{ type: 'text', text: 'x', marks: [{ type: 'textColor', color: '#00FF00' }] }],
      },
    ]);
  });

  it('does not merge links with different urls', () => {
    expect(
      htmlToInlineNodes('<a href="https://a.example">A</a><a href="https://b.example">B</a>'),
    ).toEqual([
      { type: 'link', url: 'https://a.example', children: [{ type: 'text', text: 'A' }] },
      { type: 'link', url: 'https://b.example', children: [{ type: 'text', text: 'B' }] },
    ]);
  });

  it('round trips a link with a full mark set through HTML (uppercase color preserved, canonical order via normalizeMarks)', () => {
    const source: InlineNode[] = [
      {
        type: 'link' as const,
        url: 'https://example.com',
        children: [
          {
            type: 'text' as const,
            text: 'Hello',
            marks: [
              'bold',
              'underline',
              { type: 'textColor' as const, color: '#FF5733' },
              { type: 'fontSize' as const, value: 24 },
            ],
          },
        ],
      },
    ];
    const html = inlineNodesToHtml(source);
    expect(html).toBe(
      '<a href="https://example.com"><span style="color: #FF5733; font-size: 24px"><u><strong>Hello</strong></u></span></a>',
    );
    const parsed = htmlToInlineNodes(html);
    expect(parsed).toEqual([
      {
        type: 'link',
        url: 'https://example.com',
        children: [
          {
            type: 'text',
            text: 'Hello',
            marks: ['bold', 'underline', { type: 'textColor', color: '#FF5733' }, { type: 'fontSize', value: 24 }],
          },
        ],
      },
    ]);
  });
});

describe('merge of adjacent text nodes', () => {
  it('merges adjacent runs with identical legacy marks', () => {
    expect(htmlToInlineNodes('<strong>Hello</strong><strong> world</strong>')).toEqual([
      { type: 'text', text: 'Hello world', marks: ['bold'] },
    ]);
  });

  it('merges adjacent runs with identical textColor marks', () => {
    expect(
      htmlToInlineNodes('<span style="color: #ff5733">A</span><span style="color: #ff5733">B</span>'),
    ).toEqual([{ type: 'text', text: 'AB', marks: [{ type: 'textColor', color: '#ff5733' }] }]);
  });

  it('does NOT merge runs with different textColor marks', () => {
    expect(
      htmlToInlineNodes('<span style="color: #ff0000">A</span><span style="color: #00ff00">B</span>'),
    ).toEqual([
      { type: 'text', text: 'A', marks: [{ type: 'textColor', color: '#ff0000' }] },
      { type: 'text', text: 'B', marks: [{ type: 'textColor', color: '#00ff00' }] },
    ]);
  });

  it('does NOT merge runs with different fontSize marks', () => {
    expect(
      htmlToInlineNodes('<span style="font-size: 24px">A</span><span style="font-size: 28px">B</span>'),
    ).toEqual([
      { type: 'text', text: 'A', marks: [{ type: 'fontSize', value: 24 }] },
      { type: 'text', text: 'B', marks: [{ type: 'fontSize', value: 28 }] },
    ]);
  });

  it('does NOT merge across marks boundary with same color', () => {
    expect(
      htmlToInlineNodes('<span style="color: #ff5733">A</span><strong>B</strong>'),
    ).toEqual([
      { type: 'text', text: 'A', marks: [{ type: 'textColor', color: '#ff5733' }] },
      { type: 'text', text: 'B', marks: ['bold'] },
    ]);
  });

  it('merges inside link children', () => {
    expect(
      htmlToInlineNodes('<a href="https://x.ru"><strong>A</strong><strong>B</strong></a>'),
    ).toEqual([{ type: 'link', url: 'https://x.ru', children: [{ type: 'text', text: 'AB', marks: ['bold'] }] }]);
  });
});

describe('round-trip invariants', () => {
  it('AST → HTML → AST preserves textColor verbatim (#ff5733)', () => {
    const node = { type: 'text' as const, text: 'Привет', marks: [{ type: 'textColor' as const, color: '#ff5733' }] };
    const parsed = htmlToInlineNodes(inlineNodesToHtml([node]));
    expect(parsed).toEqual([node]);
    expect((parsed[0] as { marks: TextMark[] }).marks).toEqual([{ type: 'textColor', color: '#ff5733' }]);
  });

  it('AST → HTML → AST preserves uppercase #FF5733 without uncontrolled case changes', () => {
    const node = { type: 'text' as const, text: 'X', marks: [{ type: 'textColor' as const, color: '#FF5733' }] };
    const parsed = htmlToInlineNodes(inlineNodesToHtml([node]));
    expect(parsed).toEqual([node]);
  });

  it('AST → HTML → AST preserves a full mark set in canonical order', () => {
    const node: InlineNode = {
      type: 'text' as const,
      text: 'Привет',
      marks: [
        'inlineCode',
        'bold',
        'underline',
        { type: 'fontSize' as const, value: 24 },
        { type: 'textColor' as const, color: '#ff5733' },
      ],
    };
    const parsed = htmlToInlineNodes(inlineNodesToHtml([node]));
    expect(parsed).toEqual([
      {
        type: 'text',
        text: 'Привет',
        marks: [
          'bold',
          'underline',
          'inlineCode',
          { type: 'textColor', color: '#ff5733' },
          { type: 'fontSize', value: 24 },
        ],
      },
    ]);
  });

  it('round trips inlineCode + textColor', () => {
    const node = { type: 'text' as const, text: 'x', marks: ['inlineCode' as const, { type: 'textColor' as const, color: '#123ABC' }] };
    expect(htmlToInlineNodes(inlineNodesToHtml([node]))).toEqual([node]);
  });

  it('round trips inlineCode + fontSize', () => {
    const node = { type: 'text' as const, text: 'x', marks: ['inlineCode' as const, { type: 'fontSize' as const, value: 32 }] };
    expect(htmlToInlineNodes(inlineNodesToHtml([node]))).toEqual([node]);
  });

  it('round trips block children with object marks', () => {
    const children = [
      {
        type: 'paragraph' as const,
        children: [
          { type: 'text' as const, text: 'Привет', marks: [{ type: 'textColor' as const, color: '#ff5733' }] },
        ],
      },
    ];
    expect(htmlToBlockChildren(blockChildrenToHtml(children))).toEqual(children);
  });

  it('AST → HTML → DOM mutation → AST (contentEditable-like normalization)', () => {
    const container = document.createElement('div');
    container.innerHTML = inlineNodesToHtml([
      { type: 'text', text: 'Привет', marks: [{ type: 'textColor', color: '#ff5733' }, { type: 'fontSize', value: 24 }] },
    ]);
    const span = container.querySelector('span');
    expect(span).not.toBeNull();
    // Browser rewrites the style (e.g. after inline style toggle):
    span!.style.color = 'rgb(255, 87, 51)';
    span!.style.fontSize = '24px';
    const parsed = htmlToInlineNodes(container.innerHTML);
    expect(parsed).toEqual([
      {
        type: 'text',
        text: 'Привет',
        marks: [
          { type: 'textColor', color: '#ff5733' },
          { type: 'fontSize', value: 24 },
        ],
      },
    ]);
  });
});

describe('HTML → AST', () => {
  it('round trips simple text', () => {
    const nodes = htmlToInlineNodes('<strong>жирный</strong><em>курсив</em>');
    expect(nodes).toEqual([
      { type: 'text', text: 'жирный', marks: ['bold'] },
      { type: 'text', text: 'курсив', marks: ['italic'] },
    ]);
  });

  it('parses links into link nodes', () => {
    const nodes = htmlToInlineNodes('<a href="https://x.ru">link</a>');
    expect(nodes).toEqual([
      { type: 'link', url: 'https://x.ru', children: [{ type: 'text', text: 'link' }] },
    ]);
  });

  it('round trips paragraphs', () => {
    const html = '<p>один</p><p>два</p>';
    const children = htmlToBlockChildren(html);
    expect(children).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: 'один' }] },
      { type: 'paragraph', children: [{ type: 'text', text: 'два' }] },
    ]);
  });

  it('emptyParagraph produces a paragraph with no children', () => {
    expect(emptyParagraph()).toEqual({ type: 'paragraph', children: [] });
  });

  it('escapes < at render time but stores plain text in AST', () => {
    const children = htmlToBlockChildren('<p>2 &lt; 3</p>');
    expect(children[0]).toEqual({ type: 'paragraph', children: [{ type: 'text', text: '2 < 3' }] });
  });
});

describe('inline-icon carries NO label text (icon-only contract)', () => {
  it('AST → HTML serializes the icon as an image-only span (no label, no colon)', () => {
    const html = inlineNodeToHtml({ type: 'inline-icon', id: 'icon_1', iconId: 'lightbulb' });
    expect(html).toContain('class="inline-icon"');
    expect(html).toContain('<img');
    expect(html).not.toContain('Лампочка');
    expect(html).not.toContain('Идея');
    expect(html).toMatch(/<\/span>$/);
  });

  it('icon HTML → AST yields exactly one childless inline-icon node', () => {
    const nodes = htmlToInlineNodes(
      '<span class="inline-icon" data-icon-id="lightbulb" data-instance-id="icon_1" contenteditable="false">' +
        '<img src="/assets/third-party/fluent-emoji/lightbulb/3d.png" alt="" aria-hidden="true"></span>',
    );
    expect(nodes).toEqual([{ type: 'inline-icon', id: 'icon_1', iconId: 'lightbulb' }]);
    expect(nodes[0]).not.toHaveProperty('children');
  });

  it('round trips an icon through HTML → AST → HTML without gaining text', () => {
    const once = inlineNodeToHtml({ type: 'inline-icon', id: 'icon_1', iconId: 'star' });
    const back = htmlToInlineNodes(once);
    expect(back).toEqual([{ type: 'inline-icon', id: 'icon_1', iconId: 'star' }]);
    expect(inlineNodesToHtml(back)).toBe(once);
  });
});