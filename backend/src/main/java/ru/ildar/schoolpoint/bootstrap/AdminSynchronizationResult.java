package ru.ildar.schoolpoint.bootstrap;

/**
 * Result of admin bootstrap synchronization operation.
 *
 * <p>Immutable record containing status, code, and descriptive message for structured logging,
 * diagnostics, metrics integration, and observability.
 *
 * <p>The code field provides type-safe machine-parseable identifiers for:
 * <ul>
 *   <li>Metrics collection and dashboards</li>
 *   <li>Monitoring and alerting</li>
 *   <li>Operational diagnostics</li>
 *   <li>Automated analysis</li>
 * </ul>
 *
 * @param status the synchronization status (CREATED, UPDATED, SKIPPED)
 * @param code type-safe operation code (ADMIN_CREATED, ADMIN_UPDATED, ADMIN_SYNC_SKIPPED)
 * @param message descriptive message explaining the operation outcome
 */
public record AdminSynchronizationResult(AdminSynchronizationStatus status, AdminSynchronizationCode code, String message) {
}
