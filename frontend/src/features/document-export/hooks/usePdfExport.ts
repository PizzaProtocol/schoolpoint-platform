/**
 * usePdfExport — hook for server-side PDF generation via renderer-service.
 *
 * Sends the ExportDocument HTML to the Playwright-based renderer-service
 * and receives a PDF blob in return.
 *
 * Error handling: the user only ever sees a short, actionable message — the
 * renderer address, the HTTP status and the browser's transport error
 * (`TypeError: Failed to fetch`, `ERR_CONNECTION_REFUSED`) never reach the UI.
 * The failure is reported through the shared notifier, and the promise RESOLVES
 * (the message is exposed via `error`): the export button is invoked from
 * `void`-callbacks, so a rejection would surface as an unhandled promise
 * rejection instead of a user-facing message.
 *
 * Delivery: the PDF is handed to the browser as a blob download. A web page
 * cannot observe whether the browser accepted that download or wrote the file
 * (no completion event exists), so the hook reports only the dispatch of the
 * command — never an unverified "file saved". The object URL is kept until it
 * is certainly no longer needed (next export / page unload) instead of being
 * revoked on a timer that could cancel a slow or user-confirmed download.
 */

import { useState, useCallback, useEffect, useRef } from 'react';
import type { ExportDocument } from '../types/ExportDocument';
import { renderToHtml } from '../renderer/htmlRenderer';
import { useOptionalNotifier } from '@/app/providers/NotifierProvider';
import { reportAsyncFailure } from '@/shared/lib/browser/thirdPartyExtensionErrors';
import { authStorageService } from '@/shared/services/auth';

interface UsePdfExportResult {
  /**
   * Имя файла может быть пустым: документ без названия — обычный случай
   * (API отдаёт `title` только когда оно заполнено), поэтому вызывающий код
   * передаёт `null`/`undefined` вместо подстановки.
   */
  exportPdf: (doc: ExportDocument, filename?: string | null) => Promise<void>;
  isExporting: boolean;
  error: string | null;
  progress: number;
}

const RENDERER_SERVICE_URL =
  import.meta.env.VITE_RENDERER_SERVICE_URL ?? 'http://localhost:3001';

/** Сервис недоступен или не справился — действие можно повторить позже. */
const EXPORT_UNAVAILABLE_MESSAGE = 'Не удалось создать PDF. Попробуйте ещё раз позже';

/** Документ отклонён сервисом — причина в содержимом. */
const EXPORT_CONTENT_MESSAGE =
  'Не удалось создать PDF: документ не удалось обработать. Повторите попытку или упростите содержимое урока.';

/**
 * Подтверждение отправки команды скачивания.
 *
 * Браузер не сообщает веб-странице, принял ли он скачивание и сохранил ли файл
 * (см. ниже), поэтому сообщение не утверждает, что файл уже сохранён: оно
 * описывает только то, что действительно произошло, и подсказывает, что делать,
 * если файл не появился (например, скачивание заблокировано настройкой или
 * расширением браузера).
 */
const EXPORT_STARTED_MESSAGE =
  'Скачивание PDF начато. Если файл не появился, разрешите скачивание в браузере и повторите экспорт';

/** Имя файла, если у документа нет названия. */
const DEFAULT_FILE_NAME = 'Документ';

/** Сигнатура PDF-файла — первые байты любого валидного документа. */
const PDF_SIGNATURE = '%PDF-';

/**
 * Translates a failure into a user-facing message.
 *
 * A transport failure (the service is not running, the network is down — no
 * response status at all) and an unavailable service response (5xx, 429, 408,
 * 404) mean the same for the user: try again later. A 4xx rejection means the
 * document itself was refused.
 */
function toUserMessage(responseStatus: number | null): string {
  const isContentRejection =
    responseStatus != null &&
    responseStatus >= 400 &&
    responseStatus < 500 &&
    responseStatus !== 408 &&
    responseStatus !== 429;
  return isContentRejection ? EXPORT_CONTENT_MESSAGE : EXPORT_UNAVAILABLE_MESSAGE;
}

/**
 * Checks that the service really returned a PDF.
 *
 * An empty body or a foreign format (e.g. a JSON error served with status 200)
 * must not be handed to the user as a downloaded `.pdf` — such a file is
 * broken, and the export is not a success.
 */
