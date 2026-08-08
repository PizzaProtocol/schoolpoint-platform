package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.application.dto.LessonCreateRequest;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;

/**
 * Фабрика создания нового {@link Lesson}.
 */
@Service
@RequiredArgsConstructor
public class LessonFactory {

    public Lesson create(Topic topic, LessonCreateRequest request, Long userId) {
        return new Lesson(
                topic,
                request.getCode(),
                request.getTitle(),
                request.getDescription(),
                request.getEstimatedMinutes(),
                request.getSortOrder(),
                userId
        );
    }
}