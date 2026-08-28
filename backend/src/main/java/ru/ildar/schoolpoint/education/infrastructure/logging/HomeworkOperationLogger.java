package ru.ildar.schoolpoint.education.infrastructure.logging;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.education.domain.model.Homework;

@Slf4j
@Component
public class HomeworkOperationLogger {

    public void created(Homework homework) {
        log.info("Homework created successfully: id={}, lessonId={}", homework.getId(), homework.getLesson().getId());
    }

    public void updated(Homework homework) {
        log.info("Updated Homework: id={}", homework.getId());
    }

    public void deleted(Homework homework) {
        log.info("Deleted Homework: id={}", homework.getId());
    }

    public void archived(Homework homework) {
        log.info("Archived Homework: id={}", homework.getId());
    }

    public void restored(Homework homework) {
        log.info("Restored Homework: id={}", homework.getId());
    }

    public void itemAdded(Long homeworkId, String type, Long itemId) {
        log.info("Added HomeworkItem: homeworkId={}, type={}, itemId={}", homeworkId, type, itemId);
    }

    public void itemRemoved(Long homeworkId, Long itemId) {
        log.info("Removed HomeworkItem: homeworkId={}, itemId={}", homeworkId, itemId);
    }

    public void itemsReordered(Long homeworkId, int count) {
        log.info("Reordered HomeworkItems: homeworkId={}, count={}", homeworkId, count);
    }
}
