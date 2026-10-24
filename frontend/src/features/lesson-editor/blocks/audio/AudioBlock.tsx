import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { Box, Typography, CircularProgress, Alert, IconButton, Tooltip, Menu, MenuItem, ListItemIcon, Dialog, DialogTitle, DialogContent, DialogActions, TextField, List, ListItem, ListItemButton, ListItemText, Button } from '@mui/material';
import {
  GraphicEq as AudioIcon,
  PushPin as UnpinIcon,
  PushPinOutlined as PinIcon,
  Upload as UploadIcon,
  DeleteOutline as DeleteIcon,
} from '@mui/icons-material';
import { MoreVertical as MoreIcon } from '../../../../shared/ui/icons';
import { tokens } from '../../../../shared/design-system/tokens';
import { alpha } from '@mui/material/styles';
import type { AudioBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createAudioBlock } from '../../model/adapters';
import { saveBlockLayout } from '../../model/blockLayout';
import { useEditorStore } from '../../model/editorStore';
import { useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { useLessonEditorContext } from '../../components/LessonEditorContext';
import { SchoolPointAudioPlayer } from '../../../../shared/audio';
import { consumeAudioPick, consumeExistingAudioPick, subscribeAudioSource, consumePendingAudioFile } from './audioPickRequest';
import { AUDIO_FILE_ACCEPT, MAX_AUDIO_BYTES, audioValidationMessage, validateAudioFileMeta } from './audioValidation';

/**
 * AUDIO block.
 *
 * PERSISTED (block.data): `assetId` (media asset UUID) + optional `title`.
 * NOTHING else — no URL, no peaks, no position, no MIME, no bytes.
 *
 * RUNTIME (never persisted): everything inside `SchoolPointAudioPlayer` —
 * MediaSource/SourceBuffer, the authenticated fetch, the progress
 * visualization (waveform in the normal panel, thin linear bar in the
 * detached card), the playback position and the player status. The player
 * owns that state
 * internally, so play/pause/seek never touch the editor store: no document
 * mutation, no revision bump, no autosave, no dirty flag.
 *
 * Canvas interaction (per-control press shield, the ImageNode precedent):
 * the player-zone wrapper is deliberately NOT `nodrag`, so a press on any
 * empty card area starts the ordinary React Flow node drag — the block is
 * grabbed like any other node, from any part of the player. Presses that
 * land on interactive controls (transport buttons, sliders incl. the
 * waveform seek surface, rate menu trigger, volume, rename field) are
 * stopped at the wrapper (`shouldShieldAudioPress`, primary button only,
 * so right-clicks keep bubbling) and never reach the drag engine — while
 * the node frame and every empty area stay draggable. The asset-less
 * dropzone is draggable too, with a press-travel guard (`DROPZONE_DRAG_SLOP`,
 * the TextNode `CLICK_DRAG_SLOP` precedent) so a drag never pops the picker
 * on release.
 */

/**
 * Interactive descendants of the player card: a primary-button press here
 * must never start a node drag (stopped at the player-zone wrapper).
 * Covers native controls, ARIA sliders (linear bar, waveform bar, menus),
 * the MUI volume slider root and the inline-rename field. Everything else
 * (badges, captions, times, empty gaps) stays a drag surface.
 */
const AUDIO_PRESS_SHIELD_SELECTOR = [
  'button',
  'input',
  'textarea',
  'select',
  'a[href]',
  '[role="slider"]',
  '[role="menu"]',
  '[role="menuitem"]',
  '[role="dialog"]',
  '[role="listbox"]',
  '[role="option"]',
  '.MuiSlider-root',
  '[contenteditable="true"]',
  '[data-testid="audio-waveform"]',
].join(', ');

/**
 * Pure press router for the player-zone wrapper (unit-tested): `true` when
 * the press target sits on (or inside) an interactive control and the
 * wrapper must swallow the press before React Flow's drag engine sees it.
 */
export function shouldShieldAudioPress(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest(AUDIO_PRESS_SHIELD_SELECTOR) != null;
}

/**
 * Drag-vs-click slop: the dropzone is a draggable node surface AND a click
 * target (opens the picker). A press that travelled this far is a node
 * drag — the trailing click must not pop the file picker after the drop.
 */
const DROPZONE_DRAG_SLOP = 8;

export function AudioBlockEditor({
  block,
  readOnly,
  waveform = false,
  selected = false,
}: {
  block: AudioBlock;
  readOnly?: boolean;
  /**
   * Presentation switch (view-only, never persisted): `true` renders the
   * detached compact card with a thin linear progress bar and no waveform
   * (movable canvas node, passed by `AudioNode`); `false`/omitted renders
   * the full-width normal panel with the real wavesurfer.js waveform
   * (pinned band, takeover bands, preview, registry surfaces). Transport,
   * handlers, menu and store writes are identical in both.
   */
  waveform?: boolean;
  /**
   * Canvas selection (view-only, never persisted): brightens the detached
   * contour so selection stays visible without a second outer frame or
   * resize markers (the node is move-only by explicit user decision).
   * Passed by `AudioNode` only; every other surface leaves it `false`.
   */
  selected?: boolean;
}): ReactNode {
  const { lessonId } = useLessonEditorContext();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const upload = useLessonAssetUpload(lessonId);
  const [error, setError] = useState<string | null>(null);

  const commitAudioData = (compute: (current: AudioBlock['data']) => AudioBlock['data']): void => {
    // CURRENT-store commit (PDF `commitPdfBlockAsset` precedent): uploads and
    // renames outlive renders, and a pin toggle may land between render and
    // commit. The `updateBlock` patch argument is the current store data, so
    // computing from it — never from this render's `block` prop — keeps
    // concurrent pin/rename/replace changes from clobbering each other.
    useEditorStore.getState().updateBlock(block.id, (current) => compute(current as AudioBlock['data']));
  };

  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [availableAssets, setAvailableAssets] = useState<Array<{assetStorageKey:string; title:string; mimeType:string; sizeBytes?:number}>>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);

  const loadAvailableAssets = async (search: string) => {
    setPickerLoading(true); setPickerError(null);
    try {
      const res = await fetch(`/api/v1/assets/available-audio?search=${encodeURIComponent(search)}`, { headers: { 'Accept': 'application/json' } });
      if (!res.ok) throw new Error('Ошибка загрузки');
      const data = await res.json();
      setAvailableAssets(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setPickerError(e?.message || 'Не удалось загрузить список');
      setAvailableAssets([]);
    } finally { setPickerLoading(false); }
  };

  const openExistingPicker = async () => {
    setPickerOpen(true); setSearchQuery('');
    await loadAvailableAssets('');
  };

  const handleSelectAsset = (asset: typeof availableAssets[0]) => {
    commitAudioData((current) => ({
      assetId: asset.assetStorageKey,
      title: asset.title || 'Аудио',
      ...(current.pinned === true ? { pinned: true as const } : {}),
    }));
    setPickerOpen(false);
  };

  const pickFile = (): void => fileInputRef.current?.click();

  // Guaranteed delivery: if the menu command arrives after mount (or while
  // the block is already present), handle it synchronously with user activation.
  useEffect(() => {
    if (readOnly || block.data.assetId) return;
    const unsub = subscribeAudioSource((id, source) => {
      if (id !== block.id || block.data.assetId) return;
      if (source === 'upload') {
        const file = consumePendingAudioFile();
        if (file) {
          upload.mutate(file, {
            onSuccess: (asset) => {
              commitAudioData((current) => ({
                assetId: asset.assetUuid,
                title: file.name.slice(0, 255),
                ...(current.pinned === true ? { pinned: true as const } : {}),
              }));
            },
          });
        } else {
          if (fileInputRef.current) {
            consumeAudioPick(id);
            fileInputRef.current.click();
          }
        }
      } else if (source === 'existing') {
        consumeExistingAudioPick(id);
        openExistingPicker();
      }
    });
    return () => unsub();
    // Listener identity is stable; we only care about block.id changes implicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [block.id, readOnly, block.data.assetId]);

  // One-click flow: the palette/canvas toolbar requested an immediate picker
  // for this freshly created block — open it on mount (same user activation).
  const uploadStartedRef = useRef(false);

  useEffect(() => {
    if (readOnly || block.data.assetId) return;

    const file = consumePendingAudioFile();
    if (file && !uploadStartedRef.current) {
      uploadStartedRef.current = true;
      console.log('[AudioBlock] Начинаем загрузку файла из тулбара:', file.name, file.size, file.type);

      const metaError = validateAudioFileMeta(file);
      if (metaError) {
        console.error('[AudioBlock] Ошибка валидации файла:', metaError);
        setError(audioValidationMessage(metaError));
        return;
      }
      setError(null);

      (async () => {
        try {
          console.log('[AudioBlock] Отправляем HTTP-запрос на сервер...');
          const asset: any = await upload.mutateAsync(file);
          console.log('[AudioBlock] Ответ сервера (asset):', asset);

          const assetUuid = asset?.assetUuid || asset?.id || asset?.assetStorageKey || asset?.uuid;
          if (!assetUuid) {
            console.error('[AudioBlock] В ответе сервера нет UUID ассета! Объект:', asset);
            return;
          }

          commitAudioData((current) => ({
            ...current,
            assetId: assetUuid,
            title: file.name.slice(0, 255),
            pinned: true, // <-- ЗАКРЕПЛЕНО к верхнему блоку
          }));

          const store = useEditorStore.getState();
          if (typeof store.setAudioPinned === 'function') {
            store.setAudioPinned(block.id, true);
          }

          const targetY = 750;
          const newPosition = { x: 0, y: targetY };
          store.setBlockPositions([{ id: block.id, ...newPosition }]);

          try {
            saveBlockLayout(lessonId, block.id, newPosition);
          } catch {
            // Игнорируем ошибку сохранения макета
          }

          setTimeout(() => {
            const nodeEl = document.querySelector(`[data-id="${block.id}"]`) || document.querySelector('.react-flow__node-audio');
            if (nodeEl) {
              nodeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }, 100);

          console.log('[AudioBlock] Плеер размещён в видимой зоне y =', targetY);
        } catch (err: any) {
          console.error('[AudioBlock] Ошибка при загрузке аудио:', err);
          setError(err?.message || 'Не удалось загрузить аудио на сервер');
        }
      })();
      return;
    }

    if (consumeExistingAudioPick(block.id)) {
      void openExistingPicker();
    }
  }, []);

  const onFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const metaError = validateAudioFileMeta(file);
    if (metaError) {
      setError(audioValidationMessage(metaError));
      return;
    }
    setError(null);
    upload.mutate(file, {
      onSuccess: (asset) => {
        // File replacement swaps the asset reference only: the placement flag
        // travels with the CURRENT block, so replacing the file of a pinned
        // player never silently moves it back to the canvas (and a pin toggled
        // mid-upload is not clobbered either).
        commitAudioData((current) => ({
          assetId: asset.assetUuid,
          title: file.name.slice(0, 255),
          ...(current.pinned === true ? { pinned: true as const } : {}),
        }));
      },
    });
  };

  const remove = (): void => {
    useEditorStore.getState().deleteBlock(block.id);
  };

  // Pinned placement toggle: flips the presentation of THIS block between
  // the canvas node and the editor-level pinned area. The block id, asset
  // reference, title and canvas position are untouched (see
  // `setAudioPinned`); only `data.pinned` changes and drives the regular
  // autosave. Edit action → read-only sessions get playback only.
  const pinned = block.data.pinned === true;
  const togglePinned = (): void => {
    // CURRENT-store read (not the render prop): rapid pin/unpin presses would
    // otherwise compute from a stale snapshot and the second press could undo
    // the first instead of toggling. `setAudioPinned` stays the single writer.
    const store = useEditorStore.getState();
    const current = store.document.blocks.find((candidate) => candidate.id === block.id);
    const currentPinned = current?.type === 'AUDIO' && (current as AudioBlock).data.pinned === true;
    store.setAudioPinned(block.id, !currentPinned);
  };

  const pending = upload.isPending;

  // Overflow-menu anchor. Local UI state only — never persisted, never in
  // the document. Opening/closing re-renders this editor but never remounts
  // the player (same element, same handle deps), so playback continues.
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const menuOpen = menuAnchor != null;
  const closeMenu = (): void => setMenuAnchor(null);

  // Press origin for the dropzone drag-vs-click guard (see
  // `DROPZONE_DRAG_SLOP`): recorded on pointerdown, consumed on click.
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const onDropzoneClick = (event: ReactMouseEvent): void => {
    const origin = pressOriginRef.current;
    pressOriginRef.current = null;
    if (readOnly || pending) return;
    if (origin != null) {
      const travelled = Math.hypot(event.clientX - origin.x, event.clientY - origin.y);
      if (!(travelled < DROPZONE_DRAG_SLOP)) return; // node drag — never pop the picker
    }
    pickFile();
  };

  // Extracted so BOTH the empty-block shell and the loaded-player branch can
  // render it. Previously the dialog lived only in the player branch, so on a
  // fresh block (no assetId yet) `openExistingPicker()` set state but nothing
  // rendered — the picker never appeared. Keep this single definition.
  const pickerDialog = pickerOpen ? (
    <Dialog open={pickerOpen} onClose={() => setPickerOpen(false)} maxWidth="sm" fullWidth aria-labelledby="audio-picker-title">
      <DialogTitle id="audio-picker-title">Выбрать существующее аудио</DialogTitle>
      <DialogContent>
        <TextField
          size="small"
          fullWidth
          placeholder="Поиск по названию..."
          value={searchQuery}
          onChange={(e) => { setSearchQuery(e.target.value); loadAvailableAssets(e.target.value); }}
          variant="outlined"
          sx={{ mb: 2 }}
        />
        {pickerLoading && <CircularProgress size={20} />}
        {pickerError && <Alert severity="error">{pickerError}</Alert>}
        {!pickerLoading && !pickerError && availableAssets.length === 0 && (
          <Typography variant="body2" color="text.secondary">Нет доступных аудиофайлов.</Typography>
        )}
        <List>
          {availableAssets.map((asset) => (
            <ListItem key={asset.assetStorageKey} divider>
              <ListItemButton onClick={() => handleSelectAsset(asset)}>
                <ListItemText primary={asset.title || 'Аудио'} secondary={asset.mimeType} />
              </ListItemButton>
            </ListItem>
          ))}
        </List>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => { setPickerOpen(false); setSearchQuery(''); }}>Отмена</Button>
      </DialogActions>
    </Dialog>
  ) : null;

  if (!block.data.assetId) {
    // An asset-less shell is a transient editor state (fresh block, cancelled
    // picker, upload never completed) and is omitted from the save payload, so
    // it can reach a read-only session. The dropzone is an UPLOAD action, so
    // read-only must not expose it: no picker, no click target, no focusable
    // control — just the same visual shell without affordances.
    //
    // Drag contract: the shell root is draggable like any other node (only
    // `nopan` — a press here never pans the canvas); the dropzone click
    // itself is guarded by the press-travel check above.
    return (
      <Box className="nopan" sx={{ display: 'flex', flexDirection: 'column', gap: 1, width: '100%', minWidth: 0 }}>
        {!readOnly && (
          <input
            ref={fileInputRef}
            type="file"
            accept={AUDIO_FILE_ACCEPT}
            hidden
            aria-hidden="true"
            onChange={onFileChange}
            tabIndex={-1}
          />
        )}
        <Box
          onPointerDownCapture={(event) => {
            pressOriginRef.current = { x: event.clientX, y: event.clientY };
          }}
          onClick={onDropzoneClick}
          role={readOnly ? undefined : 'button'}
          tabIndex={readOnly ? undefined : 0}
          onKeyDown={
            readOnly
              ? undefined
              : (e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && !pending) {
                    e.preventDefault();
                    pickFile();
                  }
                }
          }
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
            cursor: readOnly || pending ? 'default' : 'pointer',
            ...(readOnly ? {} : { '&:hover': { bgcolor: 'action.hover' } }),
            '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
          }}
          aria-label={readOnly ? undefined : 'Загрузить аудио'}
        >
          <Button
            size="small"
            variant="text"
            onClick={(e) => { e.stopPropagation(); void openExistingPicker(); }}
            sx={{ textTransform: 'none', mt: 0.25 }}
          >
            Выбрать существующее аудио
          </Button>
          {pending ? <CircularProgress size={24} /> : readOnly ? <AudioIcon /> : <UploadIcon />}
          <Typography variant="body2">
            {pending ? 'Загрузка…' : readOnly ? 'Аудио' : 'Загрузить аудио'}
          </Typography>
          <Typography variant="caption" color="text.disabled">
            {readOnly
              ? 'Аудиофайл не прикреплён'
              : `MP3, WAV, OGG, M4A, WEBA · до ${Math.round(MAX_AUDIO_BYTES / (1024 * 1024))} МБ`}
          </Typography>
        </Box>
        {error != null && (
          <Alert severity="error" sx={{ py: 0.25 }}>
            {error}
          </Alert>
        )}
        {upload.isError && (
          <Alert severity="error" sx={{ py: 0.25 }}>
            Не удалось загрузить аудио. Проверьте размер и формат или повторите попытку.
          </Alert>
        )}
        {pickerDialog}
      </Box>
    );
  }

  return (
      <Box className="nopan" sx={{ display: 'flex', flexDirection: 'column', gap: 1, width: '100%', minWidth: 0 }}>
      {/* The name lives once, inside the transport panel: display everywhere,
          inline-editable here (double-click on the caption). The owner of
          save stays this editor — the player only reports the draft through
          `onRename`. Viewers keep a static caption via the same prop. */}
      {/* Player zone: empty card areas drag the node (no `nodrag` here —
          presses bubble to React Flow); interactive controls are shielded
          per-press by `shouldShieldAudioPress` below, so play/seek/rename/
          menu never start a drag. `nopan` stays: a press never pans the
          canvas. In the detached presentation this wrapper also
          carries the single purple contour (see below). */}
      <Box
        className="nopan"
        onPointerDownCapture={(event) => {
          // Primary-button presses on interactive controls are swallowed
          // before the drag engine (ImageNode precedent); anything else —
          // including right-clicks — keeps bubbling untouched.
          if ((event.button == null || event.button === 0) && shouldShieldAudioPress(event.target)) {
            event.stopPropagation();
          }
        }}
        sx={
          waveform
            ? {
                border: '2px solid',
                borderColor: selected ? 'primary.light' : 'primary.main',
                // Subtle selection glow on the contour itself (no second
                // frame, no geometry change — `boxShadow` never moves layout).
                boxShadow: selected
                  ? (theme) => `0 0 16px ${alpha(theme.palette.primary.main, 0.45)}`
                  : 'none',
                borderRadius: `${tokens.radius.button + 2}px`,
                transition: 'border-color 120ms ease, box-shadow 120ms ease',
                '&:hover': { borderColor: 'primary.light' },
              }
            : undefined
        }
      >
      <SchoolPointAudioPlayer
        assetUuid={block.data.assetId}
        title={block.data.title}
        waveform={waveform}
        onRename={
          readOnly
            ? undefined
            : (next) => commitAudioData((current) => ({ ...current, title: next.slice(0, 255) }))
        }
        actions={
          readOnly ? undefined : (
            <>
              <Tooltip title="Действия с аудио">
                <IconButton
                  size="small"
                  className="nodrag nopan"
                  aria-label="Действия с аудио"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onPointerDownCapture={(event) => {
                    // Primary button only (same rule as the wrapper guard):
                    // right-clicks keep bubbling (context menu preserved).
                    if (event.button == null || event.button === 0) event.stopPropagation();
                  }}
                  onMouseDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    setMenuAnchor(event.currentTarget);
                  }}
                  sx={{
                    width: 28,
                    height: 28,
                    flexShrink: 0,
                    color: 'text.secondary',
                    bgcolor: 'transparent',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <MoreIcon size={18} />
                </IconButton>
              </Tooltip>
              {/* Portal menu (document.body): never clipped by the canvas
                  node bounds or viewport transform. One op per item, then
                  close — the existing handlers below are untouched. */}
              <Menu anchorEl={menuAnchor} open={menuOpen} onClose={closeMenu}>
                <MenuItem
                  onClick={() => {
                    closeMenu();
                    pickFile();
                  }}
                  disabled={pending}
                >
                  <ListItemIcon sx={{ minWidth: 0, mr: 1.25, color: 'text.secondary' }}>
                    <UploadIcon fontSize="small" />
                  </ListItemIcon>
                  Заменить файл
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    closeMenu();
                    togglePinned();
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 0, mr: 1.25, color: 'text.secondary' }}>
                    {pinned ? <UnpinIcon fontSize="small" /> : <PinIcon fontSize="small" />}
                  </ListItemIcon>
                  {pinned ? 'Открепить аудио' : 'Закрепить аудио'}
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    closeMenu();
                    remove();
                  }}
                  sx={{ color: 'error.main', '& .MuiListItemIcon-root': { color: 'error.main' } }}
                >
                  <ListItemIcon sx={{ minWidth: 0, mr: 1.25 }}>
                    <DeleteIcon fontSize="small" />
                  </ListItemIcon>
                  Удалить аудио
                </MenuItem>
              </Menu>
            </>
          )
        }
      />
      </Box>
      {!readOnly && (
        <input
          ref={fileInputRef}
          type="file"
          accept={AUDIO_FILE_ACCEPT}
          hidden
          aria-hidden="true"
          onChange={onFileChange}
          tabIndex={-1}
        />
      )}
      {upload.isError && (
        <Alert severity="error" sx={{ py: 0.25 }}>
          Не удалось загрузить аудио. Проверьте размер и формат или повторите попытку.
        </Alert>
      )}
      {pickerDialog}
    </Box>
  );
}

/**
 * Renderer used by the published/preview surface. Playback must keep working
 * there, so the player stays enabled; only the editing affordances are gone.
 * A block without a committed asset renders nothing rather than an empty shell
 * (the save path already omits such blocks).
 */
function AudioBlockRenderer({ block }: { block: AudioBlock }): ReactNode {
  if (!block.data.assetId) return null;
  return <SchoolPointAudioPlayer assetUuid={block.data.assetId} title={block.data.title} />;
}

export const audioBlockDefinition: BlockDefinition<AudioBlock> = {
  type: 'AUDIO',
  label: 'Аудио',
  description: 'Аудиозапись для урока',
  icon: <AudioIcon fontSize="small" />,
  createDefault: () => createAudioBlock(),
  render: (block) => <AudioBlockRenderer block={block} />,
  editor: (props) => <AudioBlockEditor {...props} block={props.block} />,
};
