import { useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Box, Button, Typography, CircularProgress, Alert } from '@mui/material';
import {
  InsertDriveFile as FileIcon,
  Download as DownloadIcon,
  DeleteOutline as DeleteIcon,
  Upload as UploadIcon,
} from '@mui/icons-material';
import type { FileBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createFileBlock } from '../../model/adapters';
import { useEditorStore } from '../../model/editorStore';
import { downloadAssetUsingAuth, useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { useLessonEditorContext } from '../../components/LessonEditorContext';
import { useOptionalNotifier } from '@/app/providers/NotifierProvider';

const MAX_FILE_SIZE = 50 * 1024 * 1024;

/**
 * Форматы, реально принимаемые сервером для FILE-ассета.
 *
 * Allowlist расширений на бэкенде шире (docx/xlsx/pptx/txt/md/csv), но
 * magic-byte проверка их не пропускает: у OOXML-контейнеров сигнатура ZIP,
 * а у текстовых форматов сигнатуры нет вовсе. Проходят только PDF, ZIP и
 * EPUB (см. FileTypePolicy.verifyMagicBytes) — пикер и подпись обязаны
 * совпадать с этим набором, иначе пользователь получает отказ сервера.
 */
const FILE_ACCEPT = '.pdf,.epub,.zip';

const FILE_FORMATS_HINT = 'PDF, EPUB, ZIP · до 50 МБ';

/**
 * Скачивание — операция ЧТЕНИЯ.
 *
 * Бэкенд требует только LESSON_VIEW (`MediaAssetController.downloadByUuid`),
 * то же право, что и на чтение самого урока. `readOnly` запрещает ИЗМЕНЕНИЕ,
 * а не чтение, поэтому кнопка «Скачать» доступна и в read-only-редакторе, и
 * в опубликованном рендерере (режим ученика) — единый контракт для обоих.
 */
function FileCard({ block, actions }: { block: FileBlock; actions?: ReactNode }): ReactNode {
  const notifier = useOptionalNotifier();

  const download = (): void => {
    downloadAssetUsingAuth(block.data.assetId, block.data.title).catch((error: unknown) => {
      // Молчаливый прогон ошибки выглядел бы как «кнопка не работает»:
      // сообщаем причину явно (ApiError несёт текст отказа сервера).
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'Не удалось скачать файл. Проверьте доступ к уроку.';
      notifier?.notifyError(message);
    });
  };

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        p: 1.5,
        borderRadius: 2,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'action.hover',
      }}
    >
      <FileIcon sx={{ color: 'primary.main', fontSize: 32, flexShrink: 0 }} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {block.data.title ?? 'Вложение'}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Файл урока
        </Typography>
      </Box>
      <Button size="small" startIcon={<DownloadIcon fontSize="small" />} onClick={download}>
        Скачать
      </Button>
      {actions}
    </Box>
  );
}

