import type { Topic } from '../types/Topic';
import { DEFAULT_LESSONS_PER_TOPIC_FALLBACK } from '../../settings/types/userPreferences';

/**
 * Effective target lessons count for a topic:
 * topic.targetLessonsCount ?? user.defaultLessonsPerTopic ?? 5.
 */
export function effectiveTarget(
  topic: Pick<Topic, 'targetLessonsCount'>,
  defaultLessonsPerTopic?: number | null,
): number {
  return topic.targetLessonsCount ?? defaultLessonsPerTopic ?? DEFAULT_LESSONS_PER_TOPIC_FALLBACK;
}

/**
 * Human-readable topic fill progress: actual lessons / effective target.
 * Example: override 4 + 2 lessons → "2/4"; default 5 + 2 lessons → "2/5".
 */
export function topicLessonsProgress(
  topic: Pick<Topic, 'lessonCount' | 'targetLessonsCount'>,
  defaultLessonsPerTopic?: number | null,
): { actual: number; target: number; label: string } {
  const actual = topic.lessonCount ?? 0;
  const target = effectiveTarget(topic, defaultLessonsPerTopic);
  return { actual, target, label: `${actual}/${target}` };
}
