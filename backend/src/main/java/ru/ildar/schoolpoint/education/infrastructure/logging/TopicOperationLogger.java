package ru.ildar.schoolpoint.education.infrastructure.logging;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;

/**
 * Единственное место технического логирования операций над {@link Topic}.
 * <p>
 * Бизнес-слою (Application Services) логирование неизвестно: при смене
 * формата или канала логирования меняется только этот класс.
 */
@Slf4j
@Component
public class TopicOperationLogger {

    public void created(Topic topic, ProgramGradeSubject subject) {
        log.info("Topic created successfully: id={}, code={}, title=\"{}\", subject=\"{}\"",
                topic.getId(), topic.getCode(), topic.getTitle(), subject.getSubject().getName());
    }

    public void updated(Topic topic) {
        log.info("Updated Topic: id={}", topic.getId());
    }

    public void duplicated(Topic source, Topic copy) {
        log.info("Topic duplicated successfully: subjectId={}, sourceId={}, newId={}, code={}, title=\"{}\"",
                source.getProgramGradeSubject().getId(), source.getId(), copy.getId(), copy.getCode(), copy.getTitle());
    }

    public void published(Topic topic) {
        log.info("Published Topic: id={}", topic.getId());
    }

    public void archived(Topic topic) {
        log.info("Archived Topic: id={}", topic.getId());
    }

    public void restored(Topic topic) {
        log.info("Restored Topic to DRAFT: id={}", topic.getId());
    }

    public void visibilityChanged(Topic topic, VisibilityScope scope) {
        log.info("Changed Topic visibility: id={}, scope={}", topic.getId(), scope);
    }

    public void deleted(Topic topic) {
        log.info("Deleted Topic: id={}", topic.getId());
    }

    public void reordered(Long subjectId, int count) {
        log.info("Reordered Topics: subjectId={}, count={}", subjectId, count);
    }
}