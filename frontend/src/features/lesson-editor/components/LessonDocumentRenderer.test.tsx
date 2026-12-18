import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LessonDocumentRenderer } from './LessonDocumentRenderer';
import { useEditorStore } from '../model/editorStore';
import { createTextBlock } from '../model/adapters';
import type { EditorDocument, TextBlock, TextBlockData } from '../model/types';

function textBlock(overrides: Partial<TextBlockData> = {}): TextBlock {
  const block = createTextBlock([
    {
      type: 'paragraph',
      children: [{ type: 'text', text: 'Секретный текст для пересказа' }],
    },
  ]);
  block.data = { ...block.data, ...overrides };
  return block;
}

function seed(blocks: TextBlock[]): EditorDocument {
  const doc: EditorDocument = { schemaVersion: 1, blocks };
  useEditorStore.getState().setDocument(doc);
  return doc;
}

function hideContent(container: HTMLElement): HTMLElement {
  const el = container.querySelector('[data-text-hide-content]');
  if (el == null) throw new Error('hideable text content not rendered');
  return el as HTMLElement;
}

beforeEach(() => {
  useEditorStore.getState().reset();
});

describe('LessonDocumentRenderer — temporary text hiding', () => {
  it('shows a hover quick action and blurs the text in place, preserving the document', () => {
    seed([textBlock()]);
    const { container } = render(<LessonDocumentRenderer />);
    const initialDocument = useEditorStore.getState().document;
    const content = hideContent(container);

    expect(content).toHaveStyle({ filter: 'none' });
    expect(content).toHaveTextContent('Секретный текст для пересказа');

    const quickAction = screen.getByRole('button', { name: 'Скрыть (блюр)' });
    expect(quickAction).toBeInTheDocument();
    expect(container.querySelector('[data-text-hide-root]')).toHaveAttribute('data-hide-mode', 'blur');
    expect(container.querySelector('[data-text-hide-root]')).toHaveAttribute('data-hidden', 'false');

    fireEvent.click(quickAction);

    expect(content).toHaveStyle({
      filter: 'blur(10px)',
      userSelect: 'none',
      pointerEvents: 'none',
    });
    expect(content).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('button', { name: 'Скрыть (блюр)' })).not.toBeInTheDocument();

    const overlay = screen.getByRole('button', { name: 'Текст скрыт • Показать' });
    expect(overlay).toBeInTheDocument();
    expect(container.querySelector('[data-text-hide-root]')).toHaveAttribute('data-hidden', 'true');

    // Hide/show is local viewing state only: the canonical document is untouched.
    expect(useEditorStore.getState().document).toBe(initialDocument);
    expect(useEditorStore.getState().isDirty).toBe(false);

    fireEvent.click(overlay);

    expect(content).toHaveStyle({ filter: 'none', pointerEvents: 'auto' });
    expect(content).not.toHaveAttribute('aria-hidden');
    expect(screen.queryByRole('button', { name: 'Текст скрыт • Показать' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Скрыть (блюр)' })).toBeInTheDocument();
    expect(useEditorStore.getState().document).toBe(initialDocument);
  });

  it('collapse mode folds the text into a compact expandable bar', () => {
    seed([textBlock({ hideMode: 'collapse' })]);
    const { container } = render(<LessonDocumentRenderer />);
    const content = hideContent(container);

    expect(content).toHaveAttribute('data-collapsed', 'false');
    const quickAction = screen.getByRole('button', { name: 'Свернуть' });
    fireEvent.click(quickAction);

    expect(content).toHaveAttribute('data-collapsed', 'true');
    expect(content).toHaveStyle({
      gridTemplateRows: '0fr',
      opacity: '0',
      userSelect: 'none',
      pointerEvents: 'none',
    });

    const bar = screen.getByRole('button', {
      name: 'Текст свёрнут • Нажмите, чтобы развернуть',
    });
    expect(bar).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Свернуть' })).not.toBeInTheDocument();

    fireEvent.click(bar);

    expect(content).toHaveAttribute('data-collapsed', 'false');
    expect(content).toHaveStyle({ gridTemplateRows: '1fr', opacity: '1' });
    expect(screen.queryByRole('button', {
      name: 'Текст свёрнут • Нажмите, чтобы развернуть',
    })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Свернуть' })).toBeInTheDocument();
  });

  it('hiddenByDefault starts the block hidden (blur) and can be revealed locally', () => {
    seed([textBlock({ hideMode: 'blur', hiddenByDefault: true })]);
    const { container } = render(<LessonDocumentRenderer />);
    const content = hideContent(container);

    expect(container.querySelector('[data-text-hide-root]')).toHaveAttribute('data-hidden', 'true');
    expect(content).toHaveStyle({ filter: 'blur(10px)' });
    expect(screen.getByRole('button', { name: 'Текст скрыт • Показать' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Текст скрыт • Показать' }));
    expect(content).toHaveStyle({ filter: 'none' });
    expect(screen.getByRole('button', { name: 'Скрыть (блюр)' })).toBeInTheDocument();
  });

  it('hiddenByDefault works with collapse mode as well', () => {
    seed([textBlock({ hideMode: 'collapse', hiddenByDefault: true })]);
    const { container } = render(<LessonDocumentRenderer />);
    const content = hideContent(container);

    expect(container.querySelector('[data-text-hide-root]')).toHaveAttribute('data-hidden', 'true');
    expect(content).toHaveAttribute('data-collapsed', 'true');
    expect(screen.getByRole('button', {
      name: 'Текст свёрнут • Нажмите, чтобы развернуть',
    })).toBeInTheDocument();
  });

  it('legacy documents without hide fields stay visible and default to blur quick action', () => {
    seed([textBlock()]);
    const { container } = render(<LessonDocumentRenderer />);

    expect(container.querySelector('[data-text-hide-root]')).toHaveAttribute('data-hidden', 'false');
    expect(container.querySelector('[data-text-hide-root]')).toHaveAttribute('data-hide-mode', 'blur');
    expect(screen.getByRole('button', { name: 'Скрыть (блюр)' })).toBeInTheDocument();
    expect(screen.queryByText('Текст скрыт • Показать')).not.toBeInTheDocument();
  });

  it('keeps legacy lesson documents without hide mode free of visible hide fields on data', () => {
    const block = textBlock();
    expect(block.data.hideMode).toBeUndefined();
    expect(block.data.hiddenByDefault).toBeUndefined();
  });

  it('hidden content blocks link clicks through capture interception and print restores text via CSS', () => {
    const block = createTextBlock([
      {
        type: 'paragraph',
        children: [
          {
            type: 'link',
            url: 'https://example.com',
            children: [{ type: 'text', text: 'Ссылка' }],
          },
        ],
      },
    ]);
    seed([block]);
    const { container } = render(<LessonDocumentRenderer />);
    const initialRef = container.querySelector('[data-text-hide-content]') as HTMLElement;
    const link = container.querySelector('a');
    expect(link).not.toBeNull();

    let linkClicked = false;
    link!.addEventListener('click', () => {
      linkClicked = true;
    });

    fireEvent.click(screen.getByRole('button', { name: 'Скрыть (блюр)' }));
    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
    link!.dispatchEvent(clickEvent);

    expect(linkClicked).toBe(false);
    expect(clickEvent.defaultPrevented).toBe(true);

    // Print styles are emitted as @media print overrides that unblur content.
    const styleText = Array.from(document.querySelectorAll('style'))
      .map((el) => el.textContent ?? '')
      .join('\n');
    expect(styleText).toContain('@media print');
    expect(styleText).toMatch(/filter:\s*none\s*!important/);
    expect(initialRef).toBe(container.querySelector('[data-text-hide-content]'));
  });
});
