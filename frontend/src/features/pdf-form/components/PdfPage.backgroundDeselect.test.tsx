import { describe, it, expect } from 'vitest';
import { isBackgroundDeselectTarget } from './PdfPage';

/**
 * Unit contract for the DESIGN background-deselect decision.
 *
 * Regression for the select flicker: selecting a field mounts the properties
 * sidebar, the flex layout re-centers the page, and a still-held pointer
 * slides off the widget — mouseup lands on the text layer and the browser
 * retargets `click` to the page container (target === currentTarget). That
 * retargeted click must NOT clear the just-set selection, while genuine
 * empty-canvas presses (which always target a covering child: canvas, text
 * span, annotation svg) must still deselect. Real event-path coverage lives
 * in e2e/pdf-field-design-stability.spec.ts (FLICKER hold test in Chromium).
 */
describe('isBackgroundDeselectTarget', () => {
  it('retargeted click (target === container) never deselects', () => {
    const container = document.createElement('div');
    expect(isBackgroundDeselectTarget(container, container)).toBe(false);
  });

  it('null target never deselects', () => {
    const container = document.createElement('div');
    expect(isBackgroundDeselectTarget(null, container)).toBe(false);
  });

  it('click on canvas / text span deselects', () => {
    const container = document.createElement('div');
    const canvas = document.createElement('canvas');
    container.appendChild(canvas);
    expect(isBackgroundDeselectTarget(canvas, container)).toBe(true);

    const textLayer = document.createElement('div');
    textLayer.className = 'react-pdf__Page__textContent';
    const span = document.createElement('span');
    span.textContent = 'word';
    textLayer.appendChild(span);
    container.appendChild(textLayer);
    expect(isBackgroundDeselectTarget(span, container)).toBe(true);
    expect(isBackgroundDeselectTarget(textLayer, container)).toBe(true);
  });

  it('click inside a field widget never deselects (safety net)', () => {
    const container = document.createElement('div');
    const widget = document.createElement('div');
    widget.setAttribute('data-field-id', 'field-a');
    const inner = document.createElement('span');
    widget.appendChild(inner);
    container.appendChild(widget);
    expect(isBackgroundDeselectTarget(widget, container)).toBe(false);
    expect(isBackgroundDeselectTarget(inner, container)).toBe(false);
  });

  it('click on resize handle / move / delete affordance never deselects', () => {
    const container = document.createElement('div');
    for (const [attr, value] of [
      ['data-resize-handle', 'se'],
      ['data-testid', 'pdf-field-move'],
      ['data-testid', 'pdf-field-delete'],
    ] as const) {
      const el = document.createElement('div');
      el.setAttribute(attr, value);
      container.appendChild(el);
      expect(isBackgroundDeselectTarget(el, container)).toBe(false);
      el.remove();
    }
  });
});
