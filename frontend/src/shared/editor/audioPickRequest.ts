let pendingBlockId: string | null = null;
let pendingSource: 'upload' | 'existing' | null = null;
let pendingFile: File | null = null;
const listeners = new Set<(blockId: string, source: 'upload' | 'existing') => void>();

export function subscribeAudioSource(listener: (blockId: string, source: 'upload' | 'existing') => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function requestAudioPick(blockId?: string, source: 'upload' | 'existing' = 'upload'): void {
  pendingSource = source;
  if (blockId) {
    pendingBlockId = blockId;
    listeners.forEach((l) => l(blockId, source));
  } else {
    pendingBlockId = null;
  }
}

let pendingFileTimestamp = 0;

export function setPendingAudioFile(file: File): void {
  pendingFile = file;
  pendingFileTimestamp = Date.now();
}

export function consumePendingAudioFile(): File | null {
  if (pendingFile && Date.now() - pendingFileTimestamp < 5000) {
    const f = pendingFile;
    setTimeout(() => { pendingFile = null; }, 500);
    return f;
  }
  return null;
}

export function consumeAudioPick(blockId?: string): boolean {
  if (pendingSource === 'upload' && (pendingBlockId === null || pendingBlockId === blockId)) {
    pendingSource = null;
    return true;
  }
  return false;
}

export function consumeExistingAudioPick(blockId?: string): boolean {
  if (pendingSource === 'existing' && (pendingBlockId === null || pendingBlockId === blockId)) {
    pendingSource = null;
    return true;
  }
  return false;
}
