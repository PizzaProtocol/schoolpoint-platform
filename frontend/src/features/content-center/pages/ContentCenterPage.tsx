import React, { useState } from 'react';
import { Box } from '@mui/material';
import { ContentCenterHeader } from '../components/ContentCenterHeader';

import { QuickActions } from '../components/QuickActions';
import { EducationalMap } from '../components/EducationalMap/EducationalMap';
import { TopicInspector } from '../components/TopicInspector/TopicInspector';
import { RecentMaterials } from '../components/RecentMaterials/RecentMaterials';
import type { SubjectNode, TopicNode, ContentItem } from '../types/content-center.types';

const SUBJECTS: SubjectNode[] = [
  {
    id: 'math', name: 'Математика', coverage: 82,
    sections: [{ id: 'alg', name: 'Алгебра', coverage: 75, topics: [
      { id: 'frac', name: 'Дроби', coverage: 85, lessons: 6, exercises: 12, tests: 4, scenarios: 2, updatedAt: '2026-06-17T16:20:00', author: 'Иван Петров' },
      { id: 'perc', name: 'Проценты', coverage: 70, lessons: 4, exercises: 8, tests: 3, scenarios: 1 },
      { id: 'eq', name: 'Уравнения', coverage: 60, lessons: 5, exercises: 10, tests: 2, scenarios: 1 },
    ]}, { id: 'geom', name: 'Геометрия', coverage: 60, topics: [
      { id: 'tri', name: 'Треугольники', coverage: 65, lessons: 4, exercises: 8, tests: 2, scenarios: 0 },
      { id: 'circ', name: 'Окружности', coverage: 55, lessons: 3, exercises: 6, tests: 2, scenarios: 1 },
    ]}],
  },
  {
    id: 'rus', name: 'Русский язык', coverage: 61,
    sections: [{ id: 'gram', name: 'Грамматика', coverage: 65, topics: [
      { id: 'noun', name: 'Существительные', coverage: 70, lessons: 5, exercises: 10, tests: 3, scenarios: 1 },
      { id: 'verb', name: 'Глаголы', coverage: 60, lessons: 4, exercises: 8, tests: 2, scenarios: 2 },
    ]}],
  },
  {
    id: 'bio', name: 'Биология', coverage: 24,
    sections: [{ id: 'plants', name: 'Растения', coverage: 30, topics: [
      { id: 'cells', name: 'Клетки растений', coverage: 35, lessons: 2, exercises: 4, tests: 1, scenarios: 0 },
    ]}],
  },
  {
    id: 'hist', name: 'История', coverage: 45,
    sections: [{ id: 'ancient', name: 'Древний мир', coverage: 50, topics: [
      { id: 'egypt', name: 'Древний Египет', coverage: 55, lessons: 3, exercises: 6, tests: 2, scenarios: 1 },
    ]}],
  },
];

const RECENT_ITEMS: ContentItem[] = [
  { id: '1', type: 'lesson', title: 'Введение в дроби', subject: 'Математика', status: 'published', updatedAt: '2026-06-17' },
  { id: '2', type: 'exercise', title: 'Сложение дробей', subject: 'Математика', status: 'published', updatedAt: '2026-06-17' },
  { id: '3', type: 'test', title: 'Дроби. Часть 1', subject: 'Математика', status: 'review', updatedAt: '2026-06-16' },
  { id: '4', type: 'scenario', title: 'Космическое путешествие', subject: 'Математика', status: 'draft', updatedAt: '2026-06-15' },
  { id: '5', type: 'lesson', title: 'Падежи существительных', subject: 'Русский язык', status: 'published', updatedAt: '2026-06-14' },
  { id: '6', type: 'exercise', title: 'Склонение по падежам', subject: 'Русский язык', status: 'review', updatedAt: '2026-06-13' },
];

const DEFAULT_TOPIC: TopicNode = { id: 'frac', name: 'Дроби', coverage: 85, lessons: 6, exercises: 12, tests: 4, scenarios: 2, updatedAt: '2026-06-17T16:20:00', author: 'Иван Петров' };

export const ContentCenterPage: React.FC = () => {
  const [selectedTopic, setSelectedTopic] = useState<TopicNode | null>(DEFAULT_TOPIC);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <ContentCenterHeader />
      <QuickActions />
      <EducationalMap subjects={SUBJECTS} selectedTopic={selectedTopic} onSelectTopic={setSelectedTopic} />
      <TopicInspector topic={selectedTopic} />
      <RecentMaterials items={RECENT_ITEMS} />
    </Box>
  );
};
