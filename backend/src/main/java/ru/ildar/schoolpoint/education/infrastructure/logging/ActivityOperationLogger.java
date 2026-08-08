package ru.ildar.schoolpoint.education.infrastructure.logging;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.education.domain.model.Activity;

/**
 * Единственное место технического логирования операций над {@link Activity}.
 * <p>
 * Бизнес-слою (Application Services) логирование неизвестно: при смене
 * формата или канала логирования меняется только этот класс.
 */
@Slf4j
@Component
public class ActivityOperationLogger {

    public void created(Activity activity) {
        log.info("Activity created successfully: id={}, code={}, title=\"{}\"",
                activity.getId(), activity.getCode(), activity.getTitle());
    }

    public void updated(Activity activity) {
        log.info("Updated Activity: id={}", activity.getId());
    }

    public void deleted(Activity activity) {
        log.info("Deleted Activity: id={}", activity.getId());
    }

    public void reordered(Long lessonId, int count) {
        log.info("Reordered Activities: lessonId={}, count={}", lessonId, count);
    }
}