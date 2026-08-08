package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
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
                    topic.getSortOrder(), topic.getEstimatedHours(), topic.getVisibilityScope(), userId));
            copyLessons(savedTopic, topic, userId);
        }
    }

    private void copyLessons(Topic targetTopic, Topic sourceTopic, Long userId) {
        List<Lesson> sourceLessons = lessonRepository
                .findByTopicIdAndIsDeletedFalseOrderBySortOrderAsc(sourceTopic.getId());
        for (Lesson lesson : sourceLessons) {
            Lesson savedLesson = lessonRepository.save(new Lesson(
                    targetTopic, lesson.getCode(), lesson.getTitle(), lesson.getDescription(),
                    lesson.getEstimatedMinutes(), lesson.getSortOrder(), userId));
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
            savedActivity.setQuizId(activity.getQuizId());
            savedActivity.setMediaId(activity.getMediaId());
            activityRepository.save(savedActivity);
        }
    }
}
