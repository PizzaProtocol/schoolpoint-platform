package ru.ildar.schoolpoint.profile.entity;

/**
 * Enum representing the type of relationship between a parent and a student.
 * 
 * This provides type safety and prevents data inconsistencies that would occur
 * with a free-form String field (e.g., "mother", "Mother", "MOTHER", "mom", "Mum").
 */
public enum RelationshipType {
    MOTHER,
    FATHER,
    GUARDIAN,
    GRANDPARENT,
    OTHER
}
