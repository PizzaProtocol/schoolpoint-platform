import { apiClient } from '../../../../shared/api/client/ApiClient';
import { API_ENDPOINTS } from '../../../../shared/api/endpoints';
import type {
  Program, CreateProgramRequest, UpdateProgramRequest,
  ProgramGrade, ProgramGradeSubject, UpdateGradesRequest, AddSubjectRequest,
  ProgramStructure, GenerateStructureRequest, GenerateStructureResponse,
  CopySubjectsRequest, CopySubjectsResponse,
} from '../types/Program';
import type { ReorderRequest } from '../../../../shared/api/types/Reorder';

export const programsApi = {
  list: (): Promise<Program[]> => {
    const params = { size: 500 };
    return apiClient.get<Program[] | { content: Program[] }>(
      API_ENDPOINTS.content.programs, { params },
    ).then((data) => Array.isArray(data) ? data : data.content);
  },

  getById: (id: number): Promise<Program> => {
    return apiClient.get<Program>(API_ENDPOINTS.content.program(id));
  },

  create: (data: CreateProgramRequest): Promise<Program> => {
    return apiClient.post<Program>(API_ENDPOINTS.content.programs, data);
  },

  update: (id: number, data: UpdateProgramRequest): Promise<Program> => {
    return apiClient.put<Program>(API_ENDPOINTS.content.program(id), data);
  },

  delete: (id: number): Promise<void> => {
    return apiClient.delete(API_ENDPOINTS.content.program(id)).then(() => undefined);
  },

  publish: (id: number): Promise<Program> => {
    return apiClient.post<Program>(API_ENDPOINTS.content.programPublish(id));
  },

  createDraft: (id: number): Promise<Program> => {
    return apiClient.post<Program>(API_ENDPOINTS.content.programDraft(id));
  },

  archive: (id: number): Promise<Program> => {
    return apiClient.post<Program>(API_ENDPOINTS.content.programArchive(id));
  },

  restore: (id: number): Promise<Program> => {
    return apiClient.post<Program>(API_ENDPOINTS.content.programRestore(id));
  },

  getGrades: (programId: number): Promise<ProgramGrade[]> => {
    return apiClient.get<ProgramGrade[]>(API_ENDPOINTS.content.programGrades(programId));
  },

  updateGrades: (programId: number, data: UpdateGradesRequest): Promise<ProgramGrade[]> => {
    return apiClient.put<ProgramGrade[]>(API_ENDPOINTS.content.programGrades(programId), data);
  },

  getSubjects: (programId: number): Promise<ProgramGradeSubject[]> => {
    return apiClient.get<ProgramGradeSubject[]>(API_ENDPOINTS.content.programSubjects(programId));
  },

  addSubject: (programId: number, data: AddSubjectRequest): Promise<ProgramGradeSubject[]> => {
    return apiClient.post<ProgramGradeSubject[]>(API_ENDPOINTS.content.programSubjects(programId), data);
  },

  deleteSubject: (programId: number, subjectId: number): Promise<void> => {
    return apiClient.delete(
      API_ENDPOINTS.content.programSubject(programId, subjectId),
    ).then(() => undefined);
  },

  getStructure: (programId: number): Promise<ProgramStructure> => {
    return apiClient.get<ProgramStructure>(API_ENDPOINTS.content.programStructure(programId));
  },

  addGrade: (programId: number, gradeLevelId: number): Promise<ProgramStructure> => {
    return apiClient.post<ProgramStructure>(
      API_ENDPOINTS.content.programGrades(programId),
      { gradeLevelId },
    );
  },

  deleteGrade: (programId: number, programGradeId: number): Promise<void> => {
    return apiClient.delete(
      API_ENDPOINTS.content.programGrade(programId, programGradeId),
    ).then(() => undefined);
  },

  addSubjectToGrade: (
    programId: number, programGradeId: number, subjectId: number,
  ): Promise<ProgramStructure> => {
    return apiClient.post<ProgramStructure>(
      API_ENDPOINTS.content.programGradeSubjects(programId, programGradeId),
      { subjectId },
    );
  },

  removeSubjectFromGrade: (
    programId: number, programGradeId: number, subjectId: number,
  ): Promise<void> => {
    return apiClient.delete(
      API_ENDPOINTS.content.programGradeSubject(programId, programGradeId, subjectId),
    ).then(() => undefined);
  },

  reorderGrades: (
    programId: number, data: ReorderRequest,
  ): Promise<ProgramStructure> => {
    return apiClient.put<ProgramStructure>(
      API_ENDPOINTS.content.programGradesReorder(programId),
      data,
    );
  },

  reorderGradeSubjects: (
    programId: number, programGradeId: number, data: ReorderRequest,
  ): Promise<void> => {
    return apiClient.put(
      API_ENDPOINTS.content.programGradeSubjectsReorder(programId, programGradeId),
      data,
    ).then(() => undefined);
  },

  generateStructure: (
    programId: number, data: GenerateStructureRequest,
  ): Promise<GenerateStructureResponse> => {
    return apiClient.post<GenerateStructureResponse>(
      API_ENDPOINTS.content.programStructureGenerate(programId),
      data,
    );
  },

  copySubjects: (
    programId: number, data: CopySubjectsRequest,
  ): Promise<CopySubjectsResponse> => {
    return apiClient.post<CopySubjectsResponse>(
      API_ENDPOINTS.content.programGradeSubjectsCopy(programId),
      data,
    );
  },
};