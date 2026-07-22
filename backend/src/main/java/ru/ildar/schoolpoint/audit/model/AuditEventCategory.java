package ru.ildar.schoolpoint.audit.model;

/**
 * High-level categories for audit events.
 *
 * <p>Used to group audit events into logical domains for filtering,
 * reporting, and security analysis.
 *
 * <ul>
 *   <li>{@link #AUTHENTICATION} — login, logout, token events</li>
 *   <li>{@link #USER_MANAGEMENT} — user lifecycle and profile changes</li>
 *   <li>{@link #SECURITY} — security-sensitive administrative actions</li>
 *   <li>{@link #CONTENT} — educational content (curriculum, topics, subjects)</li>
 *   <li>{@link #ASSESSMENT} — questions, quizzes, grading</li>
 *   <li>{@link #GAMIFICATION} — achievements, rewards, progression</li>
 *   <li>{@link #ORGANIZATION} — schools, organizations, membership</li>
 *   <li>{@link #SYSTEM} — platform configuration, imports, backups</li>
 * </ul>
 */
public enum AuditEventCategory {
    AUTHENTICATION,
    USER_MANAGEMENT,
    SECURITY,
    CONTENT,
    ASSESSMENT,
    GAMIFICATION,
    ORGANIZATION,
    SYSTEM,
    REFERENCE_DATA
}
