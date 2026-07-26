import { axiosClient } from '../../../shared/api/axios-client';
import type { Program, CreateProgramRequest, UpdateProgramRequest } from '../types/Program';

const ENDPOINT = '/api/v1/programs';

export const programsApi = {
  list: (): Promise<Program[]> => {
    return axiosClient.get(ENDPOINT).then((r) => r.data.content ?? r.data);
  },

  getById: (id: number): Promise<Program> => {
    return axiosClient.get<Program>(`${ENDPOINT}/${id}`).then((r) => r.data);
  },

  create: (data: CreateProgramRequest): Promise<Program> => {
    return axiosClient.post<Program>(ENDPOINT, data).then((r) => r.data);
  },

  update: (id: number, data: UpdateProgramRequest): Promise<Program> => {
    return axiosClient.put<Program>(`${ENDPOINT}/${id}`, data).then((r) => r.data);
  },

  delete: (id: number): Promise<void> => {
    return axiosClient.delete(`${ENDPOINT}/${id}`).then(() => undefined);
  },

  publish: (id: number): Promise<Program> => {
    return axiosClient.post<Program>(`${ENDPOINT}/${id}/publish`).then((r) => r.data);
  },

  archive: (id: number): Promise<Program> => {
    return axiosClient.post<Program>(`${ENDPOINT}/${id}/archive`).then((r) => r.data);
  },

  restore: (id: number): Promise<Program> => {
    return axiosClient.post<Program>(`${ENDPOINT}/${id}/restore`).then((r) => r.data);
  },
};
