import { useState } from 'react';
import { Box, Typography, TextField, CircularProgress, Alert, Pagination } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { SchoolPointAudioPlayer } from '../../../shared/audio';

export const MediaPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const size = 20;

  const { data, isLoading, error } = useQuery({
    queryKey: ['media', search, page],
    queryFn: async () => {
      const query = new URLSearchParams();
      if (search) query.set('search', search);
      query.set('page', String(page));
      query.set('size', String(size));
      const res = await fetch(`/api/v1/assets/my-audio?${query.toString()}`);
      if (!res.ok) throw new Error('Failed to load media');
      return res.json();
    },
  });

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h5" gutterBottom>Медиа</Typography>
      <TextField
        label="Поиск"
        value={search}
        onChange={(e) => { setSearch(e.target.value); setPage(0); }}
        sx={{ mb: 2, maxWidth: 400 }}
      />
      {isLoading && <CircularProgress />}
      {error && <Alert severity="error">{(error as Error).message}</Alert>}
      {data && (
        <>
          <Typography variant="body2" sx={{ mb: 1 }}>
            {data.totalElements != null ? `Найдено: ${data.totalElements}` : ''}
          </Typography>
          {Array.isArray(data.content) && data.content.length === 0 && (
            <Typography color="text.secondary">Файлов пока нет.</Typography>
          )}
          {data.content?.map((asset: any) => (
            <Box key={asset.assetStorageKey} sx={{ mb: 2, border: 1, borderColor: 'divider', borderRadius: 1, p: 2 }}>
              <Typography variant="subtitle1">{asset.title || 'Без названия'}</Typography>
              <Typography variant="body2" color="text.secondary">{asset.mimeType} · {asset.sizeBytes ? `${asset.sizeBytes} B` : '—'}</Typography>
              <SchoolPointAudioPlayer assetUuid={asset.assetStorageKey} title={asset.title ?? undefined} />
            </Box>
          ))}
          {data.totalPages > 1 && (
            <Pagination count={data.totalPages} page={page + 1} onChange={(_, p) => setPage(p - 1)} />
          )}
        </>
      )}
    </Box>
  );
};
