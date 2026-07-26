import React, { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import type { Program } from '../types/Program';
import { useProgram } from '../hooks/usePrograms';

interface ProgramRouteContextValue {
  programId: number | null;
  program: Program | null;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
}

const ProgramRouteContext = createContext<ProgramRouteContextValue | undefined>(undefined);

export const ProgramRouteProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { id: idParam } = useParams<{ id: string }>();
  const programId = idParam ? Number(idParam) : null;

  const { data: program, isLoading, isError, refetch } = useProgram(programId);

  const value = useMemo<ProgramRouteContextValue>(
    () => ({ programId, program: program ?? null, isLoading, isError, refetch }),
    [programId, program, isLoading, isError, refetch],
  );

  return (
    <ProgramRouteContext.Provider value={value}>
      {children}
    </ProgramRouteContext.Provider>
  );
};

export const useProgramRoute = (): ProgramRouteContextValue => {
  const ctx = useContext(ProgramRouteContext);
  if (!ctx) {
    throw new Error('useProgramRoute must be used within a ProgramRouteProvider');
  }
  return ctx;
};

export interface ProgramRouteResolvedValue {
  programId: number;
  program: Program;
  isLoading: false;
  isError: false;
  refetch: () => void;
}

export const useProgramRouteResolved = (): ProgramRouteResolvedValue => {
  const ctx = useProgramRoute();
  if (!ctx.program || ctx.programId == null) {
    throw new Error('ProgramRoute is not resolved yet. Ensure the route param is valid and data has loaded.');
  }
  return {
    programId: ctx.programId,
    program: ctx.program,
    isLoading: false as const,
    isError: false as const,
    refetch: ctx.refetch,
  };
};
