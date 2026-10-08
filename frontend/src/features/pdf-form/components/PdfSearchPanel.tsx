import React, { useRef, useEffect } from 'react';
import {
  Popover,
  Box,
  TextField,
  IconButton,
  Typography,
  Tooltip,
} from '@mui/material';
import {
  Search as SearchIcon,
  ArrowUpward as PreviousIcon,
  ArrowDownward as NextIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import type { SearchResult } from '../hooks/usePdfSearch';

interface PdfSearchPanelProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  query: string;
  onQueryChange: (query: string) => void;
  currentIndex: number;
  resultCount: number;
  onNext: () => void;
  onPrevious: () => void;
  activeResult: SearchResult | null;
}

export function PdfSearchPanel({
  open,
  anchorEl,
  onClose,
  query,
  onQueryChange,
  currentIndex,
  resultCount,
  onNext,
  onPrevious,
  activeResult,
}: PdfSearchPanelProps): React.JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!open) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        onNext();
      } else if (e.key === 'Enter' && e.shiftKey) {
        e.preventDefault();
        onPrevious();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, onNext, onPrevious]);

  const displayCount = resultCount > 0 ? `${currentIndex + 1} / ${resultCount}` : '0 / 0';

  return (
    <Popover
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{
        paper: {
          sx: {
            mt: 0.5,
            minWidth: 320,
            p: 1,
          },
        },
      }}
      disableRestoreFocus
    >
      <Box ref={containerRef} sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <TextField
            ref={inputRef}
            size="small"
            placeholder="Search in document…"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            autoFocus
            fullWidth
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            sx={{ '& .MuiInputBase-input': { py: 0.5, fontSize: '0.85rem' } }}
          />
          <IconButton size="small" onClick={onClose} aria-label="Close search">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        {resultCount > 0 && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Tooltip title="Previous (Shift+Enter)">
              <span>
                <IconButton size="small" onClick={onPrevious} aria-label="Previous result">
                  <PreviousIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
            <Typography
              variant="body2"
              sx={{
                minWidth: 50,
                textAlign: 'center',
                fontVariantNumeric: 'tabular-nums',
                fontSize: '0.8rem',
                color: 'text.secondary',
                userSelect: 'none',
              }}
            >
              {displayCount}
            </Typography>
            <Tooltip title="Next (Enter)">
              <span>
                <IconButton size="small" onClick={onNext} aria-label="Next result">
                  <NextIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          </Box>
        )}

        {resultCount === 0 && query && (
          <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center', py: 0.5 }}>
            No results found for "{query}"
          </Typography>
        )}

        {activeResult && (
          <Typography variant="caption" sx={{ color: 'text.secondary', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Page {activeResult.pageIndex + 1}: {activeResult.lineText}
          </Typography>
        )}
      </Box>
    </Popover>
  );
}

interface PdfSearchTriggerProps {
  onClick: () => void;
  resultCount?: number;
}

export function PdfSearchTrigger({ onClick }: PdfSearchTriggerProps): React.JSX.Element {
  return (
    <Tooltip title="Search in document" placement="bottom">
      <span>
        <IconButton size="small" onClick={onClick} aria-label="Search in document">
          <SearchIcon fontSize="small" />
        </IconButton>
      </span>
    </Tooltip>
  );
}
