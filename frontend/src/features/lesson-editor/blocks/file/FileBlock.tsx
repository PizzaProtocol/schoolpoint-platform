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

const MAX_FILE_SIZE = 50 * 1024 * 1024;

function FileBlockEditor({ block, readOnly }: { block: FileBlock; readOnly?: boolean }): ReactNode {
  const { lessonId } = useLessonEditorContext();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const upload = useLessonAssetUpload(lessonId);
  const [error, setError] = useState<string | null>(null);

  const commitData = (data: FileBlock['data']): void => {
    useEditorStore.getState().updateBlock(block.id, () => data);
  };

  const pickFile = (): void => fileInputRef.current?.click();

  const onFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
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
    useEditorStore.getState().deleteBlock(block.id);
  };

  const pending = upload.isPending;

  if (!block.data.assetId) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <input
          ref={fileInputRef}
          type="file"
          hidden
          aria-hidden="true"
          onChange={onFileChange}
          tabIndex={-1}
        />
        <Box
          onClick={pending ? undefined : pickFile}
          role="button"
          tabIndex={0}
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
          aria-label="Загрузить файл"
        >
          {pending ? <CircularProgress size={24} /> : <UploadIcon />}
          <Typography variant="body2">{pending ? 'Загрузка…' : 'Загрузить файл'}</Typography>
          <Typography variant="caption" color="text.disabled">
            PDF, DOCX, XLSX, PPTX, TXT и другие · до 50 МБ
          </Typography>
        </Box>
        {error != null && (
          <Alert severity="error" sx={{ py: 0.25 }}>
            {error}
          </Alert>
        )}
        {upload.isError && (
          <Alert severity="error" sx={{ py: 0.25 }}>
            Не удалось загрузить файл. Проверьте размер и формат.
          </Alert>
        )}
      </Box>
    );
  }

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
      {!readOnly && (
        <Button
          size="small"
          startIcon={<DownloadIcon fontSize="small" />}
          onClick={() => {
            downloadAssetUsingAuth(block.data.assetId).catch(() => undefined);
          }}
        >
          Скачать
        </Button>
      )}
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
    </Box>
  );
}

function FileBlockRenderer({ block }: { block: FileBlock }): ReactNode {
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
      <Button
        size="small"
        startIcon={<DownloadIcon fontSize="small" />}
        onClick={() => {
          downloadAssetUsingAuth(block.data.assetId).catch(() => undefined);
        }}
      >
        Скачать
      </Button>
    </Box>
  );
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