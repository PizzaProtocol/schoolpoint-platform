package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.ConflictException;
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

import java.util.List;

/**
 * Доменный сервис удаления программ (Copy-on-Write, ADR-014).
 * <p>
 * Удаление определяется <b>статусом</b> программы, а не наличием дочерних сущностей:
 * <ul>
 *   <li><b>DRAFT</b> — разрешено полное каскадное удаление иерархии</li>
 *   <li><b>ARCHIVED</b> — разрешено полное каскадное удаление иерархии</li>
 *   <li><b>PUBLISHED</b> — запрещено, {@code 409 PROGRAM_DELETE_PUBLISHED_FORBIDDEN}</li>
 * </ul>
 * <p>
 * Каскадное удаление выполняется в рамках одной транзакции и гарантированно
 * удаляет всю иерархию
 * {@code Program → ProgramGrade → ProgramGradeSubject → Topic → Lesson → Activity},
 * не оставляя осиротевших записей. Перед удалением обнуляются ссылки lineage
 * ({@code copied_from_program_id}) на удаляемую программу.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ProgramDeletionService {

    public static final String PROGRAM_DELETE_PUBLISHED_FORBIDDEN = "PROGRAM_DELETE_PUBLISHED_FORBIDDEN";

    private final EducationProgramRepository programRepository;
    private final ProgramGradeRepository programGradeRepository;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final EducationTopicRepository topicRepository;
    private final EducationLessonRepository lessonRepository;
    private final EducationActivityRepository activityRepository;

    /**
     * Удаляет программу согласно её статусу.
     *
     * @throws ConflictException с кодом {@link #PROGRAM_DELETE_PUBLISHED_FORBIDDEN},
     *                           если программа опубликована
     */
    @Transactional
    public void delete(Program program) {
        if (program.isPublished()) {
            throw new ConflictException(
                    "Published programs cannot be deleted. Archive the program or create a draft.",
                    PROGRAM_DELETE_PUBLISHED_FORBIDDEN);
        }
        cascadeDelete(program);
    }

    private void cascadeDelete(Program program) {
        Long programId = program.getId();

        List<Long> gradeIds = programGradeRepository.findByProgramId(programId).stream()
                .map(ProgramGrade::getId)
                .toList();
        List<Long> subjectIds = gradeIds.isEmpty() ? List.of()
                : programGradeSubjectRepository.findByProgramGradeIdIn(gradeIds).stream()
                        .map(ProgramGradeSubject::getId)
                        .toList();
        List<Long> topicIds = subjectIds.isEmpty() ? List.of()
                : topicRepository.findByProgramGradeSubjectIdIn(subjectIds).stream()
                        .map(Topic::getId)
                        .toList();
        List<Long> lessonIds = topicIds.isEmpty() ? List.of()
                : lessonRepository.findByTopicIdIn(topicIds).stream()
                        .map(Lesson::getId)
                        .toList();

        if (!lessonIds.isEmpty()) {
            activityRepository.deleteByLessonIdIn(lessonIds);
        }
        if (!topicIds.isEmpty()) {
            lessonRepository.deleteByTopicIdIn(topicIds);
        }
        if (!subjectIds.isEmpty()) {
            topicRepository.deleteByProgramGradeSubjectIdIn(subjectIds);
        }
        if (!gradeIds.isEmpty()) {
            programGradeSubjectRepository.deleteByProgramGradeIdIn(gradeIds);
            programGradeRepository.deleteAllByProgramId(programId);
        }

        programRepository.clearCopiedFromReferences(programId);
        programRepository.hardDeleteById(programId);

        log.info("PROGRAM_CASCADE_DELETED id={} grades={} subjects={} topics={} lessons={}",
                programId, gradeIds.size(), subjectIds.size(), topicIds.size(), lessonIds.size());
    }
}
