import { useState } from 'react';
import { Box, Button, Chip, Typography } from '@mui/material';
import type { SentenceToken } from '../../questions/types/Question';

interface SentenceBuilderPlayerProps {
  tokens: SentenceToken[]; // shuffled tokens from backend
  onSubmit: (tokenIds: string[]) => void;
  submitting?: boolean;
}

export const SentenceBuilderPlayer: React.FC<SentenceBuilderPlayerProps> = ({ tokens, onSubmit, submitting }) => {
  const [selected, setSelected] = useState<SentenceToken[]>([]);

  const available = tokens.filter(t => !selected.some(s => s.id === t.id));

  const select = (t: SentenceToken) => setSelected(prev => [...prev, t]);
  const deselect = (t: SentenceToken) => setSelected(prev => prev.filter(s => s.id !== t.id));

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box>
        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>Ваш ответ</Typography>
        <Box sx={{ minHeight: 48, p: 1, border: '1px dashed', borderColor: 'divider', borderRadius: 1, display: 'flex', flexWrap: 'wrap', gap: 1, mt: 0.5 }}>
          {selected.length === 0 ? (
            <Typography variant="body2" sx={{ color: 'text.disabled' }}>Нажмите на слова ниже чтобы собрать предложение</Typography>
          ) : selected.map(t => (
            <Chip key={t.id} label={t.text} onClick={() => deselect(t)} color="primary" />
          ))}
        </Box>
      </Box>
      <Box>
        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>Банк слов</Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 0.5 }}>
          {available.map(t => (
            <Chip key={t.id} label={t.text} onClick={() => select(t)} variant="outlined" />
          ))}
          {available.length === 0 && <Typography variant="caption" sx={{ color: 'text.secondary' }}>Все слова выбраны</Typography>}
        </Box>
      </Box>
      <Button variant="contained" disabled={selected.length !== tokens.length || submitting} onClick={() => onSubmit(selected.map(s => s.id))}>
        Отправить
      </Button>
    </Box>
  );
};
