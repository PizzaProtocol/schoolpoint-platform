-- =============================================================
-- Фаза 0: Аудит данных
-- =============================================================

-- 0.1. Количественная сводка
SELECT '=== 0.1. Количественная сводка ===' AS section;

SELECT 'education_system' AS tbl, COUNT(*) AS cnt FROM education_system WHERE is_deleted = false
UNION ALL SELECT 'program', COUNT(*) FROM program WHERE is_deleted = false
UNION ALL SELECT 'program_grade', COUNT(*) FROM program_grade WHERE is_deleted = false
UNION ALL SELECT 'program_grade_subject', COUNT(*) FROM program_grade_subject WHERE is_deleted = false
UNION ALL SELECT 'grade_subject', COUNT(*) FROM grade_subject WHERE is_deleted = false
UNION ALL SELECT 'curriculum', COUNT(*) FROM curriculum WHERE is_deleted = false
UNION ALL SELECT 'topic', COUNT(*) FROM topic WHERE is_deleted = false
UNION ALL SELECT 'chapter', COUNT(*) FROM chapter
UNION ALL SELECT 'lesson', COUNT(*) FROM lesson WHERE is_deleted = false
UNION ALL SELECT 'activity', COUNT(*) FROM activity WHERE is_deleted = false;

-- 0.2. Сироты
SELECT '=== 0.2. Сироты ===' AS section;

SELECT 'curriculum без grade_subject' AS problem, COUNT(*) AS cnt
FROM curriculum WHERE grade_subject_id IS NULL AND is_deleted = false
UNION ALL SELECT 'topic без curriculum', COUNT(*)
FROM topic WHERE curriculum_id IS NULL AND is_deleted = false
UNION ALL SELECT 'lesson без topic', COUNT(*)
FROM lesson WHERE topic_id IS NULL AND is_deleted = false
UNION ALL SELECT 'activity без lesson', COUNT(*)
FROM activity WHERE lesson_id IS NULL AND is_deleted = false;

-- 0.3. Дубликаты
SELECT '=== 0.3. Дубликаты ===' AS section;

SELECT 'grade_subject дубли (program, subject, grade)' AS problem, COUNT(*) AS cnt FROM (
    SELECT program_id, subject_id, grade_id
    FROM grade_subject WHERE is_deleted = false
    GROUP BY program_id, subject_id, grade_id HAVING COUNT(*) > 1
) t
UNION ALL SELECT 'program_grade_subject дубли', COUNT(*) FROM (
    SELECT program_grade_id, subject_id
    FROM program_grade_subject WHERE is_deleted = false
    GROUP BY program_grade_id, subject_id HAVING COUNT(*) > 1
) t;

-- 0.4. Покрытие маппинга
SELECT '=== 0.4. Покрытие маппинга ===' AS section;

SELECT 'grade_subject без pgs' AS problem, COUNT(*) AS cnt
FROM grade_subject gs
WHERE gs.is_deleted = false
  AND NOT EXISTS (
    SELECT 1
    FROM program_grade pg
    JOIN program_grade_subject pgs ON pgs.program_grade_id = pg.id
    WHERE pg.program_id = gs.program_id
      AND pg.grade_level_id = gs.grade_id
      AND pgs.subject_id = gs.subject_id
      AND pg.is_deleted = false
      AND pgs.is_deleted = false
  );

-- 0.5. Topic — анализ привязки
SELECT '=== 0.5. Topic — анализ привязки ===' AS section;

SELECT
    CASE
        WHEN curriculum_id IS NOT NULL AND program_grade_subject_id IS NOT NULL
            THEN 'both'
        WHEN curriculum_id IS NOT NULL
            THEN 'curriculum only'
        WHEN program_grade_subject_id IS NOT NULL
            THEN 'pgs only'
        WHEN grade_subject_id IS NOT NULL
            THEN 'grade_subject only'
        ELSE 'orphan'
    END AS binding,
    COUNT(*) AS cnt
FROM topic WHERE is_deleted = false
GROUP BY 1;

-- 0.6. Нарушения инварианта версионирования
SELECT '=== 0.6. Нарушения версионирования ===' AS section;

SELECT 'topic: published > current' AS problem, COUNT(*) AS cnt
FROM topic WHERE published_version > current_version AND is_deleted = false
UNION ALL SELECT 'curriculum: published > current', COUNT(*)
FROM curriculum WHERE published_version > current_version AND is_deleted = false;

-- 0.7. sort_order — дубликаты
SELECT '=== 0.7. sort_order дубликаты ===' AS section;

SELECT 'topic sort_order дубли' AS problem, COUNT(*) AS cnt FROM (
    SELECT curriculum_id, sort_order
    FROM topic WHERE is_deleted = false
    GROUP BY curriculum_id, sort_order HAVING COUNT(*) > 1
) t
UNION ALL SELECT 'lesson sort_order дубли', COUNT(*) FROM (
    SELECT topic_id, sort_order
    FROM lesson WHERE is_deleted = false
    GROUP BY topic_id, sort_order HAVING COUNT(*) > 1
) t
UNION ALL SELECT 'activity sort_order дубли', COUNT(*) FROM (
    SELECT lesson_id, sort_order
    FROM activity WHERE is_deleted = false
    GROUP BY lesson_id, sort_order HAVING COUNT(*) > 1
) t;

-- 0.8. Program → EducationSystem
SELECT '=== 0.8. Program → EducationSystem ===' AS section;

SELECT 'program без education_system' AS problem, COUNT(*) AS cnt
FROM program WHERE education_system_id IS NULL AND is_deleted = false;

SELECT es.code, COUNT(p.id) AS program_count
FROM program p
JOIN education_system es ON es.id = p.education_system_id
WHERE p.is_deleted = false AND es.is_deleted = false
GROUP BY es.code;

-- 0.9. Activity type values
SELECT '=== 0.9. Activity types ===' AS section;

SELECT DISTINCT activity_type, COUNT(*) AS cnt
FROM activity WHERE is_deleted = false
GROUP BY activity_type ORDER BY cnt DESC;
