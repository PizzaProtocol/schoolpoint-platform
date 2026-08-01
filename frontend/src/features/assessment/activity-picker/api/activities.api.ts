import { apiClient } from '../../../../shared/api/client/ApiClient';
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
    return apiClient.get<Activity[]>(`${BASE}/search`, { params: { q: query } });
  },

  getTree(): Promise<ActivityTreeNode[]> {
    return apiClient.get<ActivityTreeNode[]>(`${BASE}/tree`);
  },

  getById(id: number): Promise<Activity> {
    return apiClient.get<Activity>(`${BASE}/${id}`);
  },

  getGrades(): Promise<Grade[]> {
    return apiClient.get<Grade[]>(`${BASE}/grades`);
  },

  getSubjects(gradeId: number): Promise<Subject[]> {
    return apiClient.get<Subject[]>(`${BASE}/subjects`, { params: { gradeId } });
  },

  getTopics(subjectId: number): Promise<Topic[]> {
    return apiClient.get<Topic[]>(`${BASE}/topics`, { params: { subjectId } });
  },

  getChapters(topicId: number): Promise<Chapter[]> {
    return apiClient.get<Chapter[]>(`${BASE}/chapters`, { params: { topicId } });
  },

  getLessons(chapterId: number): Promise<Lesson[]> {
    return apiClient.get<Lesson[]>(`${BASE}/lessons`, { params: { chapterId } });
  },
};
