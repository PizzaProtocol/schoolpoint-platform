-- Fix V149 bug: PermissionCategory.CONTENT does not exist.
-- Exercise is educational content → category should be CURRICULUM (same as TOPIC, LESSON).
UPDATE permissions SET category = 'CURRICULUM' WHERE category = 'CONTENT';
