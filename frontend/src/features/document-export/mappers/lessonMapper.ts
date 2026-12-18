/**
 * Lesson → ExportDocument mapper.
 *
 * Converts lesson blocks (from the editor store) into the canonical
 * ExportDocument model. Assets are resolved to data: URIs for
 * self-contained PDF output.
 */

import type {
  LessonBlock,
  InlineNode,
  BlockChildNode,
  InlineTextNode,
  ListNode,
  ListItemNode,
} from '../../lesson-editor/model/types';
import { CALLOUT_DEFINITIONS } from '../../lesson-editor/model/calloutRegistry';
import { INLINE_ICONS } from '../../lesson-editor/model/inlineIconRegistry';
import type {
  ExportLessonDocument,
  ExportLessonBlock,
  ExportBlockChild,
  ExportInlineNode,
  ExportInlineMark,
  ExportTextNode,
  ExportListItem,
  ExportListNode,
} from '../types/ExportDocument';
import { resolveAssetToDataUrl } from '../assetResolver';

/* ── Inline node mapping ────────────────────────────────────────────────── */

function mapInlineMark(mark: unknown): ExportInlineMark | null {
  if (typeof mark === 'string') {
    if (mark === 'bold' || mark === 'italic' || mark === 'underline' ||
        mark === 'strikethrough' || mark === 'inlineCode') {
      return mark;
    }
    return null;
  }
  if (typeof mark === 'object' && mark !== null) {
    const m = mark as { type?: string; color?: string; value?: number };
    if (m.type === 'textColor' && typeof m.color === 'string') {
      return { type: 'textColor', color: m.color };
    }
    if (m.type === 'fontSize' && typeof m.value === 'number') {
      return { type: 'fontSize', value: m.value };
    }
  }
  return null;
}

function mapTextNode(node: InlineTextNode): ExportTextNode {
  const n: ExportTextNode = { type: 'text', text: node.text };
  if (node.marks?.length) {
    const marks: ExportInlineMark[] = [];
    for (const m of node.marks) {
      const mapped = mapInlineMark(m);
      if (mapped) marks.push(mapped);
    }
    if (marks.length) n.marks = marks;
  }
  return n;
}

function mapInlineNode(node: InlineNode): ExportInlineNode | null {
  if (node.type === 'text') return mapTextNode(node);
  if (node.type === 'link') {
    return {
      type: 'link',
      url: node.url,
      children: node.children.map(mapTextNode),
    };
  }
  if (node.type === 'inline-answer') {
    return { type: 'text', text: '___' };
  }
  if (node.type === 'inline-highlight') {
    const iconDef = INLINE_ICONS.find((ic) => ic.id === node.variant);
    const label = iconDef?.label ?? node.variant;
    return { type: 'text', text: `[${label}] ` };
  }
  if (node.type === 'inline-icon') {
    const iconDef = INLINE_ICONS.find((ic) => ic.id === node.iconId);
    return { type: 'text', text: iconDef?.label ?? '' };
  }
  return null;
}

function mapBlockChild(child: BlockChildNode): ExportBlockChild | null {
  if (child.type === 'paragraph') {
    const children = child.children
      .map(mapInlineNode)
      .filter((n): n is ExportInlineNode => n !== null);
    if (children.length === 0) {
      return { type: 'paragraph', children: [{ type: 'text', text: '' }] };
    }
    return { type: 'paragraph', children };
  }
  if (child.type === 'list') {
    const items: ExportListItem[] = child.items.map((item) => ({
      type: 'list-item',
      children: mapChildren(item.children),
    }));
    return { type: 'list', ordered: child.ordered, items };
  }
  return mapInlineNode(child);
}

function mapChildren(children: BlockChildNode[]): ExportBlockChild[] {
  return children
    .map(mapBlockChild)
    .filter((c): c is ExportBlockChild => c !== null);
}

function mapInlineNodes(nodes: InlineNode[]): ExportInlineNode[] {
  return nodes
    .map(mapInlineNode)
    .filter((n): n is ExportInlineNode => n !== null);
}

/* ── Block mapping ──────────────────────────────────────────────────────── */

async function mapBlock(
  block: LessonBlock,
): Promise<ExportLessonBlock | null> {
  switch (block.type) {
    case 'TEXT':
      return {
        type: 'text',
        id: block.id,
        children: mapChildren(block.data.children),
      };
    case 'HEADING':
      return {
        type: 'heading',
        id: block.id,
        level: block.data.level,
        children: mapInlineNodes(block.data.children),
      };
    case 'QUOTE':
      return {
        type: 'quote',
        id: block.id,
        children: mapChildren(block.data.children),
      };
    case 'CALLOUT': {
      const def = CALLOUT_DEFINITIONS[block.data.variant];
      const iconDataUrl = await resolveAssetToDataUrl(def?.asset ?? '');
      return {
        type: 'callout',
        id: block.id,
        variant: block.data.variant,
        label: def?.label ?? block.data.variant,
        iconDataUrl,
        children: mapChildren(block.data.children),
      };
    }
    case 'DIVIDER':
      return { type: 'divider', id: block.id };
    case 'MATH':
      return { type: 'math', id: block.id, latex: block.data.latex };
    case 'YOUTUBE':
      return {
        type: 'youtube',
        id: block.id,
        url: block.data.url,
        videoId: block.data.videoId,
      };
    case 'IMAGE': {
      const src = await resolveAssetToDataUrl(block.data.assetId);
      return {
        type: 'image',
        id: block.id,
        src,
        alt: block.data.alt,
        caption: block.data.caption,
      };
    }
    case 'FILE':
      return {
        type: 'file',
        id: block.id,
        title: block.data.title ?? 'Файл',
      };
    default:
      return null;
  }
}

/**
 * Map a lesson's blocks into the canonical ExportDocument.
 *
 * @param title - Lesson title
 * @param blocks - Editor blocks from the lesson store
 */
export async function mapLessonToExportDocument(
  title: string,
  blocks: LessonBlock[],
): Promise<ExportLessonDocument> {
  const mappedBlocks: ExportLessonBlock[] = [];

  for (const block of blocks) {
    const mapped = await mapBlock(block);
    if (mapped) {
      mappedBlocks.push(mapped);
    }
  }

  return {
    kind: 'lesson',
    title,
    blocks: mappedBlocks,
  };
}
