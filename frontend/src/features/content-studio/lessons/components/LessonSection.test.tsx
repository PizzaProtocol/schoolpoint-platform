import React from 'react';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LessonSection } from './LessonSection';
import type { Lesson } from '../types/Lesson';
import type { Topic, TopicContext } from '../../topics/types/Topic';

const fixture = vi.hoisted(() => {
  const navigate = vi.fn();
  const mutate = vi.fn();
  const restoreMutate = vi.fn();
  const hasPermission = vi.fn(() => true);
  const setSearchParams = vi.fn();
  const state = {
    pending: false,
    restorePending: false,
    lessons: [] as Lesson[],
    isLoading: false,
    topics: [] as Topic[],
    detailTopic: null as Topic | null,
    detailTopicError: false,
    lastTopicId: null as number | null,
    createTopicId: null as number | null,
    restoreTopicId: null as number | null,
  };
  const searchParams = new URLSearchParams();
  return { navigate, mutate, restoreMutate, hasPermission, setSearchParams, state, searchParams };
});

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => fixture.navigate,
    // Stateful mock: компонент держит выбор темы в URL (single source of truth),
    // поэтому setSearchParams реально обновляет fixture.searchParams.
    useSearchParams: () => [
      fixture.searchParams,
      (params: URLSearchParams, ...rest: unknown[]) => {
        fixture.searchParams = new URLSearchParams(params.toString());
        fixture.setSearchParams(params, ...rest);
      },
    ],
  };
});

vi.mock('@/shared/rbac/hooks/usePermissions', () => ({
  usePermissions: () => ({ hasPermission: fixture.hasPermission }),
}));

vi.mock('@/shared/context/academic/useAcademicContext', () => ({
  useAcademicContext: () => ({ subjectName: 'Математика', gradeName: '1 класс' }),
}));

vi.mock('@/shared/design-system/components/ConfirmDialog', () => ({
  ConfirmDialog: () => null,
}));

vi.mock('../../topics/hooks/useTopics', () => ({
  useTopics: () => ({ data: fixture.state.topics, isLoading: false, isError: false }),
  // Резолвит тему по id из URL (как реальный бэкенд); fallback — явно заданный detailTopic.
  // Уважает опцию enabled: когда enabled === false, не возвращает данные.
  useTopicDetail: (_context: unknown, topicId: number, options?: { enabled?: boolean }) => ({
    data:
      options?.enabled === false || fixture.state.detailTopicError
        ? null
        : fixture.state.topics.find((t) => t.id === topicId) ?? fixture.state.detailTopic,
    isError: fixture.state.detailTopicError,
  }),
}));

vi.mock('../../lessons/hooks/useLessons', () => ({
  useLessons: (topicId: number | null) => {
    fixture.state.lastTopicId = topicId;
    return { data: fixture.state.lessons, isLoading: fixture.state.isLoading };
  },
  useCreateLesson: (topicId: number) => {
    fixture.state.createTopicId = topicId;
    return { mutate: fixture.mutate, isPending: fixture.state.pending };
  },
  useDeleteLesson: () => ({ mutate: vi.fn(), isPending: false }),
  useRestoreLesson: (topicId: number) => {
    fixture.state.restoreTopicId = topicId;
    return { mutate: fixture.restoreMutate, isPending: fixture.state.restorePending };
  },
}));

const makeLesson = (overrides: Partial<Lesson> = {}): Lesson => ({
  id: 42,
  topicId: 307,
  topicTitle: 'Тема 1',
  code: 'LES-000042',
  title: null,
  description: null,
  estimatedMinutes: null,
  sortOrder: 4,
  status: 'DRAFT',
  currentVersion: 1,
  publishedVersion: null,
  createdAt: '2026-08-01T10:00:00Z',
  updatedAt: '2026-08-01T10:00:00Z',
  ...overrides,
});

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

const context = {} as TopicContext;

function renderSection() {
  return render(<LessonSection context={context} defaultTopicId={307} locked />);
}

function renderUnlocked() {
  return render(<LessonSection context={context} />);
}

