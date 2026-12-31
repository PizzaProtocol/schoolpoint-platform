export const NEW_BLOCK_GAP = 24;
export const CANVAS_PADDING_X = 40;
export const CANVAS_PADDING_Y = 40;
export const FALLBACK_BLOCK_HEIGHT = 160;

export interface LayoutableBlock {
  position?: { x?: number; y?: number } | null;
  size?: { width?: number; height?: number } | null;
  data?: unknown;
}

export interface BlockSize {
  width: number;
  height: number;
}

export interface ComputeNewBlockPositionOptions {
  gap?: number;
  alignX?: number;
  fallbackHeight?: number;
}

function getBlockX(block: LayoutableBlock): number {
  return typeof block.position?.x === 'number' && Number.isFinite(block.position.x)
    ? block.position.x
    : CANVAS_PADDING_X;
}

function getBlockY(block: LayoutableBlock): number {
  return typeof block.position?.y === 'number' && Number.isFinite(block.position.y)
    ? block.position.y
    : CANVAS_PADDING_Y;
}

function getBlockHeight(block: LayoutableBlock, fallbackHeight: number): number {
  const data =
    typeof block.data === 'object' && block.data !== null
      ? (block.data as { width?: unknown; height?: unknown })
      : null;
  const dataHeight = data?.height;
  if (typeof dataHeight === 'number' && Number.isFinite(dataHeight) && dataHeight > 0) {
    return dataHeight;
  }
  const sizeHeight = block.size?.height;
  if (typeof sizeHeight === 'number' && Number.isFinite(sizeHeight) && sizeHeight > 0) {
    return sizeHeight;
  }
  return fallbackHeight;
}

export function computeNewBlockPosition(
  existingBlocks: ReadonlyArray<LayoutableBlock>,
  newBlockSize: BlockSize,
  options?: ComputeNewBlockPositionOptions,
): { x: number; y: number } {
  void newBlockSize;
  const gap = options?.gap ?? NEW_BLOCK_GAP;
  const fallbackHeight = options?.fallbackHeight ?? FALLBACK_BLOCK_HEIGHT;

  if (existingBlocks.length === 0) {
    return {
      x: options?.alignX ?? CANVAS_PADDING_X,
      y: CANVAS_PADDING_Y,
    };
  }

  let bottomY = -Infinity;
  let minX = Infinity;

  for (const block of existingBlocks) {
    const x = getBlockX(block);
    const y = getBlockY(block);
    const height = getBlockHeight(block, fallbackHeight);

    if (x < minX) minX = x;
    if (y + height > bottomY) bottomY = y + height;
  }

  return {
    x: options?.alignX ?? (Number.isFinite(minX) ? minX : CANVAS_PADDING_X),
    y: (Number.isFinite(bottomY) ? bottomY : CANVAS_PADDING_Y) + gap,
  };
}
