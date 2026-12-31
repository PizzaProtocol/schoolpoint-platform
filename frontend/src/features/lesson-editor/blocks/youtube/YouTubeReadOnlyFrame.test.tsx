import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LessonDocumentRenderer } from '../../components/LessonDocumentRenderer';
import { YouTubeReadOnlyFrame } from './YouTubeReadOnlyFrame';
import { useEditorStore } from '../../model/editorStore';
import type { YoutubeBlock } from '../../model/types';

function makeBlock(overrides: Partial<YoutubeBlock['data']> = {}): YoutubeBlock {
  return {
    id: 'yt-readonly-doc',
    type: 'YOUTUBE',
    version: 1,
    position: { x: 0, y: 0 },
    data: {
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      videoId: 'dQw4w9WgXcQ',
      title: 'Lesson video',
      startTime: 15,
      aspectRatio: '16:9',
      width: 640,
      height: 360,
      controls: true,
      allowFullscreen: true,
      ...overrides,
    },
  };
}

beforeEach(() => {
  useEditorStore.getState().reset();
});

describe('YouTubeReadOnlyFrame — lesson preview path (YT-8)', () => {
  it('LessonDocumentRenderer renders the same immediate read-only iframe', () => {
    useEditorStore.getState().setDocument({
      schemaVersion: 1,
      blocks: [makeBlock()],
    });
    render(<LessonDocumentRenderer />);

    expect(screen.queryByTestId('youtube-thumbnail')).not.toBeInTheDocument();
    expect(screen.queryByTestId('play-overlay')).not.toBeInTheDocument();
    const iframe = screen.getByTestId('youtube-iframe');
    const src = iframe.getAttribute('src') ?? '';
    expect(src).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(src).toContain('rel=0');
    expect(src).toContain('modestbranding=1');
    expect(src).toContain('start=15');
    expect(src).toContain('controls=1');
    expect(src).toContain('fs=1');
    expect(src).not.toContain('autoplay');
    // No legacy allowfullscreen attribute alongside allow (avoids browser
    // "Allow attribute will take precedence over 'allowfullscreen'" warning).
    expect(iframe).not.toHaveAttribute('allowfullscreen');
    expect(iframe.getAttribute('allow') ?? '').toContain('fullscreen');
    expect(iframe.getAttribute('allow') ?? '').not.toContain('autoplay');
  });

  it('renders inside a transformed container without coordinate fixes and keeps nodrag nopan isolation', () => {
    const parentPointerDown = vi.fn();
    render(
      <div
        data-testid="transformed-canvas"
        style={{ transform: 'translate(40px, 25px) scale(1.25)' }}
        onPointerDown={parentPointerDown}
      >
        <YouTubeReadOnlyFrame block={makeBlock()} fill />
      </div>,
    );

    const canvas = screen.getByTestId('transformed-canvas');
    const player = screen.getByTestId('youtube-readonly-player');
    const iframe = screen.getByTestId('youtube-iframe');

    expect(canvas.style.transform).toContain('scale(1.25)');
    expect(canvas.contains(player)).toBe(true);
    expect(player.contains(iframe)).toBe(true);
    // The frame fills the node container (absolute inset) and does not
    // compensate pan/zoom coordinates manually (no own transform/left/top).
    expect(player.style.position).toBe('absolute');
    expect(player.style.transform).toBe('');
    expect(player.style.left).toBe('');
    expect(player.style.top).toBe('');
    expect(iframe.style.position).toBe('absolute');
    expect(iframe).toHaveClass('nodrag', 'nopan');
    expect(player).toHaveClass('nodrag', 'nopan');

    fireEvent.pointerDown(iframe);
    fireEvent.mouseDown(iframe);
    expect(parentPointerDown).not.toHaveBeenCalled();
  });

  it('maps startTime/controls/allowFullscreen to src/allow/fullscreen without autoplay', () => {
    const cases = [
      {
        overrides: { startTime: 75, controls: true, allowFullscreen: true },
        expected: { start: 'start=75', controls: 'controls=1', fs: 'fs=1' },
        fullscreen: true,
      },
      {
        overrides: { startTime: 0, controls: false, allowFullscreen: true },
        expected: { start: null, controls: 'controls=0', fs: 'fs=1' },
        fullscreen: true,
      },
      {
        overrides: { startTime: 42, controls: false, allowFullscreen: false },
        expected: { start: 'start=42', controls: 'controls=0', fs: 'fs=0' },
        fullscreen: false,
      },
    ] as const;

    for (const testCase of cases) {
      const { unmount } = render(
        <YouTubeReadOnlyFrame block={makeBlock(testCase.overrides)} />,
      );
      const iframe = screen.getByTestId('youtube-iframe');
      const src = iframe.getAttribute('src') ?? '';
      const allow = iframe.getAttribute('allow') ?? '';

      expect(src).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
      expect(src).toContain('rel=0');
      expect(src).toContain('modestbranding=1');
      expect(src).toContain(testCase.expected.controls);
      expect(src).toContain(testCase.expected.fs);
      if (testCase.expected.start == null) {
        expect(src).not.toContain('start=');
      } else {
        expect(src).toContain(testCase.expected.start);
      }
      expect(src).not.toContain('autoplay');
      expect(allow).not.toContain('autoplay');
      expect(iframe).not.toHaveAttribute('allowfullscreen');
      if (testCase.fullscreen) {
        expect(allow).toContain('fullscreen');
      } else {
        expect(allow).not.toContain('fullscreen');
      }
      unmount();
    }
  });

  it('degrades to fallback if the iframe emits an error event', () => {
    useEditorStore.getState().setDocument({
      schemaVersion: 1,
      blocks: [makeBlock()],
    });
    render(<LessonDocumentRenderer />);
    const iframe = screen.getByTestId('youtube-iframe');
    fireEvent.error(iframe);
    expect(screen.queryByTestId('youtube-iframe')).not.toBeInTheDocument();
    expect(screen.getByText('Видео недоступно')).toBeInTheDocument();
  });

  it('LessonDocumentRenderer renders a safe fallback when videoId is missing', () => {
    useEditorStore.getState().setDocument({
      schemaVersion: 1,
      blocks: [makeBlock({ videoId: null as unknown as string })],
    });
    render(<LessonDocumentRenderer />);

    expect(screen.queryByTestId('youtube-iframe')).not.toBeInTheDocument();
    expect(screen.getByText('Видео недоступно')).toBeInTheDocument();
  });
});