function rerenderUnlocked(view: ReturnType<typeof render>) {
  // Мок setSearchParams не триггерит ререндер сам — обновляем дерево вручную,
  // чтобы компонент перечитал ?topicId= из URL.
  view.rerender(<LessonSection context={context} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  fixture.state.pending = false;
  fixture.state.restorePending = false;
  fixture.state.lessons = [];
  fixture.state.isLoading = false;
  fixture.state.topics = [];
  fixture.state.detailTopic = null;
  fixture.state.detailTopicError = false;
  fixture.state.lastTopicId = null;
  fixture.state.createTopicId = null;
  fixture.state.restoreTopicId = null;
  fixture.searchParams = new URLSearchParams();
  fixture.hasPermission.mockReturnValue(true);
});

describe('LessonSection — Draft-first create flow', () => {
  it('нажимает «Создать урок»: POST без payload → navigates в редактор, без диалога', async () => {
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Создать урок' }));

    expect(fixture.mutate).toHaveBeenCalledTimes(1);
    const [payload, handlers] = fixture.mutate.mock.calls[0];
    // POST без тела: не title/code/description/minutes/sortOrder
    expect(payload).toBeUndefined();

    act(() => handlers.onSuccess(makeLesson()));

    // Navigate использует ТОЛЬКО response.id
    expect(fixture.navigate).toHaveBeenCalledTimes(1);
    expect(fixture.navigate).toHaveBeenCalledWith('/content/topics/307/lessons/42/edit');
    // Никакой формы создания НЕ открылось
    expect(screen.queryByLabelText('Название')).not.toBeInTheDocument();
  });

  it('блокирует кнопку пока POST в полёте (double-click не вызывает второй POST)', () => {
    fixture.state.pending = true;
    renderSection();
    expect(screen.getByRole('button', { name: 'Создать урок' })).toBeDisabled();
  });

  it('при ошибке POST не выполняет навигацию, показывает ошибку и возвращает кнопку', async () => {
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Создать урок' }));
    const [, handlers] = fixture.mutate.mock.calls[0];
    act(() => handlers.onError(new Error('PROGRAM_STRUCTURE_READ_ONLY')));

    expect(fixture.navigate).not.toHaveBeenCalled();
    expect(screen.getByText('PROGRAM_STRUCTURE_READ_ONLY')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Создать урок' })).toBeEnabled();
  });

  it('без permission LESSON_CREATE кнопка создания не отображается', () => {
    fixture.hasPermission.mockReturnValue(false);
    renderSection();
    expect(screen.queryByRole('button', { name: 'Создать урок' })).not.toBeInTheDocument();
  });
});

describe('LessonSection — список Draft-уроков', () => {
  it('title=null отображается как «Без названия», статус DRAFT — чипом «Черновик»', () => {
    fixture.state.lessons = [makeLesson()];
    renderSection();

    expect(screen.getByText('Без названия')).toBeInTheDocument();
    expect(screen.getByText('Черновик')).toBeInTheDocument();
  });

  it('урок с названием отображает название и статус PUBLISHED', () => {
    fixture.state.lessons = [makeLesson({ title: 'Сложение чисел', status: 'PUBLISHED' })];
    renderSection();

    expect(screen.getByText('Сложение чисел')).toBeInTheDocument();
    expect(screen.getByText('Опубликован')).toBeInTheDocument();
    expect(screen.queryByText('Без названия')).not.toBeInTheDocument();
  });

  it('клик по строке ведёт на детальную страницу урока (Workspace)', async () => {
    const user = userEvent.setup();
    fixture.state.lessons = [makeLesson({ title: 'Сложение чисел' })];
    renderSection();

    await user.click(screen.getByText('Сложение чисел'));
    expect(fixture.navigate).toHaveBeenCalledWith('/content/topics/307/lessons/42');
  });

  it('клик по строке-кнопке «Открыть урок» ведёт на детальную страницу (один переход)', async () => {
    const user = userEvent.setup();
    fixture.state.lessons = [makeLesson({ title: 'Сложение чисел' })];
    renderSection();

    // Отдельной кнопки «Редактировать» в проде нет: вся строка — ButtonBase «Открыть урок: X».
    await user.click(screen.getByRole('button', { name: 'Открыть урок: Сложение чисел' }));
    expect(fixture.navigate).toHaveBeenCalledTimes(1);
    expect(fixture.navigate).toHaveBeenCalledWith('/content/topics/307/lessons/42');
  });

  it('клик по «Удалить» открывает подтверждение и НЕ инициирует переход строки', async () => {
    const user = userEvent.setup();
    fixture.state.lessons = [makeLesson({ title: 'Сложение чисел' })];
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Удалить урок: Сложение чисел' }));
    expect(fixture.navigate).not.toHaveBeenCalled();
  });
});

describe('LessonSection — ARCHIVED lessons visibility, counter and restore', () => {
  const activeDraft = makeLesson({ id: 1, title: 'Активный черновик', status: 'DRAFT' });
  const activePublished = makeLesson({ id: 2, title: 'Опубликованный урок', status: 'PUBLISHED' });
  const archivedLesson = makeLesson({ id: 3, title: 'Архивный урок', status: 'ARCHIVED' });

  it('по умолчанию скрывает ARCHIVED и считает только активные в «Уроки (N)»', () => {
    fixture.state.lessons = [activeDraft, activePublished, archivedLesson];
    renderSection();

    expect(screen.getByText('Уроки')).toBeInTheDocument();
    expect(screen.getByText('(2)')).toBeInTheDocument();
    expect(screen.getByText('Активный черновик')).toBeInTheDocument();
    expect(screen.getByText('Опубликованный урок')).toBeInTheDocument();
    expect(screen.queryByText('Архивный урок')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Архив (1)' })).toBeInTheDocument();
  });

  it('переключает на «Архив»: показывает только архивные уроки и счётчик архива', async () => {
    const user = userEvent.setup();
    fixture.state.lessons = [activeDraft, activePublished, archivedLesson];
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Архив (1)' }));

    expect(screen.getByRole('button', { name: 'Архив (1)' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('(1)')).toBeInTheDocument();
    expect(screen.getByText('Архивный урок')).toBeInTheDocument();
    expect(screen.queryByText('Активный черновик')).not.toBeInTheDocument();
    expect(screen.queryByText('Опубликованный урок')).not.toBeInTheDocument();
  });

  it('в архиве доступно восстановление урока: вызывает restore mutation с id урока', async () => {
    const user = userEvent.setup();
    fixture.state.lessons = [archivedLesson];
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Архив (1)' }));
    await user.click(screen.getByRole('button', { name: 'Восстановить урок: Архивный урок' }));

    expect(fixture.state.restoreTopicId).toBe(307);
    expect(fixture.restoreMutate).toHaveBeenCalledTimes(1);
    expect(fixture.restoreMutate.mock.calls[0][0]).toBe(3);
    expect(fixture.navigate).not.toHaveBeenCalled();
  });

  it('кнопка восстановления скрыта без permission LESSON_RESTORE', async () => {
    const user = userEvent.setup();
    fixture.hasPermission.mockImplementation((permission: string) => permission !== 'LESSON_RESTORE');
    fixture.state.lessons = [archivedLesson];
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Архив (1)' }));

    expect(screen.getByText('Архивный урок')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Восстановить урок: Архивный урок' })).not.toBeInTheDocument();
  });

  it('если есть только архивные уроки, основной список пуст, а архив доступен по переключателю', () => {
    fixture.state.lessons = [archivedLesson];
    renderSection();

    expect(screen.getByText('Уроки')).toBeInTheDocument();
    expect(screen.getByText('(0)')).toBeInTheDocument();
    expect(screen.getByText('Нет активных уроков')).toBeInTheDocument();
    expect(screen.queryByText('Архивный урок')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Архив (1)' })).toBeInTheDocument();
  });

  it('«Архив (0)» показывает понятное пустое состояние вместо пустой карточки', async () => {
    const user = userEvent.setup();
    fixture.state.lessons = [activeDraft, activePublished];
    renderSection();

    const archiveToggle = screen.getByRole('button', { name: 'Архив (0)' });
    await user.click(archiveToggle);

    expect(archiveToggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Архивных уроков нет')).toBeInTheDocument();
    expect(screen.getByText('Восстановленные из архива уроки снова появятся в основном списке.')).toBeInTheDocument();
    expect(screen.queryByText('Активный черновик')).not.toBeInTheDocument();
    expect(screen.queryByText('Опубликованный урок')).not.toBeInTheDocument();
  });

  it('после восстановления последнего архивного урока в режиме «Архив» остаётся empty state', async () => {
    const user = userEvent.setup();
    fixture.state.lessons = [archivedLesson];
    const view = renderSection();

    await user.click(screen.getByRole('button', { name: 'Архив (1)' }));
    expect(screen.getByText('Архивный урок')).toBeInTheDocument();

    // Сервер вернул восстановленный урок как активный, а пользователь остался во вкладке «Архив».
    act(() => {
      fixture.state.lessons = [activeDraft];
    });
    view.rerender(<LessonSection context={context} defaultTopicId={307} locked />);

    expect(screen.getByRole('button', { name: 'Архив (0)' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Архивных уроков нет')).toBeInTheDocument();
    expect(screen.queryByText('Активный черновик')).not.toBeInTheDocument();
  });
});

describe('LessonSection — Topic selector (unlocked / страница «Уроки»)', () => {
  it('picker виден; без выбора темы уроки не запрашиваются', () => {
    renderUnlocked();

    expect(screen.getByRole('combobox')).toBeInTheDocument();
    expect(screen.getByText('Выберите тему, чтобы увидеть её уроки')).toBeInTheDocument();
    expect(fixture.state.lastTopicId).toBeNull();
  });

  it('выбор темы через picker синхронизирует URL (?topicId=) и запрашивает уроки', async () => {
    fixture.state.topics = [makeTopic()];
    const user = userEvent.setup();
    const view = renderUnlocked();

    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: /Сложение и вычитание/ }));
    rerenderUnlocked(view);

    expect(fixture.setSearchParams).toHaveBeenCalledTimes(1);
    const [params] = fixture.setSearchParams.mock.calls[0];
    expect(params.get('topicId')).toBe('307');
    expect(fixture.state.lastTopicId).toBe(307);
  });

  it('topicId из URL выбирается автоматически (refresh сохраняет выбор)', () => {
    fixture.searchParams = new URLSearchParams('topicId=308');
    fixture.state.detailTopic = makeTopic({ id: 308, title: 'Числа от 1 до 10' });
    renderUnlocked();

    expect(fixture.state.lastTopicId).toBe(308);
    expect(screen.getByDisplayValue('Числа от 1 до 10')).toBeInTheDocument();
    // Контекст предмета («Математика · 1 класс») рендерится на уровне страницы,
    // а не внутри секции — здесь проверяем только выбранную тему.
  });

  it('clear убирает тему: уроки не запрашиваются, topicId удаляется из URL, пустое состояние', async () => {
    fixture.state.topics = [makeTopic()];
    const user = userEvent.setup();
    const view = renderUnlocked();

    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: /Сложение и вычитание/ }));
    rerenderUnlocked(view);
    expect(fixture.state.lastTopicId).toBe(307);

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    rerenderUnlocked(view);

    expect(fixture.state.lastTopicId).toBeNull();
    const lastCall = fixture.setSearchParams.mock.calls[fixture.setSearchParams.mock.calls.length - 1];
    const [params] = lastCall;
    expect(params.get('topicId')).toBeNull();
    expect(screen.getByText('Выберите тему, чтобы увидеть её уроки')).toBeInTheDocument();
  });

  it('смена темы перезапрашивает уроки для новой темы, старый список не остаётся', async () => {
    fixture.state.topics = [makeTopic(), makeTopic({ id: 308, title: 'Числа от 1 до 10' })];
    fixture.state.lessons = [makeLesson({ title: 'Сложение чисел' })];
    const user = userEvent.setup();
    const view = renderUnlocked();

    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: /Сложение и вычитание/ }));
    rerenderUnlocked(view);
    expect(fixture.state.lastTopicId).toBe(307);
    expect(screen.getByText('Сложение чисел')).toBeInTheDocument();

    // Переход на другую тему: пока идёт загрузка — скелетоны, строк старой темы нет
    fixture.state.isLoading = true;
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: /Числа от 1 до 10/ }));
    rerenderUnlocked(view);

    expect(fixture.state.lastTopicId).toBe(308);
    expect(screen.queryByText('Сложение чисел')).not.toBeInTheDocument();
    expect(screen.queryByRole('row')).not.toBeInTheDocument();
  });

  it('«Создать урок» на незакреплённой странице использует выбранную тему и открывает редактор по response.id', async () => {
    fixture.state.topics = [makeTopic()];
    const user = userEvent.setup();
    const view = renderUnlocked();

    // Без выбранной темы кнопки создания нет
    expect(screen.queryByRole('button', { name: 'Создать урок' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: /Сложение и вычитание/ }));
    rerenderUnlocked(view);
    expect(fixture.state.createTopicId).toBe(307);

    await user.click(screen.getByRole('button', { name: 'Создать урок' }));
    const [, handlers] = fixture.mutate.mock.calls[0];
    act(() => handlers.onSuccess(makeLesson()));

    expect(fixture.navigate).toHaveBeenCalledWith('/content/topics/307/lessons/42/edit');
  });

  it('readOnly: выбор темы доступен, создание урока скрыто', async () => {
    fixture.state.topics = [makeTopic()];
    const user = userEvent.setup();
    const view = render(<LessonSection context={context} readOnly />);

    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: /Сложение и вычитание/ }));
    view.rerender(<LessonSection context={context} readOnly />);

    expect(fixture.state.lastTopicId).toBe(307);
    expect(screen.queryByRole('button', { name: 'Создать урок' })).not.toBeInTheDocument();
  });

  describe('LessonSection — edge cases (topic not found / subject change)', () => {
    it('topicId из URL не найден у бэкенда — сбрасывается из URL, селектор пустой', () => {
      fixture.searchParams = new URLSearchParams('topicId=999');
      fixture.state.detailTopicError = true;
      const view = renderUnlocked();
      // useEffect удаляет topicId из URL после первого рендеринга;
      // rerender нужен, чтобы компонент прочитал обновлённые searchParams.
      rerenderUnlocked(view);

      expect(fixture.state.lastTopicId).toBeNull();
      expect(fixture.searchParams.get('topicId')).toBeNull();
      expect(screen.getByText('Выберите тему, чтобы увидеть её уроки')).toBeInTheDocument();
    });

    it('topicId из URL найден — отображается название темы, не плейсхолдер', () => {
      fixture.searchParams = new URLSearchParams('topicId=308');
      fixture.state.detailTopic = makeTopic({ id: 308, title: 'Числа от 1 до 10' });
      renderUnlocked();

      expect(fixture.state.lastTopicId).toBe(308);
      expect(screen.getByDisplayValue('Числа от 1 до 10')).toBeInTheDocument();
      expect(screen.queryByText('Выберите тему, чтобы увидеть её уроки')).not.toBeInTheDocument();
    });

    it('при смене предмета topicId сбрасывается из URL', () => {
      fixture.searchParams = new URLSearchParams('topicId=308');
      fixture.state.detailTopic = makeTopic({ id: 308, title: 'Числа от 1 до 10' });
      const view = renderUnlocked();
      expect(fixture.state.lastTopicId).toBe(308);

      // Смена предмета: контекст получает новый subjectId.
      const contextB = { ...context, subjectId: 999 } as TopicContext;
      view.rerender(<LessonSection context={contextB} />);
      // useEffect удаляет topicId после смены контекста;
      // повторный рендер нужен, чтобы компонент прочитал обновлённые searchParams.
      view.rerender(<LessonSection context={contextB} />);

      expect(fixture.searchParams.get('topicId')).toBeNull();
      expect(fixture.state.lastTopicId).toBeNull();
    });

    it('возврат на тот же предмет не сбрасывает topicId повторно', () => {
      fixture.searchParams = new URLSearchParams('topicId=308');
      fixture.state.detailTopic = makeTopic({ id: 308, title: 'Числа от 1 до 10' });
      const view = renderUnlocked();
      expect(fixture.state.lastTopicId).toBe(308);

      // Повторный рендер с тем же контекстом — topicId остаётся.
      view.rerender(<LessonSection context={context} />);

      expect(fixture.searchParams.get('topicId')).toBe('308');
      expect(fixture.state.lastTopicId).toBe(308);
    });

    it('инициализация topicId из URL в StrictMode (двойной mount)', () => {
      fixture.searchParams = new URLSearchParams('topicId=308');
      fixture.state.detailTopic = makeTopic({ id: 308, title: 'Числа от 1 до 10' });

      // StrictMode: mount → unmount → mount. ref сохраняется между проходами,
      // поэтому topicId не сбрасывается при повторном монтировании.
      render(
        React.createElement(
          React.StrictMode,
          null,
          React.createElement(LessonSection, { context }),
        ),
      );

      expect(fixture.state.lastTopicId).toBe(308);
      expect(screen.getByDisplayValue('Числа от 1 до 10')).toBeInTheDocument();
    });
  });
});