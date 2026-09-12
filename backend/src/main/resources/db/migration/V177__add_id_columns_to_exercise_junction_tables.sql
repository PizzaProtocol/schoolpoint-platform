-- =============================================================================
-- V177: Add surrogate id columns to exercise junction tables
-- =============================================================================
-- The JPA entities (ExerciseGrade, ExerciseTopic, ExerciseTag) declare a
-- surrogate @Id Long id column with @GeneratedValue(IDENTITY), but the
-- original tables used composite primary keys with no id column.
-- This causes "Column id not found in ResultSet" when Hibernate executes
-- JPQL queries against these entities.
--
-- Fix: add a BIGSERIAL id column as PK, keep composite unique constraints.
-- =============================================================================

-- exercise_grades
ALTER TABLE exercise_grades ADD COLUMN id BIGINT;
CREATE SEQUENCE IF NOT EXISTS exercise_grades_id_seq OWNED BY exercise_grades.id;
ALTER TABLE exercise_grades ALTER COLUMN id SET DEFAULT nextval('exercise_grades_id_seq');
UPDATE exercise_grades SET id = nextval('exercise_grades_id_seq');
ALTER TABLE exercise_grades ALTER COLUMN id SET NOT NULL;
ALTER TABLE exercise_grades DROP CONSTRAINT exercise_grades_pkey;
ALTER TABLE exercise_grades ADD PRIMARY KEY (id);
ALTER TABLE exercise_grades ADD CONSTRAINT uq_exercise_grade UNIQUE (exercise_id, program_grade_id);

-- exercise_topics
ALTER TABLE exercise_topics ADD COLUMN id BIGINT;
CREATE SEQUENCE IF NOT EXISTS exercise_topics_id_seq OWNED BY exercise_topics.id;
ALTER TABLE exercise_topics ALTER COLUMN id SET DEFAULT nextval('exercise_topics_id_seq');
UPDATE exercise_topics SET id = nextval('exercise_topics_id_seq');
ALTER TABLE exercise_topics ALTER COLUMN id SET NOT NULL;
ALTER TABLE exercise_topics DROP CONSTRAINT exercise_topics_pkey;
ALTER TABLE exercise_topics ADD PRIMARY KEY (id);
ALTER TABLE exercise_topics ADD CONSTRAINT uq_exercise_topic UNIQUE (exercise_id, topic_id);

-- exercise_tag
ALTER TABLE exercise_tag ADD COLUMN id BIGINT;
CREATE SEQUENCE IF NOT EXISTS exercise_tag_id_seq OWNED BY exercise_tag.id;
ALTER TABLE exercise_tag ALTER COLUMN id SET DEFAULT nextval('exercise_tag_id_seq');
UPDATE exercise_tag SET id = nextval('exercise_tag_id_seq');
ALTER TABLE exercise_tag ALTER COLUMN id SET NOT NULL;
ALTER TABLE exercise_tag DROP CONSTRAINT exercise_tag_pkey;
ALTER TABLE exercise_tag ADD PRIMARY KEY (id);
ALTER TABLE exercise_tag ADD CONSTRAINT uq_exercise_tag UNIQUE (exercise_id, tag_id);
