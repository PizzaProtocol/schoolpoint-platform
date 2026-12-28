package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

/**
 * Guard that enforces object-level authorization for Lesson access.
 * <p>
 * Validates both structural integrity (lesson belongs to topic) and
 * school-scoped visibility (user's school education system matches the program).
 */
@Service
@RequiredArgsConstructor
public class LessonAccessGuard {

    private final EducationLessonRepository lessonRepository;
    private final SchoolContext schoolContext;

    /**
     * Requires the lesson to exist, belong to the given topic, and be accessible
     * from the user's current school context.
     *
     * @param lessonId   the lesson ID
     * @param topicId    the topic ID (structural scope boundary)
     * @param currentUserId the authenticated user's ID
     * @return the lesson entity
     * @throws NotFoundException      if lesson not found in topic
     * @throws AccessDeniedException  if user's school cannot access this lesson's program
     */
    @Transactional(readOnly = true)
    public Lesson requireLessonReadable(Long lessonId, Long topicId, Long currentUserId) {
        Lesson lesson = lessonRepository.findByIdAndTopicIdAndIsDeletedFalse(lessonId, topicId)
                .orElseThrow(() -> new NotFoundException(
                        "Lesson not found: " + lessonId + " in topic " + topicId));

        verifySchoolAccess(lesson, currentUserId);

        return lesson;
    }

    /**
     * Requires the lesson to exist and be accessible from the user's current
     * school context. Use when the route identifies a lesson directly and has
     * no separate topic path variable.
     *
     * @param lessonId      the lesson ID
     * @param currentUserId the authenticated user ID
     * @return the readable lesson entity
     */
    @Transactional(readOnly = true)
    public Lesson requireLessonReadableByLessonId(Long lessonId, Long currentUserId) {
        Lesson lesson = lessonRepository.findByIdAndIsDeletedFalse(lessonId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + lessonId));

        verifySchoolAccess(lesson, currentUserId);

        return lesson;
    }

    /**
     * Requires the lesson to exist and belong to the given topic.
     * No school-scoped access check (use only when school context is irrelevant).
     *
     * @deprecated Use {@link #requireLessonReadable(Long, Long, Long)} with school-scoped check.
     */
    @Deprecated
    public Lesson requireLessonReadable(Long lessonId, Long topicId) {
        return lessonRepository.findByIdAndTopicIdAndIsDeletedFalse(lessonId, topicId)
                .orElseThrow(() -> new NotFoundException(
                        "Lesson not found: " + lessonId + " in topic " + topicId));
    }

    public Lesson requireOwnership(Long lessonId, Long topicId, Long userId) {
        Lesson lesson = requireLessonReadable(lessonId, topicId, userId);

        if (!lesson.getCreatedBy().equals(userId)) {
            throw new AccessDeniedException(
                    "User " + userId + " does not have owner access to lesson " + lessonId);
        }

        return lesson;
    }

    /**
     * Verifies the user's current school has access to the lesson's program.
     * Access is granted if:
     * - The user has no school context (system admin), OR
     * - The lesson's program education system matches the user's school education system.
     */
    private void verifySchoolAccess(Lesson lesson, Long currentUserId) {
        SchoolContextData school = schoolContext.getCurrent().orElse(null);

        if (school == null) {
            return;
        }

        Program program = resolveProgram(lesson);
        Long programEducationSystemId = program.getEducationSystem().getId();

        if (!school.educationSystemId().equals(programEducationSystemId)) {
            throw new AccessDeniedException(
                    "User " + currentUserId + " (school " + school.id()
                            + ") does not have access to lesson " + lesson.getId()
                            + " (program education system " + programEducationSystemId + ")");
        }
    }

    private Program resolveProgram(Lesson lesson) {
        Topic topic = lesson.getTopic();
        ProgramGradeSubject pgs = topic.getProgramGradeSubject();
        return pgs.getProgramGrade().getProgram();
    }
}
