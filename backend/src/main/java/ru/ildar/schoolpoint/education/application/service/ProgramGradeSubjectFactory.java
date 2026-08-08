package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

/**
 * Фабрика создания {@link ProgramGradeSubject} — назначения «класс × предмет».
 */
@Service
@RequiredArgsConstructor
public class ProgramGradeSubjectFactory {

    private final ProgramGradeSubjectRepository programGradeSubjectRepository;

    /**
     * Создаёт {@link ProgramGradeSubject}. Если sortOrder не передан —
     * подбирает следующий по порядку в рамках ProgramGrade.
     */
    public ProgramGradeSubject create(ProgramGrade grade, SubjectEntity subject,
                                      Integer sortOrder, Boolean isActive, Long userId) {
        int nextSortOrder = sortOrder != null
                ? sortOrder
                : programGradeSubjectRepository.maxSortOrderByProgramGradeId(grade.getId()) + 1;
        return new ProgramGradeSubject(
                grade, subject, nextSortOrder, isActive != null ? isActive : true, userId);
    }
}