package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.assessment.domain.AssessmentQuestionRepository;
import ru.ildar.schoolpoint.assessment.domain.QuestionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionOptionEntity;
import ru.ildar.schoolpoint.assessment.domain.QuestionVersionEntity;
import ru.ildar.schoolpoint.education.domain.model.Activity;
import ru.ildar.schoolpoint.education.domain.model.Exercise;
import ru.ildar.schoolpoint.education.domain.model.Lesson;
import ru.ildar.schoolpoint.education.domain.model.Program;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.domain.model.Topic;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationActivityRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationLessonRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.application.port.out.ExercisePersistencePort;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;

import java.util.ArrayList;
import java.util.List;

/**
 * Фабрика рабочих копий (Draft) программ — единственное место создания
 * новой редакции агрегата {@link Program} из опубликованной версии
 * (ADR-014, Copy-on-Write).
 * <p>
 * Рекурсивно копирует полную структуру
 * {@code Program → ProgramGrade → ProgramGradeSubject → Topic → Lesson → Activity}:
 * все сущности получают новые ID, FK перестраиваются на новые родителей.
 * <p>
 * Копируется только <b>Definition Data</b> (метаданные, названия, описания,
 * sortOrder, visibility). <b>Operational Data</b> (id, createdAt/updatedAt,
 * createdBy/updatedBy, аудит, версии, publicationDate, статистика,
 * снапшоты) не переносится: черновик стартует с currentVersion=1,
 * publishedVersion=null, статусы сбрасываются.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ProgramDraftFactory {

    private final EducationProgramRepository programRepository;
    private final ProgramGradeRepository programGradeRepository;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final EducationTopicRepository topicRepository;
    private final EducationLessonRepository lessonRepository;
    private final EducationActivityRepository activityRepository;
    private final AssessmentQuestionRepository questionRepository;
    private final ExercisePersistencePort exerciseRepository;
    private final SchoolContext schoolContext;

    @Transactional
    public Program createDraft(Program source, Long userId) {
        Program draft = Program.draftCopyOf(source, userId);
        Program savedProgram = programRepository.save(draft);

        List<ProgramGrade> grades = programGradeRepository
                .findByProgramIdAndIsDeletedFalseOrderBySortOrderAsc(source.getId());
        List<ProgramGrade> savedGrades = new ArrayList<>(grades.size());
        for (ProgramGrade grade : grades) {
            savedGrades.add(programGradeRepository.save(
                    new ProgramGrade(savedProgram, grade.getGradeLevel(), grade.getSortOrder(), userId)));
        }

        int savedSubjectsCount = 0;
        for (int i = 0; i < grades.size(); i++) {
            ProgramGrade sourceGrade = grades.get(i);
            ProgramGrade targetGrade = savedGrades.get(i);
            List<ProgramGradeSubject> sourceSubjects = programGradeSubjectRepository
                    .findByProgramGradeIdAndIsDeletedFalseOrderBySortOrderAsc(sourceGrade.getId());
            for (ProgramGradeSubject subject : sourceSubjects) {
                ProgramGradeSubject savedSubject = programGradeSubjectRepository.save(new ProgramGradeSubject(
                        targetGrade, subject.getSubject(), subject.getSortOrder(), subject.getIsActive(), userId));
                savedSubjectsCount++;
                copyTopics(savedSubject, subject, userId);
            }
        }

        log.info("Program draft created: id={} copiedFromProgramId={} grades={} subjects={} userId={}",
                savedProgram.getId(), savedProgram.getCopiedFromProgramId(), savedGrades.size(),
                savedSubjectsCount, userId);
        return savedProgram;
    }

    /**
     * Копирует темы исходного предмета в черновик.
     * <p>
     * {@code code} темы <b>намеренно сохраняется</b> (не генерируется заново):
     * черновая копия — это следующая версия той же логической темы (ADR-014
     * Copy-on-Write), а не самостоятельная сущность. При публикации черновика
     * предыдущая опубликованная версия программы архивируется, поэтому код
     * остаётся стабильным идентификатором темы во всей цепочке версий.
     */
    private void copyTopics(ProgramGradeSubject targetSubject, ProgramGradeSubject sourceSubject, Long userId) {
        List<Topic> sourceTopics = topicRepository
                .findByProgramGradeSubjectIdAndIsDeletedFalseOrderBySortOrderAsc(sourceSubject.getId());
        for (Topic topic : sourceTopics) {
            Topic savedTopic = topicRepository.save(new Topic(
                    targetSubject, topic.getCode(), topic.getTitle(), topic.getDescription(),
                    topic.getSortOrder(), topic.getEstimatedHours(), topic.getTargetLessonsCount(), topic.getVisibilityScope(), userId));
            copyLessons(savedTopic, topic, userId);
        }
    }

    private void copyLessons(Topic targetTopic, Topic sourceTopic, Long userId) {
        List<Lesson> sourceLessons = lessonRepository
                .findByTopicIdAndIsDeletedFalseOrderBySortOrderAsc(sourceTopic.getId());
        for (Lesson lesson : sourceLessons) {
            Lesson savedLesson = lessonRepository.save(lesson.copyTo(targetTopic, userId));
            copyActivities(savedLesson, lesson, userId);
        }
    }

    private void copyActivities(Lesson targetLesson, Lesson sourceLesson, Long userId) {
        List<Activity> sourceActivities = activityRepository
                .findByLessonIdAndIsDeletedFalseOrderBySortOrderAsc(sourceLesson.getId());
        for (Activity activity : sourceActivities) {
            Activity savedActivity = new Activity(
                    targetLesson, activity.getCode(), activity.getTitle(), activity.getDescription(),
                    activity.getActivityType(), activity.getSortOrder(), userId);
            savedActivity.setDifficulty(activity.getDifficulty());
            savedActivity.setBasePoints(activity.getBasePoints());
            savedActivity.setQuizId(activity.getQuizId());
            savedActivity.setMediaId(activity.getMediaId());
            activityRepository.save(savedActivity);

            copyQuestions(savedActivity, activity, userId);
        }
    }

    private void copyQuestions(Activity targetActivity, Activity sourceActivity, Long userId) {
        Long sourceExerciseId = sourceActivity.getExerciseId();
        if (sourceExerciseId == null) {
            return;
        }

        List<QuestionEntity> sourceQuestions = questionRepository
                .findByExerciseIdAndIsDeletedFalse(sourceExerciseId);
        Long schoolId = schoolContext.getCurrent()
                .map(SchoolContextData::id)
                .orElse(null);
        for (QuestionEntity sourceQuestion : sourceQuestions) {
            QuestionEntity copiedQuestion = new QuestionEntity(userId);
            Exercise targetExercise = exerciseRepository.findByIdAndSchoolId(targetActivity.getExerciseId(), schoolId)
                    .orElse(null);
            if (targetExercise != null) {
                copiedQuestion.changeExercise(targetExercise);
            }

            for (QuestionVersionEntity sourceVersion : sourceQuestion.getVersions()) {
                QuestionVersionEntity copiedVersion = copiedQuestion.addNewVersion(
                        sourceVersion.getTitle(),
                        sourceVersion.getQuestionText(),
                        sourceVersion.getExplanation(),
                        sourceVersion.getQuestionType(),
                        sourceVersion.getDifficultyLevel(),
                        sourceVersion.getPoints(),
                        sourceVersion.getXpReward(),
                        sourceVersion.getSubjectId(),
                        sourceVersion.getTopicId(),
                        sourceVersion.getChapterId(),
                        sourceVersion.getContentScope());

                if (sourceVersion.getContentJson() != null) {
                    copiedVersion.applyContentJson(sourceVersion.getContentJson());
                }

                for (QuestionOptionEntity sourceOption : sourceVersion.getOptions()) {
                    copiedVersion.addOption(sourceOption.getText(), sourceOption.isCorrect(), sourceOption.getOrderNumber());
                }

                copiedVersion.replaceTags(sourceVersion.getTags());
            }

            QuestionEntity savedQuestion = questionRepository.save(copiedQuestion);

            for (QuestionVersionEntity sourceVersion : sourceQuestion.getVersions()) {
                if (sourceVersion.getStatus() == ru.ildar.schoolpoint.assessment.domain.QuestionStatus.PUBLISHED) {
                    savedQuestion.getVersions().stream()
                            .filter(v -> v.getVersionNumber() == sourceVersion.getVersionNumber())
                            .findFirst()
                            .ifPresent(QuestionVersionEntity::publish);
                }
            }

            if (sourceQuestion.getCurrentVersionNumber() != null) {
                savedQuestion.publish(
                        sourceQuestion.getCurrentVersionNumber(),
                        java.util.UUID.randomUUID(),
                        userId);
            }
        }
    }
}