async function isPdfPayload(blob: Blob): Promise<boolean> {
  if (blob.size === 0) return false;
  const contentType = (blob.type ?? '').toLowerCase();
  if (contentType && !contentType.includes('pdf')) return false;
  const header = await blob.slice(0, PDF_SIGNATURE.length).text();
  return header === PDF_SIGNATURE;
}

export function usePdfExport(): UsePdfExportResult {
  // The notifier is optional: the hook is also rendered outside the app shell
  // (isolated tests, previews) — there the failure stays in `error` only.
  const notifier = useOptionalNotifier();
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  /**
   * Object URL последнего экспорта, который ещё может читать браузер.
   *
   * Момент, когда браузер закончил читать blob, веб-странице неизвестен: при
   * включённом «спрашивать, куда сохранять» он забирает данные уже после ответа
   * пользователя, а расширения и политики могут отложить старт загрузки. Таймер
   * здесь не годится — он либо отменяет медленное скачивание, либо освобождает
   * URL слишком поздно. Поэтому URL живёт достоверно ненужный срок: до
   * следующего экспорта (тот файл уже не нужен) и до выгрузки страницы.
   */
  const objectUrlRef = useRef<string | null>(null);

  const releaseObjectUrl = useCallback(() => {
    if (objectUrlRef.current == null) return;
    URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
  }, []);

  useEffect(() => {
    window.addEventListener('pagehide', releaseObjectUrl);
    return () => window.removeEventListener('pagehide', releaseObjectUrl);
  }, [releaseObjectUrl]);

  const exportPdf = useCallback(
    async (doc: ExportDocument, filename?: string | null) => {
      setIsExporting(true);
      setError(null);
      setProgress(0);

      let responseStatus: number | null = null;
      try {
        const html = renderToHtml(doc);

        setProgress(30);

        const response = await fetch(`${RENDERER_SERVICE_URL}/render/pdf`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authStorageService.getAccessToken() ?? ''}`,
          },
          // Имя файла для сервиса: явное имя → название документа → ничего
          // (сервис сам подставит «document»).
          body: JSON.stringify({ html, filename: filename ?? doc.title ?? undefined }),
        });
        responseStatus = response.status;

        setProgress(80);

        if (!response.ok) {
          throw new Error(EXPORT_UNAVAILABLE_MESSAGE);
        }

        const blob = await response.blob();
        if (!(await isPdfPayload(blob))) {
          throw new Error('Renderer service returned a payload that is not a PDF');
        }
        setProgress(100);

        // Предыдущий файл больше не нужен: освобождаем его URL.
        releaseObjectUrl();

        const fileName = `${filename || doc.title || DEFAULT_FILE_NAME}.pdf`;
        const url = URL.createObjectURL(blob);

        // Команда скачивания должна быть валидной: без blob-адреса и имени
        // файла браузер молча проигнорирует клик — сообщать об успехе нельзя.
        if (!url.startsWith('blob:') || !fileName) {
          // Адрес уже создан, но скачивание по нему невозможно.
          if (url) URL.revokeObjectURL(url);
          throw new Error('Download link is not a valid blob download');
        }

        objectUrlRef.current = url;

        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        link.style.display = 'none';

        document.body.appendChild(link);
        try {
          link.click();
        } catch (err) {
          // Скачивание не запущено — blob больше не нужен.
          releaseObjectUrl();
          throw err;
        } finally {
          link.remove();
        }

        // Браузер не сообщает странице, принял ли он скачивание и сохранил ли
        // файл. Подтверждаем ровно то, что известно: команда отправлена.
        notifier?.notify(EXPORT_STARTED_MESSAGE, 'info');
      } catch (err) {
        // The technical reason (transport error, status, stack) stays in the
        // console; the user gets a short actionable message.
        reportAsyncFailure('PDF export', err);
        const message = toUserMessage(responseStatus);
        setError(message);
        notifier?.notifyError(message);
      } finally {
        setIsExporting(false);
      }
    },
    [notifier, releaseObjectUrl],
  );

  return { exportPdf, isExporting, error, progress };
}
