export interface UserPreferences {
  defaultLessonsPerTopic: number;
}

export interface UpdateUserPreferencesRequest {
  defaultLessonsPerTopic: number;
}

export const MIN_DEFAULT_LESSONS_PER_TOPIC = 1;
export const MAX_DEFAULT_LESSONS_PER_TOPIC = 50;
export const DEFAULT_LESSONS_PER_TOPIC_FALLBACK = 5;
