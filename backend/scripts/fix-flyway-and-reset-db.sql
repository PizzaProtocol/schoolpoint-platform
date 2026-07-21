-- ============================================
-- Скрипт для исправления проблем Flyway
-- и полного пересоздания схемы базы данных
-- ============================================
-- ВНИМАНИЕ: Этот скрипт удалит все данные!
-- Используйте только в среде разработки!
-- ============================================

-- Удаление таблицы истории Flyway
DROP TABLE IF EXISTS flyway_schema_history CASCADE;

-- Удаление всех таблиц (порядок важен для foreign keys)
DROP TABLE IF EXISTS memberships CASCADE;
DROP TABLE IF EXISTS organizations CASCADE;
DROP TABLE IF EXISTS invitations CASCADE;
DROP TABLE IF EXISTS email_change_requests CASCADE;
DROP TABLE IF EXISTS user_status_history CASCADE;
DROP TABLE IF EXISTS student_rewards CASCADE;
DROP TABLE IF EXISTS gamification_rewards CASCADE;
DROP TABLE IF EXISTS gamification_rules CASCADE;
DROP TABLE IF EXISTS student_titles CASCADE;
DROP TABLE IF EXISTS student_title_history CASCADE;
DROP TABLE IF EXISTS title_rarities CASCADE;
DROP TABLE IF EXISTS student_achievements CASCADE;
DROP TABLE IF EXISTS achievements CASCADE;
DROP TABLE IF EXISTS student_question_attempts CASCADE;
DROP TABLE IF EXISTS question_packs CASCADE;
DROP TABLE IF EXISTS questions CASCADE;
DROP TABLE IF EXISTS teacher_profiles CASCADE;
DROP TABLE IF EXISTS student_profiles CASCADE;
DROP TABLE IF EXISTS parent_profile CASCADE;
DROP TABLE IF EXISTS processed_events CASCADE;
DROP TABLE IF EXISTS outbox_events CASCADE;
DROP TABLE IF EXISTS quiz_attempts CASCADE;
DROP TABLE IF EXISTS quiz_questions CASCADE;
DROP TABLE IF EXISTS course_student CASCADE;
DROP TABLE IF EXISTS grade_rules CASCADE;
DROP TABLE IF EXISTS grades CASCADE;
DROP TABLE IF EXISTS course CASCADE;
DROP TABLE IF EXISTS subject_dictionary CASCADE;
DROP TABLE IF EXISTS subject_type CASCADE;
DROP TABLE IF EXISTS grade_values CASCADE;
DROP TABLE IF EXISTS grade_scales CASCADE;
DROP TABLE IF EXISTS onboarding_answer_snapshots CASCADE;
DROP TABLE IF EXISTS onboarding_answers CASCADE;
DROP TABLE IF EXISTS onboarding_question_options CASCADE;
DROP TABLE IF EXISTS onboarding_questions CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- ============================================
-- После выполнения этого скрипта:
-- 1. Перезапустите приложение
-- 2. Flyway применит все миграции с чистого листа
-- 3. Приложение успешно запустится
-- ============================================
