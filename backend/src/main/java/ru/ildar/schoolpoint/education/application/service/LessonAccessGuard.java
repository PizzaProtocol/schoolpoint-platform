package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;

/**
 * Object-level access guard for Lesson operations.
 * <p>
 * Ensures that the authenticated user has the right to access a specific lesson.
 * Current rule: user must be the lesson creator ({@code createdBy = userId}).
 * <p>
 * This guard is used by:
 * <ul>
 *   <li>{@link ru.ildar.schoolpoint.education.controller.LessonDocumentController} — GET/PUT document</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class LessonAccessGuard {

    private final EducationLessonRepository lessonRepository;

    /**
     * Asserts that the user owns the lesson (createdBy == userId).
     * Throws {@link org.springframework.security.access.AccessDeniedException} if the user does not have access.
     *
     * @param lessonId the lesson ID to check
     * @param userId   the authenticated user's ID
     * @return the lesson entity (for further use)
     */
    public Lesson requireOwnership(Long lessonId, Long userId) {
        Lesson lesson = lessonRepository.findByIdAndIsDeletedFalse(lessonId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + lessonId));

        if (!lesson.getCreatedBy().equals(userId)) {
            throw new org.springframework.security.access.AccessDeniedException(
                    "User " + userId + " does not have access to lesson " + lessonId);
        }

        return lesson;
    }

    /**
     * Checks if the user owns the lesson without throwing.
     *
     * @param lessonId the lesson ID to check
     * @param userId   the authenticated user's ID
     * @return true if the user owns the lesson
     */
    public boolean isOwner(Long lessonId, Long userId) {
        return lessonRepository.findByIdAndIsDeletedFalse(lessonId)
                .map(lesson -> lesson.getCreatedBy().equals(userId))
                .orElse(false);
    }
}
