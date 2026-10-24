import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePdfExport } from './usePdfExport';
import type { ExportLessonDocument } from '../types/ExportDocument';

const notifyError = vi.hoisted(() => vi.fn());
const notifyInfo = vi.hoisted(() => vi.fn());

// The shared notifier is the single place where the user sees the outcome.
vi.mock('@/app/providers/NotifierProvider', () => ({
  useOptionalNotifier: () => ({ notify: notifyInfo, notifySuccess: vi.fn(), notifyError }),
}));

const DOC: ExportLessonDocument = {
  kind: 'lesson',
  title: 'Урок',
  blocks: [{ type: 'text', id: 'b1', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Привет' }] }] }],
};

const fetchMock = vi.fn();
let clickSpy: ReturnType<typeof vi.spyOn>;
let createObjectUrlMock: ReturnType<typeof vi.fn>;
let revokeObjectUrlMock: ReturnType<typeof vi.fn>;

const pdfResponse = (body = '%PDF-1.4 test') => ({
  ok: true,
  status: 200,
  blob: async () => new Blob([body], { type: 'application/pdf' }),
});

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  createObjectUrlMock = vi.fn(() => 'blob:mock');
  revokeObjectUrlMock = vi.fn();
  Object.defineProperty(URL, 'createObjectURL', { value: createObjectUrlMock, writable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectUrlMock, writable: true });
  // The download is triggered by an anchor click — jsdom cannot navigate.
  clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  // The failure is reported to the console, not to the user.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('usePdfExport — ошибки сервиса рендеринга', () => {
  it('недоступный сервис: понятное сообщение без технических деталей', async () => {
    // Транспортная ошибка браузера (сервис не запущен / сеть недоступна).
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    expect(notifyError).toHaveBeenCalledTimes(1);
    const message = notifyError.mock.calls[0][0] as string;
    expect(message).toBe('Не удалось создать PDF. Попробуйте ещё раз позже');
    // Внутренние детали пользователю не показываются.
    expect(message).not.toContain('Failed to fetch');
    expect(message).not.toContain('localhost:3001');
    expect(message).not.toContain('ERR_CONNECTION_REFUSED');
    expect(result.current.error).toBe(message);
    expect(result.current.isExporting).toBe(false);
    // Файл не создаётся и скачивание не инициируется.
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it('ошибка сервиса 500: то же сообщение о недоступности', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({ message: 'PDF generation failed' }) });

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    expect(notifyError).toHaveBeenCalledTimes(1);
    expect(notifyError.mock.calls[0][0]).toBe('Не удалось создать PDF. Попробуйте ещё раз позже');
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it('отказ по содержимому (4xx): отдельное сообщение', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 413, json: async () => ({ message: 'HTML too large' }) });

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    expect(notifyError).toHaveBeenCalledTimes(1);
    const message = notifyError.mock.calls[0][0] as string;
    expect(message).toContain('Не удалось создать PDF');
    expect(message).not.toContain('HTML too large');
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it('после ошибки экспорт можно повторить', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      blob: async () => new Blob(['%PDF-'], { type: 'application/pdf' }),
    });

    const { result } = renderHook(() => usePdfExport());

    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });
    expect(notifyError).toHaveBeenCalledTimes(1);
    expect(result.current.error).not.toBeNull();

    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    // Повторная попытка успешна: уведомление об ошибке не повторяется,
    // файл скачивается.
    expect(notifyError).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('успешный экспорт: сообщения об ошибке нет, файл скачивается', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      blob: async () => new Blob(['%PDF-'], { type: 'application/pdf' }),
    });

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    expect(notifyError).not.toHaveBeenCalled();
    expect(result.current.error).toBeNull();
    expect(result.current.isExporting).toBe(false);
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });
});

