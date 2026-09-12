package ru.ildar.schoolpoint.workspace.service.module;

import java.util.Set;

/**
 * Permissions belonging to the CONTENT_STUDIO module.
 *
 * <p>Includes: Topics, Lessons, Activities, Topic Proposals, Courses, Chapters.
 */
public final class ContentStudioPermissions {

    private ContentStudioPermissions() {
    }

    public static final Set<String> ALL = Set.of(
        // Topic
        "TOPIC_VIEW",
        "TOPIC_CREATE",
        "TOPIC_EDIT",
        "TOPIC_DELETE",
        "TOPIC_PUBLISH",
        "TOPIC_UNPUBLISH",
        "TOPIC_ARCHIVE",
        "TOPIC_RESTORE",

        // Chapter
        "CHAPTER_VIEW",
        "CHAPTER_CREATE",
        "CHAPTER_EDIT",
        "CHAPTER_DELETE",
        "CHAPTER_PUBLISH",
        "CHAPTER_ARCHIVE",
        "CHAPTER_RESTORE",

        // Lesson
        "LESSON_VIEW",
        "LESSON_CREATE",
        "LESSON_EDIT",
        "LESSON_DELETE",
        "LESSON_PUBLISH",
        "LESSON_ARCHIVE",
        "LESSON_RESTORE",

        // Activity
        "ACTIVITY_VIEW",
        "ACTIVITY_CREATE",
        "ACTIVITY_EDIT",
        "ACTIVITY_DELETE",
        "ACTIVITY_PUBLISH",
        "ACTIVITY_ARCHIVE",
        "ACTIVITY_RESTORE",

        // Topic Proposal
        "TOPIC_PROPOSAL_VIEW",
        "TOPIC_PROPOSAL_CREATE",
        "TOPIC_PROPOSAL_MODERATE",
        "TOPIC_PROPOSAL_CANCEL",
        "TOPIC_PROPOSAL_VIEW_OWN",
        "TOPIC_PROPOSAL_VIEW_ALL",
        "TOPIC_PROPOSAL_APPROVE",
        "TOPIC_PROPOSAL_REJECT",

        // Course
        "COURSE_VIEW",
        "COURSE_CREATE",
        "COURSE_EDIT",
        "COURSE_DELETE"
    );
}
