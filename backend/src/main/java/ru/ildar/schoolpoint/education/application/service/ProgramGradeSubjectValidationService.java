package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;

/**
 * Бизнес-правила агрегата {@link ProgramGradeSubject}.
 *
 * <p>Инкапсулирует проверки-инварианты (существование родителя, уникальность
 * назначения «класс × предмет», отсутствие содержания при удалении).
 * Командные сервисы не знают деталей проверок.
 */
@Service
@RequiredArgsConstructor
public class ProgramGradeSubjectValidationService {

    private final ProgramGradeRepository programGradeRepository;
    private final SubjectRepository subjectRepository;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final EducationTopicRepository topicRepository;

    /**
     * Загружает ProgramGrade или бросает 404.
     */
    public ProgramGrade requireProgramGrade(Long id) {
        return programGradeRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("ProgramGrade not found: " + id));
    }

    /**
     * Загружает SubjectEntity или бросает 404.
     */
    public SubjectEntity requireSubject(Long id) {
        return subjectRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject not found: " + id));
    }

    /**
     * Проверяет, что предмет ещё не назначен данному классу программы.
     */
    public void validateCreate(ProgramGrade grade, SubjectEntity subject) {
        if (programGradeSubjectRepository
                .existsByProgramGradeIdAndSubjectIdAndIsDeletedFalse(grade.getId(), subject.getId())) {
            throw new ConflictException(
                    "Subject '" + subject.getName() + "' is already assigned to program grade "
                            + grade.getId(),
                    "PROGRAM_GRADE_SUBJECT_DUPLICATE");
        }
    }

    /**
     * Проверяет, что предмет класса можно удалить (отсутствуют темы с содержанием).
     */
    public void validateDeletable(ProgramGradeSubject pgs) {
        if (topicRepository.existsByProgramGradeSubjectIdAndIsDeletedFalse(pgs.getId())) {
            throw new ResourceHasActiveChildrenException(
                    "ProgramGradeSubject", "Topic",
                    "Cannot delete subject: it has topics with content. Delete the topics first.");
        }
    }
}