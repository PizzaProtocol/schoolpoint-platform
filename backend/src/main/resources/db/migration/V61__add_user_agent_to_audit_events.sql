ALTER TABLE audit_events
    ADD COLUMN user_agent VARCHAR(512);

CREATE INDEX idx_audit_events_user_agent ON audit_events(user_agent);
