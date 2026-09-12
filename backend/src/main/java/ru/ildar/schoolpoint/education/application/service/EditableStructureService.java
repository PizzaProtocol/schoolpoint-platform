package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Homework;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationHomeworkRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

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
    private final EducationHomeworkRepository homeworkRepository;

    public Program resolveProgram(Long programId, Long userId) {
        Program program = programRepository.findByIdAndIsDeletedFalse(programId)
                .orElseThrow(() -> new NotFoundException("Program not found: " + programId));
        return editableStructureResolver.resolveProgram(program, userId);
    }

    public Program resolveProgram(Program program, Long userId) {
        return editableStructureResolver.resolveProgram(program, userId);
    }

    public Program resolveProgramGrade(Long gradeId, Long userId) {
        ProgramGrade grade = programGradeRepository.findById(gradeId)
                .orElseThrow(() -> new NotFoundException("ProgramGrade not found: " + gradeId));
        return editableStructureResolver.resolveProgram(grade.getProgram(), userId);
    }

    public ProgramGradeSubject resolveProgramGradeSubject(Long subjectId, Long userId) {
        ProgramGradeSubject pgs = programGradeSubjectGuard.requireActiveProgramGradeSubject(subjectId);
        Program sourceProgram = pgs.getProgramGrade().getProgram();
        Program draft = editableStructureResolver.resolveProgram(sourceProgram, userId);
        ProgramGradeSubject resolved = findPgsInDraft(pgs, draft);
        validatePgsBelongsToEffectiveProgram(resolved, draft);
        return resolved;
    }

    public ProgramGradeSubject resolveProgramGradeSubject(
            ProgramGradeSubject source, Long userId) {
        Program sourceProgram = source.getProgramGrade().getProgram();
        Program draft = editableStructureResolver.resolveProgram(sourceProgram, userId);
        ProgramGradeSubject resolved = findPgsInDraft(source, draft);
        validatePgsBelongsToEffectiveProgram(resolved, draft);
        return resolved;
    }

    private void validatePgsBelongsToEffectiveProgram(ProgramGradeSubject pgs, Program effectiveProgram) {
        Long pgsProgramId = pgs.getProgramGrade().getProgram().getId();
        if (!pgsProgramId.equals(effectiveProgram.getId())) {
            throw new NotFoundException(
                    "ProgramGradeSubject " + pgs.getId()
                            + " does not belong to effective program " + effectiveProgram.getId()
                            + " (belongs to program " + pgsProgramId + ")");
        }
    }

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

    public Topic resolveTopic(Long topicId, Long userId) {
        Topic topic = topicRepository.findByIdAndIsDeletedFalse(topicId)
                .orElseThrow(() -> new NotFoundException("Topic not found: " + topicId));
        ProgramGradeSubject pgs = topic.getProgramGradeSubject();
        programGradeSubjectGuard.requireActiveProgramGradeSubject(pgs);
        Program draft = editableStructureResolver.resolveProgram(
                pgs.getProgramGrade().getProgram(), userId);
        return findTopicInDraft(topic, draft);
    }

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

    /**
     * Разрешает рабочую (draft) структуру урока по ADR-014.
     * <p>
     * Метод требует собственную read-only транзакцию, т.к. обращается к lazy
     * ассоциациям ({@code topic}, {@code programGradeSubject}, {@code program}),
     * а вызывающий {@link ActivityService#create} выполняется без внешней
     * транзакции ({@code NOT_SUPPORTED}), чтобы retry loop не был обёрнут в
     * database transaction.
     */
    @Transactional(readOnly = true)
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

    /**
     * Resolves Homework for editing with full structural access check.
     * Verifies that the Homework's Lesson belongs to an active PGS chain
     * and resolves the draft program for the user.
     */
    public Homework resolveHomework(Long homeworkId, Long userId) {
        Homework homework = homeworkRepository.findByIdAndIsDeletedFalse(homeworkId)
                .orElseThrow(() -> new NotFoundException("Homework not found: " + homeworkId));
        Lesson lesson = homework.getLesson();
        Topic topic = lesson.getTopic();
        ProgramGradeSubject pgs = topic.getProgramGradeSubject();
        programGradeSubjectGuard.requireActiveProgramGradeSubject(pgs);
        Program draft = editableStructureResolver.resolveProgram(
                pgs.getProgramGrade().getProgram(), userId);
        ProgramGradeSubject resolvedPgs = findPgsInDraft(pgs, draft);
        Topic resolvedTopic = findTopicInDraft(topic, resolvedPgs, draft);
        Lesson resolvedLesson = findLessonInDraft(lesson, resolvedTopic, draft);
        return findHomeworkInDraft(homework, resolvedLesson, draft);
    }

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

    private Homework findHomeworkInDraft(Homework source, Lesson resolvedLesson, Program draftProgram) {
        Lesson sourceLesson = source.getLesson();
        if (draftProgram.equals(sourceLesson.getTopic().getProgramGradeSubject().getProgramGrade().getProgram())) {
            return source;
        }
        return homeworkRepository
                .findByLessonIdAndIsDeletedFalse(resolvedLesson.getId())
                .orElseThrow(() -> new NotFoundException(
                        "Homework not found in draft lesson " + resolvedLesson.getId() + ". "
                                + "The draft may have been modified externally."));
    }
}