export function FileBlockEditor({ block, readOnly }: { block: FileBlock; readOnly?: boolean }): ReactNode {
  const { lessonId } = useLessonEditorContext();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const upload = useLessonAssetUpload(lessonId);
  const [error, setError] = useState<string | null>(null);

  const commitData = (data: FileBlock['data']): void => {
    useEditorStore.getState().updateBlock(block.id, () => data);
  };

  const pending = upload.isPending;

  const pickFile = (): void => {
    // Пока идёт загрузка, новый выбор файла не открываем — иначе поверх
    // текущего запроса можно запустить второй.
    if (pending) return;
    fileInputRef.current?.click();
  };

  const onFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    // Сбрасываем value: иначе повторный выбор того же файла не даст change.
    event.target.value = '';
    if (!file) return;
    // Новая попытка начинается с чистого состояния: прошлый отказ сервера
    // не должен висеть рядом с новой ошибкой (или с успешной загрузкой).
    upload.reset();
    if (file.size > MAX_FILE_SIZE) {
      setError('Размер файла не должен превышать 50 МБ.');
      return;
    }
    setError(null);
    upload.mutate(file, {
      onSuccess: (asset) => {
        commitData({ assetId: asset.assetUuid, title: file.name });
      },
    });
  };

  const remove = (): void => {
    // Удаляется БЛОК документа. Сам ассет остаётся в хранилище: физического
    // удаления ассетов на платформе нет (IMAGE/AUDIO/PDF/EPUB — так же), а
    // файл может быть привязан к другому блоку или уроку.
    useEditorStore.getState().deleteBlock(block.id);
  };

  // Сообщение сервера информативнее общей заглушки: ApiError несёт текст
  // причины отказа (например, несовпадение расширения и содержимого).
  const uploadErrorMessage =
    upload.error instanceof Error && upload.error.message
      ? upload.error.message
      : 'Не удалось загрузить файл. Проверьте размер и формат.';

  const hasAsset = Boolean(block.data.assetId);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {/* ОДИН input на обе ветки: кнопка «Заменить» обязана дотянуться до него
          и когда файл уже загружен. Раньше input жил только в ветке
          «файла ещё нет», поэтому в ветке «файл есть» ref.current === null и
          диалог выбора не открывался вовсе. */}
      {!readOnly && (
        <input
          ref={fileInputRef}
          type="file"
          accept={FILE_ACCEPT}
          hidden
          aria-hidden="true"
          onChange={onFileChange}
          tabIndex={-1}
        />
      )}

      {!hasAsset ? (
        <Box
          onClick={pending ? undefined : pickFile}
          role="button"
          tabIndex={0}
          aria-label="Загрузить файл"
          aria-busy={pending}
          aria-disabled={pending}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !pending) {
              e.preventDefault();
              pickFile();
            }
          }}
          sx={{
            border: '1.5px dashed',
            borderColor: 'divider',
            borderRadius: 2,
            py: 2,
            px: 2,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 0.75,
            color: 'text.secondary',
            cursor: pending ? 'default' : 'pointer',
            '&:hover': { bgcolor: 'action.hover' },
            '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
          }}
        >
          {pending ? <CircularProgress size={24} /> : <UploadIcon />}
          <Typography variant="body2">{pending ? 'Загрузка…' : 'Загрузить файл'}</Typography>
          <Typography variant="caption" color="text.disabled">
            {FILE_FORMATS_HINT}
          </Typography>
        </Box>
      ) : (
        <FileCard
          block={block}
          actions={
            <>
              {!readOnly && (
                <Button size="small" startIcon={<UploadIcon fontSize="small" />} onClick={pickFile} disabled={pending}>
                  Заменить
                </Button>
              )}
              {!readOnly && (
                <Button size="small" color="error" startIcon={<DeleteIcon fontSize="small" />} onClick={remove}>
                  Удалить
                </Button>
              )}
            </>
          }
        />
      )}

      {/* Ошибки видны в обеих ветках: отказ при ЗАМЕНЕ файла тоже должен
          сообщать пользователю, а не оставаться за пределами карточки. */}
      {error != null && (
        <Alert severity="error" sx={{ py: 0.25 }}>
          {error}
        </Alert>
      )}
      {upload.isError && (
        <Alert severity="error" sx={{ py: 0.25 }}>
          {uploadErrorMessage}
        </Alert>
      )}
    </Box>
  );
}

function FileBlockRenderer({ block }: { block: FileBlock }): ReactNode {
  return <FileCard block={block} />;
}

export const fileBlockDefinition: BlockDefinition<FileBlock> = {
  type: 'FILE',
  label: 'Файл',
  description: 'Вложение для учащихся',
  icon: <FileIcon fontSize="small" />,
  createDefault: () => createFileBlock(),
  render: (block) => <FileBlockRenderer block={block} />,
  editor: (props) => <FileBlockEditor {...props} block={props.block} />,
};
