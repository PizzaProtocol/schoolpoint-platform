ALTER TABLE audit_events
    ADD COLUMN risk_level VARCHAR(10) NOT NULL DEFAULT 'MEDIUM';

CREATE INDEX idx_audit_events_risk_level ON audit_events(risk_level);
CREATE INDEX idx_audit_events_correlation_id ON audit_events(correlation_id, occurred_at DESC);
CREATE INDEX idx_audit_events_target_resource ON audit_events(resource_type, target_id, occurred_at DESC);
