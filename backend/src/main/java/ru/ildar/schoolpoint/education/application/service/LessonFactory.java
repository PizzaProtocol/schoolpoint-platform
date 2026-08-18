package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;

/**
 * Фабрика создания нового {@link Lesson}.
 * <p>
 * Draft-first: заголовок/описание/длительность — {@code null},
 * {@code code} и {@code sortOrder} генерирует backend.
 */
@Service
@RequiredArgsConstructor
public class LessonFactory {

    public Lesson create(Topic topic, String code, Integer sortOrder, Long userId) {
        return new Lesson(topic, code, sortOrder, userId);
    }
}