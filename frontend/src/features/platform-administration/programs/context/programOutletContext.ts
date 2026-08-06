import { useOutletContext } from 'react-router-dom';
import type { Program } from '../types/Program';

export interface ProgramWorkspaceContext {
  programId: number;
  program: Program;
}

export const useProgramWorkspaceContext = (): ProgramWorkspaceContext => {
  const ctx = useOutletContext<ProgramWorkspaceContext | undefined>();
  if (!ctx || ctx.programId == null) {
    throw new Error('useProgramWorkspaceContext must be used within ProgramDetailsPage Outlet context');
  }
  return ctx;
};
