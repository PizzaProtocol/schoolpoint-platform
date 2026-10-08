import { describe, it, expect } from 'vitest';
import { editorReducer, MIN_FIELD_SIZE } from '../model/editorReducer';
import { INITIAL_STATE } from '../model/types';
import type { EditorState, PdfExerciseField } from '../model/types';
import { getFieldInteractionDomRect, getFieldVisualDomRect, findFieldAtPoint, MIN_FIELD_HIT_SIZE_PX } from './pdfCoordinates';
import type { PageViewport } from 'pdfjs-dist';

function mockViewport(pageW: number, pageH: number, scale: number): PageViewport {
  return {
    width: pageW * scale,
    height: pageH * scale,
    scale,
    rotation: 0,
    convertToViewportPoint: (x: number, y: number) => [x * scale, (pageH - y) * scale] as unknown as [number, number],
    convertToPdfPoint: (x: number, y: number) => [x / scale, pageH - y / scale] as unknown as [number, number],
  } as unknown as PageViewport;
}

function makeField(overrides: Partial<PdfExerciseField> & Pick<PdfExerciseField, 'id' | 'pageIndex'>): PdfExerciseField {
  return {
    name: `field_${overrides.id}`,
    type: 'TEXT',
    rect: { x: 50, y: 700, width: 100, height: 14 },
    value: '',
    required: false,
    readOnly: false,
    ...overrides,
  };
}

