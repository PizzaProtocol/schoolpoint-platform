package ru.ildar.schoolpoint.education.infrastructure.logging;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Topic;

/**
 * Единственное место технического логирования операций над {@link Lesson}.
 * <p>
 * Бизнес-слою (Application Services) логирование неизвестно: при смене
 * формата или канала логирования меняется только этот класс.
 */
@Slf4j
@Component
public class LessonOperationLogger {

    public void created(Lesson lesson) {
        log.info("Lesson created successfully: id={}, code={}, title=\"{}\"",
                lesson.getId(), lesson.getCode(), lesson.getTitle());
    }

    public void updated(Lesson lesson) {
        log.info("Updated Lesson: id={}", lesson.getId());
    }

    public void moved(Lesson lesson, Topic newTopic) {
        log.info("Moved Lesson: id={}, toTopic={}", lesson.getId(), newTopic.getId());
    }

    public void deleted(Lesson lesson) {
        log.info("Deleted Lesson: id={}", lesson.getId());
    }

    public void reordered(Long topicId, int count) {
        log.info("Reordered Lessons: topicId={}, count={}", topicId, count);
    }
}