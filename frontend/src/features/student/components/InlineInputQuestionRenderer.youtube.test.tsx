import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { InlineInputQuestionRenderer } from './InlineInputQuestionRenderer';

const YOUTUBE_DATA = {
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  videoId: 'dQw4w9WgXcQ',
  title: 'Видео к заданию',
  startTime: 10,
  aspectRatio: '16:9' as const,
  controls: true,
  allowFullscreen: true,
};

describe('InlineInputQuestionRenderer — YOUTUBE block', () => {
  it('renders read-only youtube-nocookie iframe in the linear question flow without autoplay', () => {
    const onAnswerChange = vi.fn();
    render(
      <InlineInputQuestionRenderer
        content={[
          { type: 'TEXT', value: 'Посмотрите видео: ' },
          { type: 'YOUTUBE', data: YOUTUBE_DATA },
          { type: 'INPUT', id: 'input_1' },
        ]}
        inputs={[{ id: 'input_1', inputType: 'TEXT', evaluationMode: 'IMMEDIATE' }]}
        answers={{ input_1: '' }}
        onAnswerChange={onAnswerChange}
      />,
    );

    const iframe = screen.getByTestId('youtube-iframe');
    const src = iframe.getAttribute('src') ?? '';
    expect(src).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(src).toContain('start=10');
    expect(src).not.toContain('autoplay');
    expect(iframe).not.toHaveAttribute('allowfullscreen');
    expect(screen.getByTestId('question-youtube-content')).toBeInTheDocument();
    expect(screen.getByText('Посмотрите видео:')).toBeInTheDocument();
    expect(document.querySelector('input[data-input-id="input_1"]')).toBeInTheDocument();
  });

  it('renders FILL_GAPS question with YOUTUBE and working gap inputs without autoplay', () => {
    const onAnswerChange = vi.fn();
    render(
      <InlineInputQuestionRenderer
        content={[
          { type: 'TEXT', value: 'Посмотрите видео и заполните пропуски: ' },
          { type: 'YOUTUBE', data: YOUTUBE_DATA },
          { type: 'TEXT', value: 'Столица России — ' },
          { type: 'INPUT', id: 'gap_1' },
          { type: 'TEXT', value: ', столица Беларуси — ' },
          { type: 'INPUT', id: 'gap_2' },
        ]}
        inputs={[
          { id: 'gap_1', inputType: 'TEXT', evaluationMode: 'IMMEDIATE' },
          { id: 'gap_2', inputType: 'TEXT', evaluationMode: 'IMMEDIATE' },
        ]}
        answers={{ gap_1: '', gap_2: '' }}
        onAnswerChange={onAnswerChange}
      />,
    );

    const iframe = screen.getByTestId('youtube-iframe');
    const src = iframe.getAttribute('src') ?? '';
    expect(src).toContain('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(src).not.toContain('autoplay');
    expect(screen.getByTestId('question-youtube-content')).toBeInTheDocument();
    expect(screen.getByText('Посмотрите видео и заполните пропуски:')).toBeInTheDocument();

    const first = document.querySelector('input[data-input-id="gap_1"]') as HTMLInputElement;
    const second = document.querySelector('input[data-input-id="gap_2"]') as HTMLInputElement;
    expect(first).toBeInTheDocument();
    expect(second).toBeInTheDocument();

    fireEvent.change(first, { target: { value: 'Москва' } });
    fireEvent.change(second, { target: { value: 'Минск' } });
    expect(onAnswerChange).toHaveBeenCalledWith('gap_1', 'Москва');
    expect(onAnswerChange).toHaveBeenCalledWith('gap_2', 'Минск');
  });

  it('keeps persisted block order: YOUTUBE rendered before text and gap inputs', () => {
    render(
      <InlineInputQuestionRenderer
        content={[
          { type: 'YOUTUBE', data: YOUTUBE_DATA },
          { type: 'TEXT', value: 'Заполните пропуск: ' },
          { type: 'INPUT', id: 'gap_1' },
        ]}
        inputs={[{ id: 'gap_1', inputType: 'TEXT', evaluationMode: 'IMMEDIATE' }]}
        answers={{ gap_1: '' }}
        onAnswerChange={vi.fn()}
      />,
    );

    const video = screen.getByTestId('question-youtube-content');
    const text = screen.getByText('Заполните пропуск:');
    expect(video.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelector('input[data-input-id="gap_1"]')).toBeInTheDocument();
  });

  it('renders placeholder for embeddable=false without iframe', () => {
    render(
      <InlineInputQuestionRenderer
        content={[{ type: 'YOUTUBE', data: { ...YOUTUBE_DATA, embeddable: false } }]}
        inputs={[]}
        answers={{}}
        onAnswerChange={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('youtube-iframe')).not.toBeInTheDocument();
    expect(screen.getByText('Видео недоступно')).toBeInTheDocument();
  });
});