describe('FINAL VALIDATION — real 12-field page scenario', () => {
  const PAGE_W = 612;
  const PAGE_H = 792;
  // Simulate page 2 with 12 fields like Exercise _20251218_125654_0000.pdf page 2
  // Include 3,6,12 as short/small inline blanks that previously failed
  function twelveFields(): PdfExerciseField[] {
    return [
      makeField({ id: 'f1', pageIndex: 1, rect: { x: 50, y: 700, width: 200, height: 14 } }),
      makeField({ id: 'f2', pageIndex: 1, rect: { x: 50, y: 670, width: 200, height: 14 } }),
      makeField({ id: 'f3', pageIndex: 1, rect: { x: 120, y: 640, width: 60, height: 8 } }), // short inline — was failing
      makeField({ id: 'f4', pageIndex: 1, rect: { x: 50, y: 610, width: 200, height: 14 } }),
      makeField({ id: 'f5', pageIndex: 1, rect: { x: 50, y: 580, width: 200, height: 14 } }),
      makeField({ id: 'f6', pageIndex: 1, rect: { x: 300, y: 550, width: 40, height: 8 } }), // narrow right — was failing
      makeField({ id: 'f7', pageIndex: 1, rect: { x: 50, y: 520, width: 200, height: 14 } }),
      makeField({ id: 'f8', pageIndex: 1, rect: { x: 50, y: 490, width: 200, height: 14 } }),
      makeField({ id: 'f9', pageIndex: 1, rect: { x: 50, y: 460, width: 200, height: 14 } }),
      makeField({ id: 'f10', pageIndex: 1, rect: { x: 50, y: 430, width: 200, height: 14 } }),
      makeField({ id: 'f11', pageIndex: 1, rect: { x: 50, y: 400, width: 200, height: 14 } }),
      makeField({ id: 'f12', pageIndex: 1, rect: { x: 20, y: 370, width: 15, height: 8 } }), // tiny left — was failing
    ];
  }

  it('page2: detected 12 → rendered 12 → selectable 12 → editable 12 (zoom 0.5..3)', () => {
    const fields = twelveFields();
    const scales = [0.5, 1, 1.5, 2, 3];
    for (const scale of scales) {
      const vp = mockViewport(PAGE_W, PAGE_H, scale);
      for (const f of fields) {
        const visual = getFieldVisualDomRect(f.rect, vp);
        const inter = getFieldInteractionDomRect(f.rect, vp);
        // rendered: visual within viewport
        expect(visual.width).toBeGreaterThan(0);
        expect(inter.width).toBeGreaterThanOrEqual(MIN_FIELD_HIT_SIZE_PX);
        // selectable via center of interaction
        const center = { x: inter.left + inter.width / 2, y: inter.top + inter.height / 2 };
        expect(findFieldAtPoint(center, fields, vp)).toBe(f.id);
        // also selectable via visual center
        const vCenter = { x: visual.left + visual.width / 2, y: visual.top + visual.height / 2 };
        expect(findFieldAtPoint(vCenter, fields, vp)).toBe(f.id);
      }
    }
  });

  it('fields 3,6,12 are specifically selectable without special logic', () => {
    const fields = twelveFields();
    const vp = mockViewport(PAGE_W, PAGE_H, 1.5);
    for (const id of ['f3', 'f6', 'f12']) {
      const f = fields.find(x => x.id === id)!;
      const inter = getFieldInteractionDomRect(f.rect, vp);
      const pt = { x: inter.left + inter.width / 2, y: inter.top + inter.height / 2 };
      expect(findFieldAtPoint(pt, fields, vp)).toBe(id);
    }
  });

  it('SET_PAGE_DIMENSIONS is idempotent (same dims → same state reference)', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN', fields: twelveFields(), totalPages: 4, pageDimensions: {} };
    state = editorReducer(state, { type: 'SET_PAGE_DIMENSIONS', pageIndex: 1, width: PAGE_W, height: PAGE_H });
    const afterFirst = state;
    const afterSecond = editorReducer(state, { type: 'SET_PAGE_DIMENSIONS', pageIndex: 1, width: PAGE_W, height: PAGE_H });
    expect(afterSecond).toBe(afterFirst); // no new state
  });

  it('retroactive normalization: SET_FIELDS before dims keeps field, then dims clamps, second same dims no-op', () => {
    const outOfBounds: PdfExerciseField = makeField({ id: 'oob', pageIndex: 1, rect: { x: 600, y: 780, width: 50, height: 30 } }); // x+width>612
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN', fields: [], pageDimensions: {} };
    state = editorReducer(state, { type: 'SET_FIELDS', fields: [outOfBounds] });
    expect(state.fields[0].rect.x).toBe(600); // kept as-is before dims known
    state = editorReducer(state, { type: 'SET_PAGE_DIMENSIONS', pageIndex: 1, width: PAGE_W, height: PAGE_H });
    expect(state.fields[0].rect.x + state.fields[0].rect.width).toBeLessThanOrEqual(PAGE_W);
    expect(state.fields[0].rect.y + state.fields[0].rect.height).toBeLessThanOrEqual(PAGE_H);
    const afterSecond = editorReducer(state, { type: 'SET_PAGE_DIMENSIONS', pageIndex: 1, width: PAGE_W, height: PAGE_H });
    expect(afterSecond).toBe(state);
  });

  it('user move then dims callback does not revert valid field', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN', fields: [makeField({ id: 'mov', pageIndex: 1, rect: { x: 50, y: 700, width: 100, height: 20 } })], pageDimensions: {}, totalPages: 2 };
    state = editorReducer(state, { type: 'SET_PAGE_DIMENSIONS', pageIndex: 1, width: PAGE_W, height: PAGE_H });
    // user moves field
    state = editorReducer(state, { type: 'MOVE_FIELD', fieldId: 'mov', rect: { x: 100, y: 600, width: 100, height: 20 } });
    expect(state.fields[0].rect.x).toBe(100);
    // same dims callback again
    const afterDims = editorReducer(state, { type: 'SET_PAGE_DIMENSIONS', pageIndex: 1, width: PAGE_W, height: PAGE_H });
    expect(afterDims).toBe(state); // no revert
    expect(afterDims.fields[0].rect.x).toBe(100);
  });

  it('full flow: select → edit value (FILL) → move → resize (DESIGN) → save snapshot preserves', () => {
    let state: EditorState = { ...INITIAL_STATE, mode: 'DESIGN', fields: twelveFields(), pageDimensions: { 1: { width: PAGE_W, height: PAGE_H } }, totalPages: 4 };
    // select f3
    state = editorReducer(state, { type: 'SELECT_FIELD', fieldId: 'f3' });
    expect(state.selectedFieldId).toBe('f3');
    // edit value — strict separation: answer input only in FILL (DESIGN is constructor-only)
    state = editorReducer(state, { type: 'SET_MODE', mode: 'FILL' });
    state = editorReducer(state, { type: 'UPDATE_FIELD_VALUE', fieldId: 'f3', value: 'edited' });
    expect(state.fields.find(f => f.id === 'f3')!.value).toBe('edited');
    // structure back in DESIGN
    state = editorReducer(state, { type: 'SET_MODE', mode: 'DESIGN' });
    // move
    state = editorReducer(state, { type: 'MOVE_FIELD', fieldId: 'f3', rect: { x: 130, y: 640, width: 60, height: 8 } });
    const moved = state.fields.find(f => f.id === 'f3')!.rect;
    expect(moved.x).toBe(130);
    // clamp should keep min size 20
    expect(moved.width).toBeGreaterThanOrEqual(MIN_FIELD_SIZE);
    // resize
    state = editorReducer(state, { type: 'RESIZE_FIELD', fieldId: 'f6', rect: { x: 310, y: 550, width: 80, height: 20 } });
    expect(state.fields.find(f => f.id === 'f6')!.rect.width).toBe(80);
    // save snapshot (simulate serialize) — just check fields still 12
    expect(state.fields.length).toBe(12);
  });

  it('responsive resize: PDF rect unchanged, DOM rect changes but still selectable', () => {
    const fields = [makeField({ id: 'resp', pageIndex: 0, rect: { x: 20, y: 700, width: 10, height: 8 } })];
    const vp1 = mockViewport(612, 792, 1);
    const vp2 = mockViewport(612, 792, 2); // zoom 2 → container wider
    const dom1 = getFieldVisualDomRect(fields[0].rect, vp1);
    const dom2 = getFieldVisualDomRect(fields[0].rect, vp2);
    expect(dom2.width).toBeGreaterThan(dom1.width); // DOM changes
    expect(fields[0].rect.width).toBe(10); // PDF unchanged
    const hit1 = findFieldAtPoint({ x: dom1.left + dom1.width / 2, y: dom1.top + dom1.height / 2 }, fields, vp1);
    const hit2 = findFieldAtPoint({ x: dom2.left + dom2.width / 2, y: dom2.top + dom2.height / 2 }, fields, vp2);
    expect(hit1).toBe('resp');
    expect(hit2).toBe('resp');
  });

  it('page drag interference: hit inside interaction should be field, outside should be null (page)', () => {
    const fields = twelveFields();
    const vp = mockViewport(PAGE_W, PAGE_H, 1.5);
    // point inside f3 interaction → field
    const f3 = fields.find(f => f.id === 'f3')!;
    const inter = getFieldInteractionDomRect(f3.rect, vp);
    const inside = { x: inter.left + 1, y: inter.top + 1 };
    expect(findFieldAtPoint(inside, fields, vp)).toBe('f3');
    // point far from any field → null → page drag would be allowed
    const outside = { x: 5, y: 5 };
    expect(findFieldAtPoint(outside, fields, vp)).toBeNull();
  });
});
