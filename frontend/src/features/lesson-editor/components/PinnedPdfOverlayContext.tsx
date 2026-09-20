import { createContext, useContext } from 'react';

const PinnedPdfOverlayContext = createContext<HTMLDivElement | null | undefined>(undefined);

export interface PdfOverlayElements {
  inlineOverlayEl: HTMLDivElement | null;
  pinnedOverlayEl: HTMLDivElement | null;
}

const PdfOverlayContext = createContext<PdfOverlayElements | undefined>(undefined);

export function PdfOverlayProvider({
  inlineOverlayEl,
  pinnedOverlayEl,
  children,
}: {
  inlineOverlayEl: HTMLDivElement | null;
  pinnedOverlayEl: HTMLDivElement | null;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <PdfOverlayContext.Provider value={{ inlineOverlayEl, pinnedOverlayEl }}>
      <PinnedPdfOverlayContext.Provider value={pinnedOverlayEl}>{children}</PinnedPdfOverlayContext.Provider>
    </PdfOverlayContext.Provider>
  );
}

export function PinnedPdfOverlayProvider({
  value,
  children,
}: {
  value: HTMLDivElement | null;
  children: React.ReactNode;
}): React.JSX.Element {
  return <PinnedPdfOverlayContext.Provider value={value}>{children}</PinnedPdfOverlayContext.Provider>;
}

export function usePdfOverlay(): PdfOverlayElements | undefined {
  return useContext(PdfOverlayContext);
}

export function usePinnedPdfOverlay(): HTMLDivElement | null | undefined {
  return useContext(PinnedPdfOverlayContext);
}
