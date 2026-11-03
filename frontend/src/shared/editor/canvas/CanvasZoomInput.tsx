import { useState, useCallback, useRef, useEffect } from 'react';
import { Typography, TextField, Box } from '@mui/material';
import { useViewport, useReactFlow } from '@xyflow/react';

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2;

interface CanvasZoomInputProps {
  minZoom?: number;
  maxZoom?: number;
}

export function CanvasZoomInput({ minZoom = MIN_ZOOM, maxZoom = MAX_ZOOM }: CanvasZoomInputProps) {
  const { zoom, x, y } = useViewport();
  const { setViewport } = useReactFlow();
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const percent = Math.round(zoom * 100);

  const apply = useCallback(
    (value: string) => {
      const minPercent = Math.round(minZoom * 100);
      const maxPercent = Math.round(maxZoom * 100);
      const raw = value.replace(/[^0-9]/g, '');
      const num = raw === '' ? NaN : parseInt(raw, 10);
      if (Number.isNaN(num) || num < minPercent || num > maxPercent) {
        // invalid / out of range: revert to current
        setEditing(false);
        setDraft('');
        return;
      }
      const newZoom = num / 100;
      const clamped = Math.max(minZoom, Math.min(maxZoom, newZoom));
      // Preserve center using current viewport position
      setViewport({ x, y, zoom: clamped }, { duration: 200 });
      setEditing(false);
      setDraft('');
    },
    [setViewport, x, y, minZoom, maxZoom]
  );

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  if (editing) {
    return (
      <Box sx={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 48, px: 0.25 }}>
        <TextField
          inputRef={inputRef}
          variant="standard"
          size="small"
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              apply(draft ? draft + '%' : String(percent));
            } else if (e.key === 'Escape') {
              setEditing(false);
              setDraft('');
            }
          }}
          onBlur={() => {
            setTimeout(() => {
              apply(draft && draft.length > 0 ? draft : String(percent));
            }, 50);
          }}
          inputProps={{
            'aria-label': 'Задать масштаб',
            style: { textAlign: 'center', padding: '2px 4px', fontVariantNumeric: 'tabular-nums', width: 42, fontSize: '0.75rem' },
          }}
          sx={{
            '& .MuiInputBase-root:before': { borderBottomColor: 'divider' },
            '& .MuiInputBase-root:after': { borderBottomColor: 'primary.main' },
          }}
        />
      </Box>
    );
  }

  return (
    <Typography
      variant="caption"
      aria-label={`Масштаб ${percent}%`}
      aria-live="off"
      data-testid="canvas-zoom-label"
      onClick={() => {
        setDraft(String(percent));
        setEditing(true);
      }}
      sx={{
        color: 'text.secondary',
        fontVariantNumeric: 'tabular-nums',
        lineHeight: 1.5,
        minWidth: 40,
        px: 0.25,
        textAlign: 'center',
        userSelect: 'none',
        cursor: 'pointer',
        '&:hover': { color: 'text.primary', textDecoration: 'underline' },
      }}
      title="Нажмите, чтобы задать масштаб"
    >
      {`${percent}%`}
    </Typography>
  );
}
