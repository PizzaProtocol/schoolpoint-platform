package ru.ildar.schoolpoint.grade.model;

/**
 * Grade-specific role enumeration.
 * 
 * <p>Represents the security role of a user in the context of grade operations.
 * This is a domain-level role that maps from system-level security roles.
 */
public enum GradeRole {
    ADMIN,
    TEACHER,
    STUDENT,
    PARENT
}
