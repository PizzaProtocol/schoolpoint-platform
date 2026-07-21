import { axiosClient } from '../../../../shared/api/axios-client';
import type { Activity, Grade, Subject, Topic, Chapter, Lesson } from '../../shared/model';

const BASE = '/api/v1/activities';

export interface ActivityTreeNode {
  id: string;         // "grade-{id}" | "subject-{id}" | etc.
  type: 'grade' | 'subject' | 'topic' | 'chapter' | 'lesson' | 'activity';
  label: string;
  children?: ActivityTreeNode[];
  activity?: Activity;
  count?: number;     // вопросов в этой Activity
}

export const activitiesApi = {
  search(query: string): Promise<Activity[]> {
    return axiosClient.get<Activity[]>(`${BASE}/search`, { params: { q: query } }).then((r) => r.data);
  },

  getTree(): Promise<ActivityTreeNode[]> {
    return axiosClient.get<ActivityTreeNode[]>(`${BASE}/tree`).then((r) => r.data);
  },

  getById(id: number): Promise<Activity> {
    return axiosClient.get<Activity>(`${BASE}/${id}`).then((r) => r.data);
  },

  getGrades(): Promise<Grade[]> {
    return axiosClient.get<Grade[]>(`${BASE}/grades`).then((r) => r.data);
  },

  getSubjects(gradeId: number): Promise<Subject[]> {
    return axiosClient.get<Subject[]>(`${BASE}/subjects`, { params: { gradeId } }).then((r) => r.data);
  },

  getTopics(subjectId: number): Promise<Topic[]> {
    return axiosClient.get<Topic[]>(`${BASE}/topics`, { params: { subjectId } }).then((r) => r.data);
  },

  getChapters(topicId: number): Promise<Chapter[]> {
    return axiosClient.get<Chapter[]>(`${BASE}/chapters`, { params: { topicId } }).then((r) => r.data);
  },

  getLessons(chapterId: number): Promise<Lesson[]> {
    return axiosClient.get<Lesson[]>(`${BASE}/lessons`, { params: { chapterId } }).then((r) => r.data);
  },
};
