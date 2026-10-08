/**
 * Regression test for the expanded-PDF presentation contract.
 *
 * Part 1 pins the React reconciler rule this architecture is built on
 * (`ReactChildFiber.updatePortal`: a portal fiber is reused ONLY when the
 * container object is referentially identical — any container swap takes the
 * Insert branch and remounts the whole subtree). It runs against the
 * INSTALLED react build, so a future React upgrade that changes portal
 * semantics fails loudly here instead of silently wiping PDF runtime state.
 *
 * Part 2 tests the SHIPPED `useStablePortalBox` transplant: a stateful child
 * portal'd into the stable box survives anchor moves with a single mount.
 */
import { describe, expect, it } from 'vitest';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { fireEvent, render } from '@testing-library/react';
import { useStablePortalBox } from './pdfPortalTransplant';

let mounts = 0;

function Tracked(): React.JSX.Element {
  const [count, setCount] = useState(0);
  const [mounted] = useState(() => {
    mounts += 1;
    return true;
  });
  void mounted;
  return (
    <button type="button" data-testid="counter" onClick={() => setCount((c) => c + 1)}>
      {`count:${count}`}
    </button>
  );
}

function clickCounter(container: HTMLElement, times: number): HTMLElement {
  const btn = container.querySelector('[data-testid="counter"]') as HTMLElement;
  for (let i = 0; i < times; i += 1) fireEvent.click(btn);
  return btn;
}

describe('portal container identity (reconciler rule canary)', () => {
  it('swapping createPortal container remounts children and resets state', () => {
    mounts = 0;
    const containerA = document.createElement('div');
    const containerB = document.createElement('div');
    document.body.appendChild(containerA);
    document.body.appendChild(containerB);

    const { rerender, unmount } = render(createPortal(<Tracked />, containerA));
    expect(mounts).toBe(1);
    expect(clickCounter(containerA, 3).textContent).toBe('count:3');

    // Same tree position, no key change — ONLY the container object changes.
    rerender(createPortal(<Tracked />, containerB));

    expect(mounts).toBe(2);
    expect((containerB.querySelector('[data-testid="counter"]') as HTMLElement).textContent).toBe('count:0');
    expect(containerA.querySelector('[data-testid="counter"]')).toBeNull();

    unmount();
    containerA.remove();
    containerB.remove();
  });

  it('rerender into the SAME container preserves children (control)', () => {
    mounts = 0;
    const containerA = document.createElement('div');
    document.body.appendChild(containerA);

    const { rerender, unmount } = render(createPortal(<Tracked />, containerA));
    expect(clickCounter(containerA, 1).textContent).toBe('count:1');

    rerender(createPortal(<Tracked />, containerA));

    expect(mounts).toBe(1);
    expect((containerA.querySelector('[data-testid="counter"]') as HTMLElement).textContent).toBe('count:1');

    unmount();
    containerA.remove();
  });
});

describe('useStablePortalBox transplant (shipped presentation contract)', () => {
  function Host({ target }: { target: HTMLElement | null }): React.JSX.Element {
    const box = useStablePortalBox(target);
    return createPortal(<Tracked />, box);
  }

  it('moves between anchors with a single mount and preserved state', () => {
    mounts = 0;
    const anchorInline = document.createElement('div');
    const anchorPanel = document.createElement('div');
    document.body.appendChild(anchorInline);
    document.body.appendChild(anchorPanel);

    const { rerender, unmount } = render(<Host target={anchorInline} />);
    expect(mounts).toBe(1);
    expect(clickCounter(anchorInline, 2).textContent).toBe('count:2');

    // collapsed -> expanded (inline anchor -> dock target)
    rerender(<Host target={anchorPanel} />);
    expect(mounts).toBe(1);
    expect((anchorPanel.querySelector('[data-testid="counter"]') as HTMLElement).textContent).toBe('count:2');
    expect(anchorInline.querySelector('[data-testid="counter"]')).toBeNull();

    // expanded -> collapsed (back to the inline anchor)
    rerender(<Host target={anchorInline} />);
    expect(mounts).toBe(1);
    expect((anchorInline.querySelector('[data-testid="counter"]') as HTMLElement).textContent).toBe('count:2');

    // The stable box itself physically moved between anchors.
    const box = anchorInline.querySelector('[data-testid="lesson-pdf-portal-box"]');
    expect(box).not.toBeNull();

    unmount();
    // Unmount cleanup detaches the box: no leaked node in either anchor.
    expect(anchorInline.querySelector('[data-testid="lesson-pdf-portal-box"]')).toBeNull();
    expect(anchorPanel.querySelector('[data-testid="lesson-pdf-portal-box"]')).toBeNull();
    anchorInline.remove();
    anchorPanel.remove();
  });

  it('waits detached until the first anchor appears, then transplants without remount', () => {
    mounts = 0;
    const anchorPanel = document.createElement('div');
    document.body.appendChild(anchorPanel);

    // Restore order: expanded state restored before the dock target is bound.
    // (The detached box is not queryable via `document` by construction.)
    const { rerender, unmount } = render(<Host target={null} />);
    expect(mounts).toBe(1);
    expect(anchorPanel.querySelector('[data-testid="counter"]')).toBeNull();

    rerender(<Host target={anchorPanel} />);
    expect(mounts).toBe(1);
    expect(anchorPanel.querySelector('[data-testid="counter"]')).not.toBeNull();

    unmount();
    anchorPanel.remove();
  });
});
