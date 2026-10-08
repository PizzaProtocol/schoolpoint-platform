/**
 * One-click IMAGE flow: the palette/canvas toolbar creates an empty IMAGE
 * block and asks its editor to open the file picker immediately, so the user
 * does not need a second click inside the block.
 *
 * The editor mounts after the toolbar click handler runs, so the request is
 * stored (not dispatched as an event) and consumed once by the matching
 * editor. The programmatic `input.click()` still falls inside the transient
 * user activation of the original click.
 */

let pendingBlockId: string | null = null;

/** Toolbar side: request an immediate file picker for the new block. */
export function requestImagePick(blockId: string): void {
  pendingBlockId = blockId;
}

/**
 * Editor side: returns `true` once when a pick was requested for this block
 * (e.g. on mount). Subsequent calls return `false`.
 */
export function consumeImagePick(blockId: string): boolean {
  if (pendingBlockId === blockId) {
    pendingBlockId = null;
    return true;
  }
  return false;
}
