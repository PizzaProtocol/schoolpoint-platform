import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QuestionYouTubeBlock } from './QuestionYouTubeBlock';
import type { YoutubeContentBlock } from '../../../questions/types/Question';

vi.mock('@/features/lesson-editor/blocks/youtube/youtubeInsertResolver', () => ({
  resolveYouTubeInsertion: vi.fn(async (rawUrl: string) => ({
    data: {
      url: rawUrl.trim(),
      videoId: 'aaaaaaaaaaa',
      title: 'Новое видео',
      startTime: 12,
      aspectRatio: '9:16' as const,
      controls: false,
      allowFullscreen: true,
      embeddable: true,
    },
    embedDisabled: false,
  })),
}));

function makeBlock(overrides: Partial<YoutubeContentBlock['data']> = {}): YoutubeContentBlock {
  return {
    type: 'YOUTUBE',
    id: 'yt-q-1',
    data: {
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      videoId: 'dQw4w9WgXcQ',
      title: 'Учебное видео',
      startTime: 15,
      aspectRatio: '16:9',
      controls: true,
      allowFullscreen: true,
      ...overrides,
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('QuestionYouTubeBlock', () => {
  it('renders read-only interactive iframe on youtube-nocookie.com without autoplay and keeps aspect ratio', () => {
    const { container } = render(
      <QuestionYouTubeBlock block={makeBlock({ aspectRatio: '9:16', startTime: 30 })} readOnly />,
    );

    expect(screen.queryByTestId('question-youtube-settings')).not.toBeInTheDocument();
    const iframe = screen.getByTestId('youtube-iframe');
    const src = iframe.getAttribute('src') ?? '';
    expect(src).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(src).toContain('start=30');
    expect(src).not.toContain('autoplay');
    expect(iframe).not.toHaveAttribute('allowfullscreen');
    expect(iframe.getAttribute('allow') ?? '').toContain('fullscreen');

    const frame = screen.getByTestId('question-youtube-frame');
    expect(frame).toHaveAttribute('data-aspect-ratio', '9:16');
    expect(frame.style.width).toBe('100%');
    expect(frame.style.maxWidth).toBe('360px');
    expect(container.querySelector('[data-position], [data-x], [data-y]')).toBeNull();
  });

  it('edit mode shows inline settings and updates startTime, controls, allowFullscreen', () => {
    const onChange = vi.fn();
    const block = makeBlock();
    render(<QuestionYouTubeBlock block={block} onChange={onChange} />);

    expect(screen.getByTestId('question-youtube-settings')).toBeInTheDocument();
    expect(screen.getByTestId('question-youtube-block')).toBeInTheDocument();
    expect(screen.getByLabelText('YouTube URL')).toHaveValue(block.data.url);

    fireEvent.change(screen.getByLabelText('Время старта (секунды)'), {
      target: { value: '75' },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      block.id,
      expect.objectContaining({ data: expect.objectContaining({ startTime: 75 }) }),
    );

    fireEvent.click(screen.getByLabelText('Показывать элементы управления'));
    expect(onChange).toHaveBeenLastCalledWith(
      block.id,
      expect.objectContaining({ data: expect.objectContaining({ controls: false }) }),
    );

    fireEvent.click(screen.getByLabelText('Разрешить полноэкранный режим'));
    expect(onChange).toHaveBeenLastCalledWith(
      block.id,
      expect.objectContaining({ data: expect.objectContaining({ allowFullscreen: false }) }),
    );
  });

  it('replaces URL via repeated verify and updates aspectRatio/title/startTime', async () => {
    const onChange = vi.fn();
    const block = makeBlock();
    render(<QuestionYouTubeBlock block={block} onChange={onChange} />);

    const input = screen.getByLabelText('YouTube URL');
    fireEvent.change(input, { target: { value: 'https://www.youtube.com/shorts/aaaaaaaaaaa' } });
    fireEvent.click(screen.getByRole('button', { name: 'Заменить' }));

    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(onChange).toHaveBeenLastCalledWith(
      block.id,
      expect.objectContaining({
        type: 'YOUTUBE',
        data: expect.objectContaining({
          videoId: 'aaaaaaaaaaa',
          title: 'Новое видео',
          aspectRatio: '9:16',
          startTime: 12,
          controls: false,
          allowFullscreen: true,
          embeddable: true,
        }),
      }),
    );
  });

  it('renders safe placeholder for embeddable=false and does not include iframe', () => {
    render(
      <QuestionYouTubeBlock
        block={makeBlock({ embeddable: false })}
        onChange={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('youtube-iframe')).not.toBeInTheDocument();
    expect(screen.getByTestId('youtube-unavailable')).toBeInTheDocument();
    expect(screen.getByText('Видео недоступно')).toBeInTheDocument();
    expect(screen.getByTestId('question-youtube-embed-warning')).toBeInTheDocument();
  });
});
