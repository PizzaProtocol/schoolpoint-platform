package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

/**
 * Единый фасад инфраструктуры ADR-014 Copy-on-Write.
 * <p>
 * Инкапсулирует <b>всю</b> координацию между Published и Draft:
 * <ul>
 *   <li>Проверку существования структуры (Guard)</li>
 *   <li>Получение рабочей Program (Resolver)</li>
 *   <li>Навигацию по Draft (Navigation)</li>
 * </ul>
 * <p>
 * Бизнес-сервисы ({@code TopicService}, {@code LessonService}, {@code ActivityService})
 * знают <b>только</b> этот класс. Никаких вызовов Guard или Resolver.
 * <p>
 * <b>API возвращает только доменные сущности.</b> Никаких wrapper-record'ов.
 * Связи между сущностями используются через доменную модель:
 * {@code topic.getProgramGradeSubject()}, {@code lesson.getTopic()},
 * {@code activity.getLesson()}, {@code pgs.getProgramGrade().getProgram()}.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class EditableStructureService {

    private final ProgramGradeSubjectGuard programGradeSubjectGuard;
    private final EditableStructureResolver editableStructureResolver;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final ProgramGradeRepository programGradeRepository;
    private final EducationProgramRepository programRepository;
    private final EducationTopicRepository topicRepository;
    private final EducationLessonRepository lessonRepository;
    private final EducationActivityRepository activityRepository;

    // ─── Program ─────────────────────────────────────────────────────

    /**
     * Разрешает Program для редактирования.
     */
    public Program resolveProgram(Long programId, Long userId) {
        Program program = programRepository.findByIdAndIsDeletedFalse(programId)
                .orElseThrow(() -> new NotFoundException("Program not found: " + programId));
        return editableStructureResolver.resolveProgram(program, userId);
    }

    /**
     * Разрешает Program для редактирования (по entity).
     */
    public Program resolveProgram(Program program, Long userId) {
        return editableStructureResolver.resolveProgram(program, userId);
    }

    // ─── ProgramGrade ────────────────────────────────────────────────

    /**
     * Разрешает ProgramGrade для редактирования.
     * Возвращает Program (draft или оригинал).
     */
    public Program resolveProgramGrade(Long gradeId, Long userId) {
        ProgramGrade grade = programGradeRepository.findById(gradeId)
                .orElseThrow(() -> new NotFoundException("ProgramGrade not found: " + gradeId));
        return editableStructureResolver.resolveProgram(grade.getProgram(), userId);
    }

    // ─── ProgramGradeSubject ─────────────────────────────────────────

    /**
     * Разрешает ProgramGradeSubject для редактирования по subjectId.
     * Возвращает {@link ProgramGradeSubject} из draft-программы.
     */
    public ProgramGradeSubject resolveProgramGradeSubject(Long subjectId, Long userId) {
        ProgramGradeSubject pgs = programGradeSubjectGuard.requireActiveProgramGradeSubject(subjectId);
        Program draft = editableStructureResolver.resolveProgram(
                pgs.getProgramGrade().getProgram(), userId);
        return findPgsInDraft(pgs, draft);
    }

    /**
     * Разрешает ProgramGradeSubject для редактирования (по entity).
     */
    public ProgramGradeSubject resolveProgramGradeSubject(
            ProgramGradeSubject source, Long userId) {
        Program draft = editableStructureResolver.resolveProgram(
                source.getProgramGrade().getProgram(), userId);
        return findPgsInDraft(source, draft);
    }

    // ─── Topic ───────────────────────────────────────────────────────

    /**
     * Разрешает Topic для редактирования по subjectId и topicId.
     * Возвращает {@link Topic} из draft-программы.
     */
    public Topic resolveTopic(Long subjectId, Long topicId, Long userId) {
        ProgramGradeSubject pgs = programGradeSubjectGuard.requireActiveProgramGradeSubject(subjectId);
        Program draft = editableStructureResolver.resolveProgram(
                pgs.getProgramGrade().getProgram(), userId);
        ProgramGradeSubject resolvedPgs = findPgsInDraft(pgs, draft);
        Topic topic = topicRepository.findByIdAndProgramGradeSubjectIdAndIsDeletedFalse(topicId, resolvedPgs.getId())
                .orElseGet(() -> topicRepository
                        .findByIdAndProgramGradeSubjectIdAndIsDeletedFalse(topicId, subjectId)
                        .orElseThrow(() -> new NotFoundException("Topic not found: " + topicId)));
        return findTopicInDraft(topic, resolvedPgs, draft);
    }

    /**
     * Разрешает Topic для редактирования по topicId.
     * Возвращает {@link Topic} из draft-программы.
     */
    public Topic resolveTopic(Long topicId, Long userId) {
        Topic topic = topicRepository.findByIdAndIsDeletedFalse(topicId)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + topicId));
        ProgramGradeSubject pgs = topic.getProgramGradeSubject();
        programGradeSubjectGuard.requireActiveProgramGradeSubject(pgs);
        Program draft = editableStructureResolver.resolveProgram(
                pgs.getProgramGrade().getProgram(), userId);
        return findTopicInDraft(topic, draft);
    }

    /**
     * Разрешает Topic для редактирования (по entity).
     */
    public Topic resolveTopic(Topic source, Program draftProgram) {
        ProgramGradeSubject sourcePgs = source.getProgramGradeSubject();
        ProgramGradeSubject draftPgs = findPgsInDraft(sourcePgs, draftProgram);
        if (draftPgs.equals(sourcePgs)) {
            return source;
        }
        return topicRepository
                .findByProgramGradeSubjectIdAndCodeAndIsDeletedFalse(
                        draftPgs.getId(), source.getCode())
                .orElseThrow(() -> new NotFoundException(
                        "Topic '" + source.getCode() + "' not found in draft. "
                                + "The draft may have been modified externally."));
    }

    // ─── Lesson ──────────────────────────────────────────────────────

    /**
     * Разрешает Lesson для редактирования по lessonId.
     * Возвращает {@link Lesson} из draft-программы.
     */
    public Lesson resolveLesson(Long lessonId, Long userId) {
        Lesson lesson = lessonRepository.findByIdAndIsDeletedFalse(lessonId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + lessonId));
        Topic topic = lesson.getTopic();
        ProgramGradeSubject pgs = topic.getProgramGradeSubject();
        programGradeSubjectGuard.requireActiveProgramGradeSubject(pgs);
        Program draft = editableStructureResolver.resolveProgram(
                pgs.getProgramGrade().getProgram(), userId);
        ProgramGradeSubject resolvedPgs = findPgsInDraft(pgs, draft);
        Topic resolvedTopic = findTopicInDraft(topic, resolvedPgs, draft);
        return findLessonInDraft(lesson, resolvedTopic, draft);
    }

    /**
     * Разрешает Lesson для редактирования по topicId и lessonId.
     * Возвращает {@link Lesson} из draft-программы.
     */
    public Lesson resolveLesson(Long topicId, Long lessonId, Long userId) {
        Topic topic = topicRepository.findByIdAndIsDeletedFalse(topicId)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + topicId));
        ProgramGradeSubject pgs = topic.getProgramGradeSubject();
        programGradeSubjectGuard.requireActiveProgramGradeSubject(pgs);
        Program draft = editableStructureResolver.resolveProgram(
                pgs.getProgramGrade().getProgram(), userId);
        ProgramGradeSubject resolvedPgs = findPgsInDraft(pgs, draft);
        Topic resolvedTopic = findTopicInDraft(topic, resolvedPgs, draft);
        Lesson lesson = lessonRepository.findByIdAndTopicIdAndIsDeletedFalse(lessonId, resolvedTopic.getId())
                .orElseGet(() -> lessonRepository
                        .findByIdAndTopicIdAndIsDeletedFalse(lessonId, topicId)
                        .orElseThrow(() -> new NotFoundException("Lesson not found: " + lessonId)));
        return findLessonInDraft(lesson, resolvedTopic, draft);
    }

    /**
     * Разрешает Lesson для редактирования (по entity).
     */
    public Lesson resolveLesson(Lesson source, Program draftProgram) {
        Topic sourceTopic = source.getTopic();
        Topic draftTopic = findTopicInDraft(sourceTopic, draftProgram);
        if (draftTopic.equals(sourceTopic)) {
            return source;
        }
        return lessonRepository
                .findByTopicIdAndCodeAndIsDeletedFalse(draftTopic.getId(), source.getCode())
                .orElseThrow(() -> new NotFoundException(
                        "Lesson '" + source.getCode() + "' not found in draft. "
                                + "The draft may have been modified externally."));
    }

    // ─── Activity ────────────────────────────────────────────────────

    /**
     * Разрешает Activity для редактирования по lessonId и activityId.
     * Возвращает {@link Activity} из draft-программы.
     */
    public Activity resolveActivity(Long lessonId, Long activityId, Long userId) {
        Lesson lesson = lessonRepository.findByIdAndIsDeletedFalse(lessonId)
                .orElseThrow(() -> new NotFoundException("Lesson not found: " + lessonId));
        Topic topic = lesson.getTopic();
        ProgramGradeSubject pgs = topic.getProgramGradeSubject();
        programGradeSubjectGuard.requireActiveProgramGradeSubject(pgs);
        Program draft = editableStructureResolver.resolveProgram(
                pgs.getProgramGrade().getProgram(), userId);
        ProgramGradeSubject resolvedPgs = findPgsInDraft(pgs, draft);
        Topic resolvedTopic = findTopicInDraft(topic, resolvedPgs, draft);
        Lesson resolvedLesson = findLessonInDraft(lesson, resolvedTopic, draft);
        Activity activity = activityRepository.findByIdAndLessonIdAndIsDeletedFalse(activityId, resolvedLesson.getId())
                .orElseGet(() -> activityRepository
                        .findByIdAndLessonIdAndIsDeletedFalse(activityId, lessonId)
                        .orElseThrow(() -> new NotFoundException("Activity not found: " + activityId)));
        return findActivityInDraft(activity, resolvedLesson, draft);
    }

    /**
     * Разрешает Activity для редактирования (по entity).
     */
    public Activity resolveActivity(Activity source, Program draftProgram) {
        Lesson sourceLesson = source.getLesson();
        Lesson draftLesson = findLessonInDraft(sourceLesson, draftProgram);
        if (draftLesson.equals(sourceLesson)) {
            return source;
        }
        return activityRepository
                .findByLessonIdAndCodeAndIsDeletedFalse(draftLesson.getId(), source.getCode())
                .orElseThrow(() -> new NotFoundException(
                        "Activity '" + source.getCode() + "' not found in draft. "
                                + "The draft may have been modified externally."));
    }

    // ─── Internal navigation methods ─────────────────────────────────

    private ProgramGradeSubject findPgsInDraft(ProgramGradeSubject source, Program draftProgram) {
        Program sourceProgram = source.getProgramGrade().getProgram();
        if (draftProgram.equals(sourceProgram)) {
            return source;
        }
        return programGradeSubjectRepository
                .findByProgramIdAndGradeLevelIdAndSubjectId(
                        draftProgram.getId(),
                        source.getProgramGrade().getGradeLevel().getId(),
                        source.getSubject().getId())
                .orElseThrow(() -> new NotFoundException(
                        "Draft PGS not found for gradeLevel="
                                + source.getProgramGrade().getGradeLevel().getId()
                                + " subject=" + source.getSubject().getId()));
    }

    private Topic findTopicInDraft(Topic source, ProgramGradeSubject resolvedPgs, Program draftProgram) {
        Program sourceProgram = source.getProgramGradeSubject().getProgramGrade().getProgram();
        if (draftProgram.equals(sourceProgram)) {
            return source;
        }
        return topicRepository
                .findByProgramGradeSubjectIdAndCodeAndIsDeletedFalse(
                        resolvedPgs.getId(), source.getCode())
                .orElseThrow(() -> new NotFoundException(
                        "Topic '" + source.getCode() + "' not found in draft. "
                                + "The draft may have been modified externally."));
    }

    private Topic findTopicInDraft(Topic source, Program draftProgram) {
        ProgramGradeSubject sourcePgs = source.getProgramGradeSubject();
        ProgramGradeSubject draftPgs = findPgsInDraft(sourcePgs, draftProgram);
        if (draftPgs.equals(sourcePgs)) {
            return source;
        }
        return topicRepository
                .findByProgramGradeSubjectIdAndCodeAndIsDeletedFalse(
                        draftPgs.getId(), source.getCode())
                .orElseThrow(() -> new NotFoundException(
                        "Topic '" + source.getCode() + "' not found in draft. "
                                + "The draft may have been modified externally."));
    }

    private Lesson findLessonInDraft(Lesson source, Topic resolvedTopic, Program draftProgram) {
        Topic sourceTopic = source.getTopic();
        if (draftProgram.equals(sourceTopic.getProgramGradeSubject().getProgramGrade().getProgram())) {
            return source;
        }
        return lessonRepository
                .findByTopicIdAndCodeAndIsDeletedFalse(resolvedTopic.getId(), source.getCode())
                .orElseThrow(() -> new NotFoundException(
                        "Lesson '" + source.getCode() + "' not found in draft. "
                                + "The draft may have been modified externally."));
    }

    private Lesson findLessonInDraft(Lesson source, Program draftProgram) {
        Topic sourceTopic = source.getTopic();
        Topic draftTopic = findTopicInDraft(sourceTopic, draftProgram);
        if (draftTopic.equals(sourceTopic)) {
            return source;
        }
        return lessonRepository
                .findByTopicIdAndCodeAndIsDeletedFalse(draftTopic.getId(), source.getCode())
                .orElseThrow(() -> new NotFoundException(
                        "Lesson '" + source.getCode() + "' not found in draft. "
                                + "The draft may have been modified externally."));
    }

    private Activity findActivityInDraft(Activity source, Lesson resolvedLesson, Program draftProgram) {
        Lesson sourceLesson = source.getLesson();
        if (draftProgram.equals(sourceLesson.getTopic().getProgramGradeSubject().getProgramGrade().getProgram())) {
            return source;
        }
        return activityRepository
                .findByLessonIdAndCodeAndIsDeletedFalse(resolvedLesson.getId(), source.getCode())
                .orElseThrow(() -> new NotFoundException(
                        "Activity '" + source.getCode() + "' not found in draft. "
                                + "The draft may have been modified externally."));
    }
}
