/**
 * Block Registry bootstrap: registers every built-in block definition.
 * Importing this module is a side effect of the editor module graph.
 *
 * NOTE: Registration is lazy — `ensureBlocksRegistered()` must be called
 * before any registry lookup. This avoids TDZ issues caused by circular
 * dependencies between block definitions and the editor store.
 */

import { defineBlock, setBuiltinRegistrar } from './blockRegistry';
import { textBlockDefinition } from '../blocks/text/TextBlock';
import { headingBlockDefinition } from '../blocks/heading/HeadingBlock';
import { quoteBlockDefinition } from '../blocks/quote/QuoteBlock';
import { calloutBlockDefinition } from '../blocks/callout/CalloutBlock';
import { dividerBlockDefinition } from '../blocks/divider/DividerBlock';
import { mathBlockDefinition } from '../blocks/math/MathBlock';
import { youtubeBlockDefinition } from '../blocks/youtube/YoutubeBlock';
import { imageBlockDefinition } from '../blocks/image/ImageBlock';
import { fileBlockDefinition } from '../blocks/file/FileBlock';
import { audioBlockDefinition } from '../blocks/audio/AudioBlock';
import { pdfBlockDefinition } from '../blocks/pdf/PdfBlock';
import { epubBlockDefinition } from '../blocks/epub/EpubBlock';
import { drawingBlockDefinition } from '../blocks/drawing/DrawingBlock';
import { activityReferenceBlockDefinition } from '../blocks/activity-reference/ActivityReferenceBlock';
import { questionReferenceBlockDefinition } from '../blocks/question-reference/QuestionReferenceBlock';
import { stickyNoteBlockDefinition } from '../blocks/sticky-note/StickyNoteBlockDefinition';

let _registeredDefinitions: readonly (typeof textBlockDefinition | typeof headingBlockDefinition | typeof quoteBlockDefinition | typeof calloutBlockDefinition | typeof dividerBlockDefinition | typeof mathBlockDefinition | typeof youtubeBlockDefinition | typeof imageBlockDefinition | typeof fileBlockDefinition | typeof audioBlockDefinition | typeof pdfBlockDefinition | typeof epubBlockDefinition | typeof drawingBlockDefinition | typeof activityReferenceBlockDefinition | typeof questionReferenceBlockDefinition | typeof stickyNoteBlockDefinition)[] | null = null;

/**
 * Lazily-built ordered definitions list. Accessing this after all block
 * imports have resolved avoids the TDZ race with circular module imports.
 */
export function getRegisteredDefinitions() {
  if (_registeredDefinitions === null) {
    _registeredDefinitions = [
      textBlockDefinition,
      headingBlockDefinition,
      quoteBlockDefinition,
      calloutBlockDefinition,
      dividerBlockDefinition,
      mathBlockDefinition,
      youtubeBlockDefinition,
      imageBlockDefinition,
      fileBlockDefinition,
      audioBlockDefinition,
      pdfBlockDefinition,
      epubBlockDefinition,
      drawingBlockDefinition,
      activityReferenceBlockDefinition,
      questionReferenceBlockDefinition,
      stickyNoteBlockDefinition,
    ] as const;
  }
  return _registeredDefinitions;
}

/**
 * @deprecated Use `getRegisteredDefinitions()` instead to avoid TDZ issues.
 */
export const REGISTERED_DEFINITIONS: readonly typeof textBlockDefinition[] = [] as const;

export {
  textBlockDefinition,
  headingBlockDefinition,
  quoteBlockDefinition,
  calloutBlockDefinition,
  dividerBlockDefinition,
  mathBlockDefinition,
  youtubeBlockDefinition,
  imageBlockDefinition,
  fileBlockDefinition,
  audioBlockDefinition,
  pdfBlockDefinition,
  epubBlockDefinition,
  drawingBlockDefinition,
  activityReferenceBlockDefinition,
  questionReferenceBlockDefinition,
  stickyNoteBlockDefinition,
};

/**
 * Single explicit registration point for all built-in block definitions.
 * Called once at module load (the editor module graph imports this module)
 * and available for tests to re-register after `resetRegistry`. Registration
 * order equals `getRegisteredDefinitions()` order, which is the palette order.
 *
 * The calls are written out explicitly (no loop) so that each `defineBlock`
 * call infers its own concrete `TType` from the definition literal — a loop
 * variable would collapse to the union and lose the type correlation.
 *
 * Adding a block type = add its definition to `getRegisteredDefinitions()` and
 * the matching call here; creation, rendering, editor and palette follow
 * automatically.
 */
export function registerAllBlocks(): void {
  defineBlock(textBlockDefinition);
  defineBlock(headingBlockDefinition);
  defineBlock(quoteBlockDefinition);
  defineBlock(calloutBlockDefinition);
  defineBlock(dividerBlockDefinition);
  defineBlock(mathBlockDefinition);
  defineBlock(youtubeBlockDefinition);
  defineBlock(imageBlockDefinition);
  defineBlock(fileBlockDefinition);
  defineBlock(audioBlockDefinition);
  defineBlock(pdfBlockDefinition);
  defineBlock(epubBlockDefinition);
  defineBlock(drawingBlockDefinition);
  defineBlock(activityReferenceBlockDefinition);
  defineBlock(questionReferenceBlockDefinition);
  defineBlock(stickyNoteBlockDefinition);
}

let _blocksRegistered = false;

/**
 * Ensures all built-in block definitions are registered. Idempotent —
 * subsequent calls are a no-op. Must be called before any registry lookup
 * (createBlock, getBlockDefinition, etc.) in production code.
 */
export function ensureBlocksRegistered(): void {
  if (!_blocksRegistered) {
    _blocksRegistered = true;
    registerAllBlocks();
  }
}

// Plug the built-in bootstrap into the registry so ITS lookups resolve
// definitions even when no store mutation ran first (a page load that
// restores an existing document never calls `insertBlockAt`, so
// `ensureBlocksRegistered` would otherwise not run before the first
// `getEditorAny` / `renderBlock` / palette read). Only a function reference
// is stored here — the actual registration is deferred to lookup time, which
// keeps this import cycle TDZ-safe.
setBuiltinRegistrar(ensureBlocksRegistered);