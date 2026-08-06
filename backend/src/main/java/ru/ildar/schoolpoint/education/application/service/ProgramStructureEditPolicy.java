package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;

/**
 * Единственная точка проверки возможности структурного изменения программы
 * (ADR-014, Copy-on-Write).
 * <p>
 * Инвариант: <b>опубликованная (или архивированная) программа не допускает
 * структурных изменений</b> — изменение классов, предметов, тем, уроков,
 * активностей, reorder и drag & drop. Разрешено менять только метаданные
 * программы (title, description, code, goals).
 * <p>
 * Все структурные сервисы ({@code ProgramStructureService},
 * {@code ProgramService}, {@code ProgramGradeSubjectService},
 * {@code TopicService}, {@code LessonService}, {@code ActivityService})
 * обязаны вызывать этот Policy и НЕ дублировать проверки статуса.
 */
@Component
@RequiredArgsConstructor
public class ProgramStructureEditPolicy {

    public static final String PROGRAM_STRUCTURE_READ_ONLY = "PROGRAM_STRUCTURE_READ_ONLY";

    public void requireStructureEditable(Program program) {
        if (program.isPublished()) {
            throw new ConflictException(
                    "Program " + program.getId() + " is published and its structure is read-only. "
                            + "Create a working draft to modify it.",
                    PROGRAM_STRUCTURE_READ_ONLY);
        }
        if (program.isArchived()) {
            throw new ConflictException(
                    "Program " + program.getId() + " is archived and cannot be structurally modified.",
                    PROGRAM_STRUCTURE_READ_ONLY);
        }
    }

    public void requireStructureEditable(ProgramGradeSubject programGradeSubject) {
        requireStructureEditable(programGradeSubject.getProgramGrade().getProgram());
    }

    public void requireStructureEditable(Topic topic) {
        requireStructureEditable(topic.getProgramGradeSubject());
    }

    public void requireStructureEditable(Lesson lesson) {
        requireStructureEditable(lesson.getTopic());
    }

    public void requireStructureEditable(Activity activity) {
        requireStructureEditable(activity.getLesson());
    }
}
