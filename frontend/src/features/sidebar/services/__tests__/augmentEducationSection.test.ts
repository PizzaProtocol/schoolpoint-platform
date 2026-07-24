import { describe, it, expect } from 'vitest';
import type { NavigationTarget } from '../../../../shared/navigation/NavigationTarget';
import { augmentEducationSection } from '../augmentNavigationTree';
import type { NavigationNode } from '../../api/navigationApi';

function makeModule(code: string, children: NavigationNode[] = []): NavigationNode {
  return {
    code,
    nodeType: 'group',
    titleKey: 'module.' + code,
    target: undefined,
    screenCode: undefined,
    children,
    status: 'active',
    order: 0,
    badge: null,
    metadata: null,
    moduleId: null,
    featureId: null,
    featureCode: null,
    workspace: null,
    featureTitle: null,
    description: null,
    beta: null,
    deprecated: null,
  };
}

function makeItem(code: string, target?: string, options?: { icon?: string; titleKey?: string }): NavigationNode {
  return {
    code,
    nodeType: 'menu',
    titleKey: options?.titleKey ?? 'item.' + code,
    icon: options?.icon,
    target: target as NavigationTarget,
    screenCode: undefined,
    children: [],
    status: 'active',
    order: 0,
    badge: null,
    metadata: null,
    moduleId: null,
    featureId: null,
    featureCode: null,
    workspace: null,
    featureTitle: null,
    description: null,
    beta: null,
    deprecated: null,
  };
}

/** Expected order of education targets after augmentation. */
const EXPECTED_TARGETS: NavigationTarget[] = [
  // Block 1: Корневая академическая конфигурация
  'REFERENCE_EDUCATION_SYSTEMS',
  // Block 2: Академическое наполнение
  'REFERENCE_LEARNING_AREAS',
  'REFERENCE_SUBJECTS',
  'SUBJECT_TYPES',
  'REFERENCE_PROGRAMS',
  'REFERENCE_CURRICULUM',
  // Block 3: Школы
  'REFERENCE_SCHOOLS',
  // Block 4: Академические процессы
  'REFERENCE_GRADES',
];

/** Expected order including dividers and headers. */
const EXPECTED_ITEMS_WITH_SEPARATORS: (NavigationTarget | 'divider' | 'header')[] = [
  'REFERENCE_EDUCATION_SYSTEMS',
  'divider',
  'REFERENCE_LEARNING_AREAS',
  'REFERENCE_SUBJECTS',
  'SUBJECT_TYPES',
  'REFERENCE_PROGRAMS',
  'REFERENCE_CURRICULUM',
  'divider',
  'REFERENCE_SCHOOLS',
  'header',
  'divider',
  'REFERENCE_GRADES',
];

