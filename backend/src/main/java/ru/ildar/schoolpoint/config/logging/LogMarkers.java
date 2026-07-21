package ru.ildar.schoolpoint.config.logging;

import org.slf4j.Marker;
import org.slf4j.MarkerFactory;

/**
 * Centralized marker constants for category-based log filtering.
 *
 * Usage:
 * <pre>
 * log.atInfo().addMarker(LogMarkers.SECURITY).log("Login success");
 * log.atWarn().addMarker(LogMarkers.SLOW).addKeyValue("durationMs", 812).log("Slow query");
 * </pre>
 *
 * In logback-spring.xml, markers can be used for filtering:
 * <pre>
 * &lt;filter class="ch.qos.logback.classic.filter.MarkerFilter"&gt;
 *     &lt;Marker&gt;SECURITY&lt;/Marker&gt;
 *     &lt;OnMatch&gt;ACCEPT&lt;/OnMatch&gt;
 * &lt;/filter&gt;
 * </pre>
 */
public final class LogMarkers {

    /** Authentication, authorization, token operations */
    public static final Marker SECURITY = MarkerFactory.getMarker("SECURITY");

    /** SQL queries, connection pool, JPA operations */
    public static final Marker DATABASE = MarkerFactory.getMarker("DATABASE");

    /** HTTP request/response logging */
    public static final Marker API = MarkerFactory.getMarker("API");

    /** Cache hit/miss, eviction */
    public static final Marker CACHE = MarkerFactory.getMarker("CACHE");

    /** Business audit trail (separate from AuditService) */
    public static final Marker AUDIT = MarkerFactory.getMarker("AUDIT");

    /** Email sending, template rendering */
    public static final Marker MAIL = MarkerFactory.getMarker("MAIL");

    /** Performance warnings: slow queries, slow services */
    public static final Marker SLOW = MarkerFactory.getMarker("SLOW");

    /** Scheduler start/complete/fail */
    public static final Marker SCHEDULER = MarkerFactory.getMarker("SCHEDULER");

    /** Business domain events */
    public static final Marker BUSINESS = MarkerFactory.getMarker("BUSINESS");

    private LogMarkers() {}
}
