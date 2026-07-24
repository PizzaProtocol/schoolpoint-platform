/**
 * HTTP header names shared between backend and frontend for
 * the education system feature.
 *
 * Backend mirror: {@link ru.ildar.schoolpoint.education.context.EducationHttpHeaders}
 */
export const EducationHttpHeaders = {
  /**
   * Identifies the active education system for the current request.
   * Value is the system code (e.g. {@code RUSSIA}, {@code IB}).
   */
  X_EDUCATION_SYSTEM: 'X-Education-System' as const,
} as const;
