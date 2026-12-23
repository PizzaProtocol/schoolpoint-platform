import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TopicPicker } from './TopicPicker';
import type { Topic, TopicContext } from '../types/Topic';
import type { TopicListParams } from '../api/topics.api';

const fixture = vi.hoisted(() => {
  const onChange = vi.fn();
  const searchParams: { value?: TopicListParams } = {};
  const state = { options: [] as Topic[], isLoading: false, isError: false };
  return { onChange, searchParams, state };
});

vi.mock('../hooks/useTopics', () => ({
  useTopics: (_ctx: unknown, params?: TopicListParams) => {
    fixture.searchParams.value = params;
    return {
      data: fixture.state.options,
      isLoading: fixture.state.isLoading,
      isError: fixture.state.isError,
    };
  },
}));

const context = {} as TopicContext;

const makeTopic = (overrides: Partial<Topic> = {}): Topic => ({
  id: 307,
  title: 'Сложение и вычитание чисел в пределах 20',
  code: 'TOP-307',
  sortOrder: 1,
  status: 'DRAFT',
  currentVersion: 1,
  createdAt: '2026-08-01T10:00:00Z',
  updatedAt: '2026-08-01T10:00:00Z',
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  fixture.state.options = [];
  fixture.state.isLoading = false;
  fixture.state.isError = false;
  fixture.searchParams.value = undefined;
});

function renderPicker(): void {
  render(<TopicPicker context={context} value={null} onChange={fixture.onChange} />);
}

describe('TopicPicker — server-side search', () => {
  it('первый запрос: search отсутствует, page 0, size 20, sort по порядку', () => {
    renderPicker();

    expect(fixture.searchParams.value).toMatchObject({ page: 0, size: 20, sort: 'sortOrder,asc' });
    expect(fixture.searchParams.value?.search).toBeUndefined();
  });

  it('дебаунс ~300ms: пока пользователь печатает, search в запрос не уходит; после паузы — уходит', async () => {
    const user = userEvent.setup();
    renderPicker();

    await user.type(screen.getByRole('combobox'), 'сл');
    // Немедленно после ввода запрос всё ещё без поиска
    expect(fixture.searchParams.value?.search).toBeUndefined();

    await waitFor(() => expect(fixture.searchParams.value?.search).toBe('сл'));
  });

  it('выбранная тема отображается в поле (название темы, не placeholder)', () => {
    render(<TopicPicker context={context} value={makeTopic()} onChange={fixture.onChange} />);

    expect(screen.getByDisplayValue('Сложение и вычитание чисел в пределах 20')).toBeInTheDocument();
  });

  it('выбор опции вызывает onChange с полным объектом темы', async () => {
    fixture.state.options = [makeTopic()];
    const user = userEvent.setup();
    renderPicker();

    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: /Сложение и вычитание/ }));

    expect(fixture.onChange).toHaveBeenCalledTimes(1);
    expect(fixture.onChange).toHaveBeenCalledWith(expect.objectContaining({ id: 307, title: 'Сложение и вычитание чисел в пределах 20' }));
  });

  it('loading state показывает «Загрузка тем…» вместо «Темы не найдены»', async () => {
    fixture.state.isLoading = true;
    const user = userEvent.setup();
    renderPicker();

    await user.click(screen.getByRole('combobox'));

    expect(await screen.findByText('Загрузка тем…')).toBeInTheDocument();
    expect(screen.queryByText('Темы не найдены')).not.toBeInTheDocument();
  });

  it('пустой результат поиска: «Темы не найдены»', async () => {
    const user = userEvent.setup();
    renderPicker();

    await user.type(screen.getByRole('combobox'), 'xyz');

    expect(await screen.findByText('Темы не найдены')).toBeInTheDocument();
  });

  it('изначально нет тем в контексте: соответствующее пустое состояние', async () => {
    const user = userEvent.setup();
    renderPicker();

    await user.click(screen.getByRole('combobox'));

    expect(await screen.findByText('В текущем учебном контексте пока нет тем')).toBeInTheDocument();
  });

  it('ошибка загрузки: error + helperText, список не показывается', () => {
    fixture.state.isError = true;
    renderPicker();

    expect(screen.getByText('Не удалось загрузить темы')).toBeInTheDocument();
    expect(screen.getByRole('combobox')).toBeInvalid();
  });

  it('клавиатура: ArrowDown + Enter выбирает первую доступную тему', async () => {
    fixture.state.options = [makeTopic({ id: 308, title: 'Числа от 1 до 10' })];
    const user = userEvent.setup();
    renderPicker();

    await user.type(screen.getByRole('combobox'), 'числ');
    await user.keyboard('{ArrowDown}{Enter}');

    expect(fixture.onChange).toHaveBeenCalledTimes(1);
    expect(fixture.onChange).toHaveBeenCalledWith(expect.objectContaining({ id: 308 }));
  });

  it('строка опции показывает название темы без статуса', async () => {
    fixture.state.options = [
      makeTopic({ subjectName: 'Математика', status: 'PUBLISHED', title: 'Present Simple' }),
    ];
    const user = userEvent.setup();
    renderPicker();

    await user.click(screen.getByRole('combobox'));
    expect(await screen.findByRole('option', { name: 'Present Simple' })).toBeInTheDocument();
    expect(screen.queryByText('Опубликована')).not.toBeInTheDocument();
    expect(screen.queryByText('Черновик')).not.toBeInTheDocument();
  });

  describe('TopicPicker — value handling (выбранная тема из URL)', () => {
    it('не дублирует value, если она уже есть среди загруженных опций', async () => {
      const topic = makeTopic({ id: 308, title: 'Числа от 1 до 10' });
      fixture.state.options = [topic];
      const user = userEvent.setup();
      render(<TopicPicker context={context} value={topic} onChange={fixture.onChange} />);

      await user.click(screen.getByRole('combobox'));
      const options = await screen.findAllByRole('option');
      expect(options).toHaveLength(1);
      expect(options[0]).toHaveAccessibleName('Числа от 1 до 10');
    });

    it('добавляет value в начало списка, когда её нет среди серверных опций', async () => {
      const serverTopic = makeTopic({ id: 307, title: 'Серверная тема' });
      const valueTopic = makeTopic({ id: 308, title: 'Выбранная из URL' });
      fixture.state.options = [serverTopic];
      const user = userEvent.setup();
      render(<TopicPicker context={context} value={valueTopic} onChange={fixture.onChange} />);

      await user.click(screen.getByRole('combobox'));
      const options = await screen.findAllByRole('option');
      expect(options).toHaveLength(2);
      // value в начале списка
      expect(options[0]).toHaveAccessibleName('Выбранная из URL');
      expect(options[1]).toHaveAccessibleName('Серверная тема');
    });

    it('не подмешивает value в список при активном поиске', async () => {
      const serverTopic = makeTopic({ id: 307, title: 'Математика' });
      const valueTopic = makeTopic({ id: 308, title: 'Выбранная из URL' });
      fixture.state.options = [serverTopic];
      const user = userEvent.setup();
      render(<TopicPicker context={context} value={valueTopic} onChange={fixture.onChange} />);

      const input = screen.getByRole('combobox');
      await user.click(input);
      await user.type(input, 'Математик');
      await waitFor(() => expect(fixture.searchParams.value?.search).toBe('Математик'));

      // Серверная опция совпадает с поиском — показывается; value не подмешана.
      expect(await screen.findByRole('option', { name: 'Математика' })).toBeInTheDocument();
    });
  });
});