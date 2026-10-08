/**
 * One-click AUDIO flow: the palette/canvas toolbar creates an empty AUDIO
 * block and asks its editor to open the file picker immediately, so the user
 * does not need a second click inside the block.
 *
 * Mirrors `imagePickRequest` (same single-shot, module-scoped semantics) but
 * stays a separate module so the existing IMAGE flow is untouched.
 *
 * The editor mounts after the toolbar click handler runs, so the request is
 * stored (not dispatched as an event) and consumed once by the matching
 * editor. The programmatic `input.click()` still falls inside the transient
 * user activation of the original click.
 */

let pendingBlockId: string | null = null;

/** Toolbar side: request an immediate file picker for the new block. */
export function requestAudioPick(blockId: string): void {
  pendingBlockId = blockId;
}

/**
 * Editor side: returns `true` once when a pick was requested for this block
 * (e.g. on mount). Subsequent calls return `false`.
 */
export function consumeAudioPick(blockId: string): boolean {
  if (pendingBlockId === blockId) {
    pendingBlockId = null;
    return true;
  }
  return false;
}