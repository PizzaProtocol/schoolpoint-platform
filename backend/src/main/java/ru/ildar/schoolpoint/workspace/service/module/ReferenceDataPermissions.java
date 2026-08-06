package ru.ildar.schoolpoint.workspace.service.module;

import java.util.Set;

/**
 * Permissions belonging to the REFERENCE_DATA module.
 *
 * <p>Includes: Programs, Curriculum Grade Subjects, Education
 * Systems, Subjects, Subject Types, Learning Areas, Tags, Grade Scales,
 * Grade Values, Grade Rules, Grade Levels, Class Templates, Class Letters.
 */
public final class ReferenceDataPermissions {

    private ReferenceDataPermissions() {
    }

    public static final Set<String> ALL = Set.of(
        // Program
        "PROGRAM_VIEW",
        "PROGRAM_CREATE",
        "PROGRAM_EDIT",
        "PROGRAM_DELETE",
        "PROGRAM_ACTIVATE",
        "PROGRAM_DEACTIVATE",
        "PROGRAM_RESTORE",

        // Curriculum Grade Subject
        "CURRICULUM_GRADE_SUBJECT_VIEW",
        "CURRICULUM_GRADE_SUBJECT_CREATE",
        "CURRICULUM_GRADE_SUBJECT_EDIT",
        "CURRICULUM_GRADE_SUBJECT_DELETE",
        "CURRICULUM_GRADE_SUBJECT_ACTIVATE",
        "CURRICULUM_GRADE_SUBJECT_DEACTIVATE",

        // Education System
        "EDUCATION_SYSTEM_VIEW",

        // Subject
        "SUBJECT_VIEW",
        "SUBJECT_MANAGE",

        // Subject Type
        "SUBJECT_TYPE_VIEW",
        "SUBJECT_TYPE_MANAGE",

        // Learning Area
        "LEARNING_AREA_VIEW",
        "LEARNING_AREA_MANAGE",

        // Tag
        "TAG_VIEW",
        "TAG_MANAGE",

        // Grade Scale
        "GRADE_SCALE_VIEW",
        "GRADE_SCALE_MANAGE",

        // Grade Value
        "GRADE_VALUE_VIEW",
        "GRADE_VALUE_MANAGE",

        // Grade Rule
        "GRADE_RULE_VIEW",
        "GRADE_RULE_MANAGE",

        // Grade Level
        "GRADE_LEVEL_VIEW",
        "GRADE_LEVEL_CREATE",
        "GRADE_LEVEL_EDIT",
        "GRADE_LEVEL_SOFT_DELETE",
        "GRADE_LEVEL_ACTIVATE",
        "GRADE_LEVEL_DEACTIVATE",
        "GRADE_LEVEL_EXPORT",

        // Class Template
        "CLASS_TEMPLATE_VIEW",
        "CLASS_TEMPLATE_MANAGE",

        // Class Letter
        "CLASS_LETTER_VIEW",
        "CLASS_LETTER_MANAGE"
    );
}
