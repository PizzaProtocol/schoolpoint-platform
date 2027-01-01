/**
 * Pure ordering utilities for the question condition blocks.
 *
 * Question condition blocks live in one linear array (`contentBlocks`): the
 * array order is the layout order, block ids/data are preserved, and there are
 * no canvas coordinates. Reordering must never touch gap markers or the
 * right-side correct answers keyed by block id.
 */

export type BlockMoveDirection = 'up' | 'down';

/**
 * Move an element from `fromIndex` to `toIndex` without mutating the input.
 * Out-of-range indexes and a no-op move return the original array reference.
 */
export function reorderBlocks<T>(
  blocks: T[],
  fromIndex: number,
  toIndex: number,
): T[] {
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex === toIndex ||
    fromIndex < 0 ||
    fromIndex >= blocks.length ||
    toIndex < 0 ||
    toIndex >= blocks.length
  ) {
    return blocks;
  }

  const next = blocks.slice();
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Move a block with the given id one step up or down in the block array.
 * Unknown ids and moves past the first/last position are no-ops.
 */
export function moveBlock<T extends { id: string }>(
  blocks: T[],
  blockId: string,
  direction: BlockMoveDirection,
): T[] {
  const fromIndex = blocks.findIndex((block) => block.id === blockId);
  if (fromIndex === -1) return blocks;
  const toIndex = direction === 'up' ? fromIndex - 1 : fromIndex + 1;
  return reorderBlocks(blocks, fromIndex, toIndex);
}

export interface BlockFlowSegment<T extends { id: string }> {
  kind: 'editable' | 'media';
  /** Stable React key tied to block id(s), never to the array index. */
  key: string;
  startIndex: number;
  endIndex: number;
  blocks: T[];
}

/**
 * Split a linear block array into ordered flow segments: editable runs
 * (TEXT/INPUT/MATH in FILL_GAPS) and neutral single media blocks (YOUTUBE /
 * IMAGE). Segment keys are derived from block ids (media id or the preceding
 * media id), so editing text inside a run does not remount its editor.
 */
export function splitBlockFlow<T extends { id: string }>(
  blocks: T[],
  isMedia: (block: T) => boolean,
): BlockFlowSegment<T>[] {
  const segments: BlockFlowSegment<T>[] = [];
  let editable: T[] = [];
  let editableStart = 0;
  let previousMediaId: string | null = null;

  const flushEditable = (endIndex: number): void => {
    if (editable.length === 0) return;
    const firstId = editable[0]?.id ?? 'empty';
    segments.push({
      kind: 'editable',
      key: previousMediaId ? `editable:${previousMediaId}` : `editable:start:${firstId}`,
      startIndex: editableStart,
      endIndex,
      blocks: editable,
    });
    editable = [];
  };

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (isMedia(block)) {
      flushEditable(index - 1);
      segments.push({
        kind: 'media',
        key: `media:${block.id}`,
        startIndex: index,
        endIndex: index,
        blocks: [block],
      });
      previousMediaId = block.id;
      editableStart = index + 1;
    } else {
      if (editable.length === 0) {
        editableStart = index;
      }
      editable.push(block);
    }
  }
  flushEditable(blocks.length - 1);

  return segments;
}

/**
 * Move a whole flow segment (an editable run or a single media block) past its
 * adjacent segment. The unified array is reordered as a sequence of blocks,
 * preserving every block object/id/data and therefore all gap markers and
 * right-panel answers.
 */
export function moveFlowSegment<T extends { id: string }>(
  blocks: T[],
  segments: BlockFlowSegment<T>[],
  segmentKey: string,
  direction: BlockMoveDirection,
): T[] {
  const currentIndex = segments.findIndex((segment) => segment.key === segmentKey);
  if (currentIndex === -1) return blocks;

  const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
  if (targetIndex < 0 || targetIndex >= segments.length) return blocks;

  const current = segments[currentIndex];
  const target = segments[targetIndex];

  if (direction === 'up') {
    // target is immediately before current
    return [
      ...blocks.slice(0, target.startIndex),
      ...current.blocks,
      ...target.blocks,
      ...blocks.slice(current.endIndex + 1),
    ];
  }

  // target is immediately after current
  return [
    ...blocks.slice(0, current.startIndex),
    ...target.blocks,
    ...current.blocks,
    ...blocks.slice(target.endIndex + 1),
  ];
}
