import { createContext, useContext } from 'react';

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
      {children}
    </PdfOverlayContext.Provider>
  );
}

export function usePdfOverlay(): PdfOverlayElements | undefined {
  return useContext(PdfOverlayContext);
}
