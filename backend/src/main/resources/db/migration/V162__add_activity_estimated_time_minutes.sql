-- Add estimated_time_minutes to activity (nullable, matching exercise.estimated_time_minutes pattern)
ALTER TABLE activity ADD COLUMN estimated_time_minutes INTEGER;
