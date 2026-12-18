import { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import {
  CONTENT_VIEW_PADDING,
  clampViewportToContent,
  type CanvasViewport,
  type ContentRect,
  type ViewportSize,
} from '../model/viewportPersistence';
import { useViewport } from '@xyflow/react';

interface CanvasVerticalScrollbarProps {
  /** Content bounds in document coordinates */
  contentBounds: ContentRect | null;
  /** Viewport size in CSS pixels */
  viewportSize: ViewportSize;
  /** Callback to set the viewport (via reactFlow.setViewport) */
  onViewportChange: (viewport: CanvasViewport) => void;
  /** Optional top offset (e.g., for floating header) */
  topOffset?: number;
  /** Optional bottom offset (e.g., for bottom dock) */
  bottomOffset?: number;
  /** Whether the scrollbar is disabled/hidden when content fits */
  disabled?: boolean;
}

/**
 * Custom vertical scrollbar for React Flow canvas.
 *
 * React Flow uses transform-based panning (not native scroll), so this component
 * renders a visual scrollbar that syncs with the viewport transform and allows
 * direct interaction (drag thumb, click track).
 *
 * The scrollbar appears on the right edge of the working area, between the
 * floating header (topOffset) and the bottom dock (bottomOffset).
 */
export function CanvasVerticalScrollbar({
  contentBounds,
  viewportSize,
  onViewportChange,
  topOffset = 0,
  bottomOffset = 0,
  disabled = false,
}: CanvasVerticalScrollbarProps): ReactNode {
  const theme = useTheme();
  const accentColor = theme.palette.primary.main;

  const viewport = useViewport();

  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isWheelScrolling, setIsWheelScrolling] = useState(false);

  const thumbRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ startThumbTop: number; startClientY: number; viewportY: number; startThumbHeight: number } | null>(null);
  const wheelTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Calculate track dimensions (available scroll area)
  const trackHeight = viewportSize.height - topOffset - bottomOffset;
  const trackTop = topOffset;

  // Calculate thumb size and position based on content bounds and viewport
  const metrics = useMemo((): { height: number; top: number; visible: boolean } | null => {
    if (!contentBounds || disabled || trackHeight <= 0) return null;

    const contentHeight = contentBounds.bottom - contentBounds.top;
    const visibleHeight = viewportSize.height / viewport.zoom;

    // If all content fits, no scrollbar needed
    if (contentHeight <= visibleHeight + 1) {
      return { height: trackHeight, top: 0, visible: false };
    }

    // Current viewport top in document coordinates
    const viewportTop = (-viewport.y) / viewport.zoom;

    // Thumb represents the visible portion of the content
    const thumbHeightRatio = visibleHeight / contentHeight;
    const thumbHeight = Math.max(32, trackHeight * thumbHeightRatio); // Min 32px for grabbability

    // Position of thumb within track (0 to 1)
    const scrollProgress = (viewportTop - contentBounds.top) / (contentHeight - visibleHeight);
    const clampedProgress = Math.max(0, Math.min(1, scrollProgress));
    const maxThumbTop = trackHeight - thumbHeight;
    const thumbTop = clampedProgress * maxThumbTop;

    return { height: thumbHeight, top: thumbTop, visible: true };
  }, [contentBounds, disabled, trackHeight, viewport, viewportSize.height]);

  // Update viewport from thumb position
  const updateViewportFromThumb = useCallback(
    (thumbTopPx: number, currentThumbHeight: number) => {
      if (!contentBounds) return;

      const contentHeight = contentBounds.bottom - contentBounds.top;
      const visibleHeight = viewportSize.height / viewport.zoom;
      const maxThumbTop = trackHeight - currentThumbHeight;
      const clampedThumbTop = Math.max(0, Math.min(maxThumbTop, thumbTopPx));
      const scrollProgress = maxThumbTop > 0 ? clampedThumbTop / maxThumbTop : 0;

      const newViewportTop = contentBounds.top + scrollProgress * (contentHeight - visibleHeight);
      const newY = -newViewportTop * viewport.zoom;

      const clampedViewport = clampViewportToContent(
        { ...viewport, y: newY },
        viewportSize,
        contentBounds,
        CONTENT_VIEW_PADDING,
      );

      onViewportChange(clampedViewport);
    },
    [contentBounds, onViewportChange, trackHeight, viewport, viewportSize],
  );

  // Handle pointer down on thumb
  const handleThumbPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.stopPropagation();
      e.preventDefault();

      if (!metrics) return;
      dragStartRef.current = {
        startThumbTop: metrics.top,
        startClientY: e.clientY,
        viewportY: viewport.y,
        startThumbHeight: metrics.height,
      };
      setIsDragging(true);
      (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    },
    [metrics, viewport.y],
  );

  // Handle pointer move while dragging
  const handlePointerMove = useCallback(
    (e: PointerEvent) => {
      const dragStart = dragStartRef.current;
      if (!dragStart || !isDragging) return;

      const deltaY = e.clientY - dragStart.startClientY;
      const newThumbTop = dragStart.startThumbTop + deltaY;
      const thumbHeight = dragStart.startThumbHeight;
      updateViewportFromThumb(newThumbTop, thumbHeight);
    },
    [isDragging, updateViewportFromThumb],
  );

  // Handle pointer up
  const handlePointerUp = useCallback(() => {
    if (dragStartRef.current) {
      dragStartRef.current = null;
      setIsDragging(false);
    }
  }, []);

  // Handle click on track (jump to position)
  const handleTrackClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.currentTarget !== e.target) return; // Only track clicks, not thumb

      const trackRect = trackRef.current?.getBoundingClientRect();
      if (!trackRect || !metrics) return;

      const clickY = e.clientY - trackRect.top;
      const newThumbTop = clickY - metrics.height / 2;
      updateViewportFromThumb(newThumbTop, metrics.height);
    },
    [metrics, updateViewportFromThumb],
  );

  // Handle wheel scroll on track/thumb area
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (!contentBounds || disabled) return;

      e.preventDefault();
      e.stopPropagation();

      const deltaY = e.deltaY * (e.deltaMode === 1 ? 40 : 1); // Normalize to pixels
      const newY = viewport.y - deltaY;

      const clampedViewport = clampViewportToContent(
        { ...viewport, y: newY },
        viewportSize,
        contentBounds,
        CONTENT_VIEW_PADDING,
      );

      onViewportChange(clampedViewport);

      // Show scrollbar during wheel scroll
      setIsWheelScrolling(true);
      if (wheelTimeoutRef.current) clearTimeout(wheelTimeoutRef.current);
      wheelTimeoutRef.current = setTimeout(() => setIsWheelScrolling(false), 800);
    },
    [contentBounds, disabled, onViewportChange, viewport, viewportSize],
  );

  // Set up global pointer listeners for drag
  useEffect(() => {
    if (isDragging) {
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
      return () => {
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);
      };
    }
  }, [isDragging, handlePointerMove, handlePointerUp]);

  // Cleanup timeouts
  useEffect(() => {
    return () => {
      if (wheelTimeoutRef.current) clearTimeout(wheelTimeoutRef.current);
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    };
  }, []);

  // Styles
  const isActive = isHovered || isDragging || isWheelScrolling;
  const thumbWidth = isActive ? 8 : 4;
  const thumbOpacity = isActive ? 1 : 0.5;

  const trackStyle: CSSProperties = {
    position: 'absolute',
    right: 4,
    top: trackTop,
    width: 12,
    height: trackHeight,
    borderRadius: 9999,
    backgroundColor: isActive ? alpha(accentColor, 0.1) : 'transparent',
    opacity: 1,
    transition: 'opacity 150ms ease, background-color 150ms ease',
    zIndex: 50,
    cursor: 'default',
    pointerEvents: 'auto',
  };

  const thumbStyle: CSSProperties = {
    position: 'absolute',
    right: 2,
    top: metrics?.top ?? 0,
    width: thumbWidth,
    height: metrics?.height ?? 0,
    borderRadius: 9999,
    background: isActive
      ? `linear-gradient(180deg, ${theme.palette.primary.dark}, ${accentColor})`
      : accentColor,
    opacity: thumbOpacity,
    boxShadow: isActive
      ? `0 0 12px ${alpha(accentColor, 0.5)}, 0 2px 8px ${alpha(accentColor, 0.45)}`
      : 'none',
    transition: 'width 150ms ease, opacity 150ms ease, box-shadow 150ms ease, background 150ms ease, transform 100ms ease',
    transform: isDragging ? 'scaleX(1.1)' : 'none',
    transformOrigin: 'center',
    zIndex: 51,
    pointerEvents: 'auto',
    cursor: isDragging ? 'grabbing' : 'grab',
  };

  // Hide scrollbar when not needed
  if (!metrics || !metrics.visible || trackHeight <= 0) {
    return null;
  }

  return (
    <div
      ref={trackRef}
      data-testid="canvas-vertical-scrollbar"
      className="canvas-vertical-scrollbar-track"
      style={trackStyle}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={handleTrackClick}
      onWheel={handleWheel}
      aria-hidden="true"
      data-active={isActive}
    >
      <div
        ref={thumbRef}
        className="canvas-vertical-scrollbar-thumb"
        style={thumbStyle}
        onPointerDown={handleThumbPointerDown}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        role="slider"
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={metrics ? Math.round((metrics.top / (trackHeight - metrics.height)) * 100) : 0}
        tabIndex={-1}
        data-dragging={isDragging}
      />
    </div>
  );
}
