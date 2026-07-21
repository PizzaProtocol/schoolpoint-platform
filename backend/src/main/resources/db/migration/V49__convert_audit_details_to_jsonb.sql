DO $$
DECLARE
    rec RECORD;
BEGIN
    FOR rec IN
        SELECT id, details FROM audit_events
        WHERE details IS NOT NULL AND details != ''
          AND details !~ '^\s*\{'
    LOOP
        RAISE WARNING 'Wrapping non-JSON audit_events id=% details="%"', rec.id, rec.details;
        UPDATE audit_events
        SET details = jsonb_build_object('message', rec.details)
        WHERE id = rec.id;
    END LOOP;
END $$;

ALTER TABLE audit_events
    ALTER COLUMN details TYPE JSONB
    USING CASE
        WHEN details IS NULL OR details = '' THEN NULL
        ELSE details::jsonb
    END;
