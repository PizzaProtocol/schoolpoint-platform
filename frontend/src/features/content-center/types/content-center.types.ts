export interface SubjectNode {
  id: string;
  name: string;
  coverage: number;
  sections: SectionNode[];
  topics?: TopicNode[];
  childCount?: number;
}

export interface SectionNode {
  id: string;
  name: string;
  coverage: number;
  topics: TopicNode[];
  childCount?: number;
}

export interface TopicNode {
  id: string;
  name: string;
  coverage: number;
  lessons: number;
  exercises: number;
  tests: number;
  scenarios: number;
  updatedAt?: string;
  author?: string;
  quality?: TopicQuality;
}

export interface TopicQuality {
  lessons: boolean;
  images: boolean;
  tests: boolean;
  characters: boolean;
  games: boolean;
}

export interface ContentItem {
  id: string;
  type: 'lesson' | 'exercise' | 'test' | 'scenario';
  title: string;
  subject: string;
  status: 'draft' | 'review' | 'published';
  updatedAt: string;
}

export type QuickActionType = 'lesson' | 'exercise' | 'test' | 'scenario';

export interface QuickActionDef {
  id: QuickActionType;
  label: string;
  description: string;
}