describe('usePdfExport — доставка файла', () => {
  it('сообщение подтверждает только запуск скачивания, а не сохранение файла', async () => {
    fetchMock.mockResolvedValue(pdfResponse());

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    expect(clickSpy).toHaveBeenCalledTimes(1);
    // Браузер не сообщает странице о сохранении файла: подтверждать его нельзя.
    expect(notifyInfo).toHaveBeenCalledTimes(1);
    const [message, severity] = notifyInfo.mock.calls[0] as [string, string];
    expect(message).toBe(
      'Скачивание PDF начато. Если файл не появился, разрешите скачивание в браузере и повторите экспорт'
    );
    expect(message).not.toMatch(/сохран|скачан/i);
    expect(severity).toBe('info');
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('имя файла берётся из переданного названия', async () => {
    fetchMock.mockResolvedValue(pdfResponse());

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Первый урок по PS');
    });

    const link = clickSpy.mock.instances[0] as HTMLAnchorElement;
    expect(link.download).toBe('Первый урок по PS.pdf');
    expect(link.href).toContain('blob:mock');
  });

  it('документ без названия сохраняет осмысленное имя файла', async () => {
    fetchMock.mockResolvedValue(pdfResponse());

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf({ kind: 'lesson', blocks: [] });
    });

    const link = clickSpy.mock.instances[0] as HTMLAnchorElement;
    expect(link.download).toBe('Документ.pdf');
  });

  it('пустое имя файла: в запрос не уходит null, имя файла остаётся осмысленным', async () => {
    fetchMock.mockResolvedValue(pdfResponse());

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      // Название задания может оказаться пустым (у урока без названия).
      await result.current.exportPdf({ kind: 'lesson', title: null, blocks: [] }, null);
    });

    // В сервис уходит запрос без имени файла, а не `null`.
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(init.body as string) as { filename?: string };
    expect(body.filename).toBeUndefined();

    const link = clickSpy.mock.instances[0] as HTMLAnchorElement;
    expect(link.download).toBe('Документ.pdf');
  });

  it('object URL не освобождается по таймеру после экспорта', async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockResolvedValue(pdfResponse());

      const { result } = renderHook(() => usePdfExport());
      await act(async () => {
        await result.current.exportPdf(DOC, 'Урок');
      });

      expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
      // Синхронный или отложенный revoke может отменить медленное скачивание
      // (диалог сохранения, проверка расширением): URL живёт до следующего
      // экспорта или до выгрузки страницы.
      expect(revokeObjectUrlMock).not.toHaveBeenCalled();

      await act(async () => {
        vi.advanceTimersByTime(60_000);
      });

      expect(revokeObjectUrlMock).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('object URL предыдущего экспорта освобождается при следующем экспорте', async () => {
    createObjectUrlMock.mockReturnValueOnce('blob:first').mockReturnValueOnce('blob:second');
    fetchMock.mockResolvedValue(pdfResponse());

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });
    expect(revokeObjectUrlMock).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    expect(revokeObjectUrlMock).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlMock).toHaveBeenCalledWith('blob:first');
  });

  it('object URL освобождается при выгрузке страницы', async () => {
    fetchMock.mockResolvedValue(pdfResponse());

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(revokeObjectUrlMock).toHaveBeenCalledWith('blob:mock');
  });

  it('временная ссылка не остаётся в документе', async () => {
    fetchMock.mockResolvedValue(pdfResponse());

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    expect(document.querySelectorAll('a[href^="blob:"]')).toHaveLength(0);
  });

  it('ошибка при запуске скачивания: понятное сообщение, успеха нет, URL освобождён', async () => {
    fetchMock.mockResolvedValue(pdfResponse());
    clickSpy.mockImplementation(() => {
      throw new Error('download blocked');
    });

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    expect(notifyError).toHaveBeenCalledTimes(1);
    expect(notifyInfo).not.toHaveBeenCalled();
    expect(result.current.error).toBe('Не удалось создать PDF. Попробуйте ещё раз позже');
    expect(result.current.isExporting).toBe(false);
    // Скачивание не запущено — blob больше не нужен.
    expect(revokeObjectUrlMock).toHaveBeenCalledWith('blob:mock');
  });

  it('невалидная ссылка скачивания: файл не запрашивается, понятная ошибка', async () => {
    fetchMock.mockResolvedValue(pdfResponse());
    // Защитная проверка: без blob-адреса браузер молча проигнорирует клик.
    createObjectUrlMock.mockReturnValue('');

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    expect(clickSpy).not.toHaveBeenCalled();
    expect(notifyInfo).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBe('Не удалось создать PDF. Попробуйте ещё раз позже');
  });
});

describe('usePdfExport — некорректный ответ сервиса', () => {
  it('пустое тело ответа: файл не скачивается, понятное сообщение', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      blob: async () => new Blob([], { type: 'application/pdf' }),
    });

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    expect(clickSpy).not.toHaveBeenCalled();
    expect(notifyInfo).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledTimes(1);
    expect(notifyError.mock.calls[0][0]).toBe('Не удалось создать PDF. Попробуйте ещё раз позже');
    expect(result.current.error).toBe('Не удалось создать PDF. Попробуйте ещё раз позже');
  });

  it('чужой формат ответа (JSON со статусом 200): файл не скачивается', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      blob: async () => new Blob(['{"message":"not a pdf"}'], { type: 'application/json' }),
    });

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    expect(clickSpy).not.toHaveBeenCalled();
    expect(notifyInfo).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledTimes(1);
    expect(result.current.error).not.toBeNull();
  });

  it('бинарный мусор без сигнатуры PDF: файл не скачивается', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      blob: async () => new Blob(['<html>error</html>'], { type: 'application/pdf' }),
    });

    const { result } = renderHook(() => usePdfExport());
    await act(async () => {
      await result.current.exportPdf(DOC, 'Урок');
    });

    expect(clickSpy).not.toHaveBeenCalled();
    expect(notifyInfo).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledTimes(1);
  });
});
