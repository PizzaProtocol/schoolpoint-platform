import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ExerciseAudioSessionHost,
  EXERCISE_AUDIO_FULLSCREEN_TARGET_ATTR,
} from './ExerciseAudioSessionHost';

/**
 * Единый долгоживущий владелец аудиопанели интерактивного PDF.
 *
 * Контракт: ровно один инстанс панели на карточку; вход в fullscreen только
 * ПЕРЕМЕЩАЕТ стабильный контейнер в цель диалога (appendChild, React-дерево
 * не меняется) — плееры, транспорты, позиция и буфер переживают переход без
 * перемонтирования и повторной загрузки. Выход возвращает контейнер в якорь
 * карточки. Второго активного инстанса одного трека не существует.
 */

vi.mock('./ExerciseAudioPlaybackPanel', () => ({
  ExerciseAudioPlaybackPanel: ({ exerciseId }: { exerciseId: number }) => (
    <div data-testid={`session-panel-${exerciseId}`}>panel {exerciseId}</div>
  ),
}));

describe('ExerciseAudioSessionHost — единый владелец панели', () => {
  let fsTarget: HTMLDivElement;

  beforeEach(() => {
    fsTarget = document.createElement('div');
    fsTarget.setAttribute(EXERCISE_AUDIO_FULLSCREEN_TARGET_ATTR, '');
    fsTarget.setAttribute('data-testid', 'fs-target');
    document.body.appendChild(fsTarget);
  });

  afterEach(() => {
    fsTarget.remove();
    document.body.innerHTML = '';
  });

  it('паркует панель в якоре карточки, пока fullscreen закрыт', () => {
    render(<ExerciseAudioSessionHost exerciseId={7} documentId="doc-1" transplantActive={false} />);

    const anchor = screen.getByTestId('fs-target');
    expect(anchor).toBeInTheDocument();
    const panel = screen.getByTestId('session-panel-7');
    expect(panel).toBeInTheDocument();
    // Панель живёт внутри якоря карточки, а не в цели диалога.
    const cardAnchor = document.querySelector('[data-exercise-audio-anchor="7:doc-1"]');
    expect(cardAnchor).not.toBeNull();
    expect(cardAnchor!.contains(panel)).toBe(true);
    expect(fsTarget.contains(panel)).toBe(false);
  });

  it('вход в fullscreen перемещает ТОТ ЖЕ контейнер в диалог без перемонтирования', () => {
    const { rerender } = render(
      <ExerciseAudioSessionHost exerciseId={7} documentId="doc-1" transplantActive={false} />,
    );
    const panelBefore = screen.getByTestId('session-panel-7');

    rerender(<ExerciseAudioSessionHost exerciseId={7} documentId="doc-1" transplantActive={true} />);

    const panelAfter = screen.getByTestId('session-panel-7');
    // Тот же DOM-узел (React-дерево не менялось): состояние плеера пережило переход.
    expect(panelAfter).toBe(panelBefore);
    expect(fsTarget.contains(panelAfter)).toBe(true);
  });

  it('выход из fullscreen возвращает тот же контейнер в якорь карточки', () => {
    const { rerender } = render(
      <ExerciseAudioSessionHost exerciseId={7} documentId="doc-1" transplantActive={true} />,
    );
    const panelBefore = screen.getByTestId('session-panel-7');
    expect(fsTarget.contains(panelBefore)).toBe(true);

    rerender(<ExerciseAudioSessionHost exerciseId={7} documentId="doc-1" transplantActive={false} />);

    const panelAfter = screen.getByTestId('session-panel-7');
    expect(panelAfter).toBe(panelBefore);
    expect(fsTarget.contains(panelAfter)).toBe(false);
    const cardAnchor = document.querySelector('[data-exercise-audio-anchor="7:doc-1"]');
    expect(cardAnchor!.contains(panelAfter)).toBe(true);
  });

  it('без цели в DOM панель остаётся в якоре (воспроизведение продолжается)', () => {
    fsTarget.remove();
    render(<ExerciseAudioSessionHost exerciseId={7} documentId="doc-1" transplantActive={true} />);

    const panel = screen.getByTestId('session-panel-7');
    const cardAnchor = document.querySelector('[data-exercise-audio-anchor="7:doc-1"]');
    expect(cardAnchor!.contains(panel)).toBe(true);
  });

  it('перемещает панель, когда цель fullscreen появляется позже (портал MUI Dialog)', async () => {
    fsTarget.remove();
    render(<ExerciseAudioSessionHost exerciseId={7} documentId="doc-1" transplantActive={true} />);
    const panel = screen.getByTestId('session-panel-7');
    const cardAnchor = document.querySelector('[data-exercise-audio-anchor="7:doc-1"]');
    expect(cardAnchor!.contains(panel)).toBe(true);

    // The fullscreen dialog (and its target host) mounts after the card effect.
    const lateTarget = document.createElement('div');
    lateTarget.setAttribute(EXERCISE_AUDIO_FULLSCREEN_TARGET_ATTR, '');
    document.body.appendChild(lateTarget);

    await waitFor(() => {
      expect(lateTarget.contains(screen.getByTestId('session-panel-7'))).toBe(true);
    });
  });

  it('возвращает ту же панель в якорь карточки после позднего портала при закрытии', async () => {
    fsTarget.remove();
    const { rerender } = render(
      <ExerciseAudioSessionHost exerciseId={7} documentId="doc-1" transplantActive={true} />,
    );
    const lateTarget = document.createElement('div');
    lateTarget.setAttribute(EXERCISE_AUDIO_FULLSCREEN_TARGET_ATTR, '');
    document.body.appendChild(lateTarget);
    await waitFor(() => expect(lateTarget.contains(screen.getByTestId('session-panel-7'))).toBe(true));

    rerender(<ExerciseAudioSessionHost exerciseId={7} documentId="doc-1" transplantActive={false} />);
    const cardAnchor = document.querySelector('[data-exercise-audio-anchor="7:doc-1"]');
    expect(cardAnchor!.contains(screen.getByTestId('session-panel-7'))).toBe(true);
    lateTarget.remove();
  });
});