describe('augmentEducationSection', () => {
  describe('education group creation', () => {
    it('creates education group with all 8 children, 3 dividers, and 1 header when all backend nodes are present', () => {
      const tree = [
        makeModule('dictionaries', [
          makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS'),
          makeItem('learning_areas', 'REFERENCE_LEARNING_AREAS'),
          makeItem('subject_types', 'SUBJECT_TYPES'),
          makeItem('subjects', 'REFERENCE_SUBJECTS'),
          makeItem('curriculum', 'REFERENCE_CURRICULUM'),
          makeItem('programs', 'REFERENCE_PROGRAMS'),
          makeItem('schools', 'REFERENCE_SCHOOLS'),
          makeItem('grades', 'REFERENCE_GRADES'),
        ]),
      ];

      const result = augmentEducationSection(tree);

      const module = result[0];
      // All education items are inside the education group, so only 1 child remains
      expect(module.children).toHaveLength(1);

      const educationGroup = module.children[0];
      expect(educationGroup.code).toBe('education');
      expect(educationGroup.nodeType).toBe('group');
      expect(educationGroup.titleKey).toBe('navigation.education');
      expect(educationGroup.icon).toBe('hub');

      // 8 menu items + 3 dividers + 1 header = 12 total children
      expect(educationGroup.children).toHaveLength(12);
    });

    it('creates education group with mixed backend and injected nodes', () => {
      const tree = [
        makeModule('dictionaries', [
          makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS'),
          makeItem('subjects', 'REFERENCE_SUBJECTS'),
          makeItem('schools', 'REFERENCE_SCHOOLS'),
        ]),
      ];

      const result = augmentEducationSection(tree);

      const module = result[0];
      const educationGroup = module.children[0];

      // 8 menu items + 3 dividers + 1 header = 12 total children
      expect(educationGroup.children).toHaveLength(12);

      // Verify targets, dividers, and headers are in correct order
      const items = educationGroup.children.map((c) =>
        c.nodeType === 'divider' ? 'divider' : c.nodeType === 'header' ? 'header' : c.target
      );
      expect(items).toEqual(EXPECTED_ITEMS_WITH_SEPARATORS);
    });

    it('inserts dividers between logical blocks', () => {
      const tree = [
        makeModule('dictionaries', [
          makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS'),
          makeItem('schools', 'REFERENCE_SCHOOLS'),
          makeItem('learning_areas', 'REFERENCE_LEARNING_AREAS'),
          makeItem('subjects', 'REFERENCE_SUBJECTS'),
          makeItem('subject_types', 'SUBJECT_TYPES'),
          makeItem('programs', 'REFERENCE_PROGRAMS'),
          makeItem('curriculum', 'REFERENCE_CURRICULUM'),
          makeItem('grades', 'REFERENCE_GRADES'),
        ]),
      ];

      const result = augmentEducationSection(tree);

      const educationGroup = result[0].children[0];
      const dividers = educationGroup.children.filter((c) => c.nodeType === 'divider');

      expect(dividers).toHaveLength(3);

      // First divider after REFERENCE_EDUCATION_SYSTEMS
      const firstDividerIdx = educationGroup.children.findIndex(
        (c) => c.nodeType === 'divider'
      );
      expect(educationGroup.children[firstDividerIdx - 1].target).toBe('REFERENCE_EDUCATION_SYSTEMS');

      // Second divider after REFERENCE_CURRICULUM
      const secondDividerIdx = educationGroup.children.findIndex(
        (c, i) => c.nodeType === 'divider' && i > firstDividerIdx
      );
      expect(educationGroup.children[secondDividerIdx - 1].target).toBe('REFERENCE_CURRICULUM');

      // Third divider before GRADES (preceded by header, then SCHOOLS)
      const thirdDividerIdx = educationGroup.children.findIndex(
        (c, i) => c.nodeType === 'divider' && i > secondDividerIdx
      );
      expect(educationGroup.children[thirdDividerIdx - 1].nodeType).toBe('header');
      expect(educationGroup.children[thirdDividerIdx - 2].target).toBe('REFERENCE_SCHOOLS');
    });
  });

  describe('existing nodes preservation', () => {
    it('preserves existing backend nodes without changing their properties', () => {
      const existingNode = makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS', {
        icon: 'public',
        titleKey: 'custom.title',
      });
      const tree = [
        makeModule('dictionaries', [
          existingNode,
          makeItem('schools', 'REFERENCE_SCHOOLS'),
        ]),
      ];

      const result = augmentEducationSection(tree);

      const module = result[0];
      const educationGroup = module.children[0];
      const eduSystemNode = educationGroup.children.find(
        (c) => c.target === 'REFERENCE_EDUCATION_SYSTEMS',
      );

      expect(eduSystemNode).toBeDefined();
      expect(eduSystemNode!.code).toBe('edu_systems');
      expect(eduSystemNode!.icon).toBe('public');
      expect(eduSystemNode!.titleKey).toBe('custom.title');
    });

    it('moves existing nodes to correct position within education group', () => {
      const tree = [
        makeModule('dictionaries', [
          makeItem('schools', 'REFERENCE_SCHOOLS'),
          makeItem('subjects', 'REFERENCE_SUBJECTS'),
          makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS'),
        ]),
      ];

      const result = augmentEducationSection(tree);

      const module = result[0];
      const educationGroup = module.children[0];

      // Filter out dividers and headers to check target order
      const targets = educationGroup.children
        .filter((c) => c.nodeType !== 'divider' && c.nodeType !== 'header')
        .map((c) => c.target);

      // New order: EDU_SYSTEMS(0), LEARNING_AREAS(1), SUBJECTS(2), SCHOOLS(6), GRADES(7)
      expect(targets[0]).toBe('REFERENCE_EDUCATION_SYSTEMS');
      expect(targets[1]).toBe('REFERENCE_LEARNING_AREAS');
      expect(targets[2]).toBe('REFERENCE_SUBJECTS');
      expect(targets[6]).toBe('REFERENCE_SCHOOLS');
      expect(targets[7]).toBe('REFERENCE_GRADES');
    });
  });

  describe('missing nodes injection', () => {
    it('injects missing nodes with correct properties', () => {
      const tree = [
        makeModule('dictionaries', [
          makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS'),
          makeItem('schools', 'REFERENCE_SCHOOLS'),
        ]),
      ];

      const result = augmentEducationSection(tree);

      const module = result[0];
      const educationGroup = module.children[0];
      const subjectTypes = educationGroup.children.find(
        (c) => c.target === 'SUBJECT_TYPES',
      );

      expect(subjectTypes).toBeDefined();
      expect(subjectTypes!.code).toBe('subject_types');
      expect(subjectTypes!.icon).toBe('category');
      expect(subjectTypes!.titleKey).toBe('navigation.subjectTypes');
      expect(subjectTypes!.nodeType).toBe('menu');
    });

    it('injects REFERENCE_CURRICULUM, REFERENCE_PROGRAMS, and REFERENCE_GRADES when missing', () => {
      const tree = [
        makeModule('dictionaries', [
          makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS'),
          makeItem('schools', 'REFERENCE_SCHOOLS'),
        ]),
      ];

      const result = augmentEducationSection(tree);

      const module = result[0];
      const educationGroup = module.children[0];
      const targets = educationGroup.children
        .filter((c) => c.nodeType !== 'divider' && c.nodeType !== 'header')
        .map((c) => c.target);

      expect(targets).toContain('REFERENCE_CURRICULUM');
      expect(targets).toContain('REFERENCE_PROGRAMS');
      expect(targets).toContain('REFERENCE_GRADES');

      const curriculum = educationGroup.children.find(
        (c) => c.target === 'REFERENCE_CURRICULUM',
      );
      expect(curriculum!.icon).toBe('menu_book');
      expect(curriculum!.titleKey).toBe('navigation.curriculum');

      const programs = educationGroup.children.find(
        (c) => c.target === 'REFERENCE_PROGRAMS',
      );
      expect(programs!.icon).toBe('auto_stories');
      expect(programs!.titleKey).toBe('navigation.programs');

      const grades = educationGroup.children.find(
        (c) => c.target === 'REFERENCE_GRADES',
      );
      expect(grades!.icon).toBe('grading');
      expect(grades!.titleKey).toBe('navigation.grades');
    });
  });

  describe('deduplication', () => {
    it('does not create duplicate nodes when backend already provides them', () => {
      const tree = [
        makeModule('dictionaries', [
          makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS'),
          makeItem('learning_areas', 'REFERENCE_LEARNING_AREAS'),
          makeItem('subject_types', 'SUBJECT_TYPES'),
          makeItem('subjects', 'REFERENCE_SUBJECTS'),
          makeItem('curriculum', 'REFERENCE_CURRICULUM'),
          makeItem('programs', 'REFERENCE_PROGRAMS'),
          makeItem('schools', 'REFERENCE_SCHOOLS'),
          makeItem('grades', 'REFERENCE_GRADES'),
        ]),
      ];

      const result = augmentEducationSection(tree);

      const module = result[0];
      const educationGroup = module.children[0];

      // Count only menu items (not dividers or headers)
      const menuItems = educationGroup.children.filter((c) => c.nodeType !== 'divider' && c.nodeType !== 'header');
      expect(menuItems).toHaveLength(8);

      const targetCounts = menuItems.reduce(
        (acc, c) => {
          if (c.target) acc[c.target] = (acc[c.target] || 0) + 1;
          return acc;
        },
        {} as Record<string, number>,
      );

      for (const count of Object.values(targetCounts)) {
        expect(count).toBe(1);
      }
    });
  });

  describe('no DICTIONARIES module', () => {
    it('returns tree unchanged when DICTIONARIES module is absent', () => {
      const tree = [
        makeModule('administration', [
          makeItem('users', 'USERS'),
          makeItem('roles', 'ROLES'),
        ]),
        makeModule('content', [
          makeItem('dashboard', 'CONTENT_DASHBOARD'),
        ]),
      ];

      const originalTree = JSON.parse(JSON.stringify(tree));
      const result = augmentEducationSection(tree);

      expect(result).toEqual(originalTree);
    });

    it('returns tree unchanged when module has no reference items at all', () => {
      const tree = [
        makeModule('custom-module', [
          makeItem('item1', 'DASHBOARD'),
          makeItem('item2', 'USERS'),
        ]),
      ];

      const originalTree = JSON.parse(JSON.stringify(tree));
      const result = augmentEducationSection(tree);

      expect(result).toEqual(originalTree);
    });
  });

  describe('idempotency', () => {
    it('produces same result when run twice', () => {
      const tree = [
        makeModule('dictionaries', [
          makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS'),
          makeItem('subjects', 'REFERENCE_SUBJECTS'),
          makeItem('schools', 'REFERENCE_SCHOOLS'),
        ]),
      ];

      const firstRun = augmentEducationSection(tree);
      const secondRun = augmentEducationSection(firstRun);

      expect(secondRun).toEqual(firstRun);
    });

    it('produces same result when run three times', () => {
      const tree = [
        makeModule('dictionaries', [
          makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS'),
          makeItem('learning_areas', 'REFERENCE_LEARNING_AREAS'),
          makeItem('subject_types', 'SUBJECT_TYPES'),
          makeItem('subjects', 'REFERENCE_SUBJECTS'),
          makeItem('curriculum', 'REFERENCE_CURRICULUM'),
          makeItem('programs', 'REFERENCE_PROGRAMS'),
          makeItem('schools', 'REFERENCE_SCHOOLS'),
          makeItem('grades', 'REFERENCE_GRADES'),
        ]),
      ];

      const firstRun = augmentEducationSection(tree);
      const secondRun = augmentEducationSection(firstRun);
      const thirdRun = augmentEducationSection(secondRun);

      expect(thirdRun).toEqual(firstRun);
    });
  });

  describe('non-education modules preserved', () => {
    it('does not modify modules other than DICTIONARIES', () => {
      const tree = [
        makeModule('administration', [
          makeItem('users', 'USERS'),
          makeItem('roles', 'ROLES'),
        ]),
        makeModule('dictionaries', [
          makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS'),
          makeItem('schools', 'REFERENCE_SCHOOLS'),
        ]),
        makeModule('content', [
          makeItem('dashboard', 'CONTENT_DASHBOARD'),
        ]),
      ];

      const result = augmentEducationSection(tree);

      expect(result[0].children).toHaveLength(2);
      expect(result[0].children[0].code).toBe('users');
      expect(result[0].children[1].code).toBe('roles');

      expect(result[2].children).toHaveLength(1);
      expect(result[2].children[0].code).toBe('dashboard');
    });
  });

  describe('block structure', () => {
    it('groups Block 1 (education system) before Block 2 (content)', () => {
      const tree = [
        makeModule('dictionaries', [
          makeItem('subjects', 'REFERENCE_SUBJECTS'),
          makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS'),
        ]),
      ];

      const result = augmentEducationSection(tree);

      const educationGroup = result[0].children[0];
      const targets = educationGroup.children
        .filter((c) => c.nodeType !== 'divider' && c.nodeType !== 'header')
        .map((c) => c.target);

      const eduSysIdx = targets.indexOf('REFERENCE_EDUCATION_SYSTEMS');
      const subjectsIdx = targets.indexOf('REFERENCE_SUBJECTS');

      expect(eduSysIdx).toBeLessThan(subjectsIdx);
    });

    it('groups Block 3 (schools) after Block 2 (content)', () => {
      const tree = [
        makeModule('dictionaries', [
          makeItem('subjects', 'REFERENCE_SUBJECTS'),
          makeItem('schools', 'REFERENCE_SCHOOLS'),
          makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS'),
        ]),
      ];

      const result = augmentEducationSection(tree);

      const educationGroup = result[0].children[0];
      const targets = educationGroup.children
        .filter((c) => c.nodeType !== 'divider' && c.nodeType !== 'header')
        .map((c) => c.target);

      const subjectsIdx = targets.indexOf('REFERENCE_SUBJECTS');
      const schoolsIdx = targets.indexOf('REFERENCE_SCHOOLS');

      expect(schoolsIdx).toBeGreaterThan(subjectsIdx);
    });

    it('groups Block 4 (grades) after Block 3 (schools)', () => {
      const tree = [
        makeModule('dictionaries', [
          makeItem('grades', 'REFERENCE_GRADES'),
          makeItem('schools', 'REFERENCE_SCHOOLS'),
          makeItem('subjects', 'REFERENCE_SUBJECTS'),
          makeItem('edu_systems', 'REFERENCE_EDUCATION_SYSTEMS'),
        ]),
      ];

      const result = augmentEducationSection(tree);

      const educationGroup = result[0].children[0];
      const targets = educationGroup.children
        .filter((c) => c.nodeType !== 'divider' && c.nodeType !== 'header')
        .map((c) => c.target);

      const schoolsIdx = targets.indexOf('REFERENCE_SCHOOLS');
      const gradesIdx = targets.indexOf('REFERENCE_GRADES');

      expect(gradesIdx).toBeGreaterThan(schoolsIdx);
    });
  });
});
