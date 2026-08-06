package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

/**
 * Единый guard активности родительского ProgramGradeSubject.
 * <p>
 * Используется TopicService, LessonService и ActivityService для всех
 * мутирующих операций: неактивный или удалённый родитель блокирует
 * изменение контента (409 PROGRAM_GRADE_SUBJECT_INACTIVE).
 */
@Component
@RequiredArgsConstructor
public class ProgramGradeSubjectGuard {

    private final ProgramGradeSubjectRepository programGradeSubjectRepository;

    public ProgramGradeSubject requireActiveProgramGradeSubject(Long subjectId) {
        ProgramGradeSubject pgs = programGradeSubjectRepository.findByIdAndIsDeletedFalse(subjectId)
                .orElseThrow(() -> new NotFoundException("ProgramGradeSubject not found: " + subjectId));
        requireActiveProgramGradeSubject(pgs);
        return pgs;
    }

    public void requireActiveProgramGradeSubject(ProgramGradeSubject pgs) {
        assertChainActive(pgs);
        if (Boolean.FALSE.equals(pgs.getIsActive())) {
            throw new ConflictException(
                    "Cannot modify content when parent subject is inactive",
                    "PROGRAM_GRADE_SUBJECT_INACTIVE");
        }
    }

    private void assertChainActive(ProgramGradeSubject pgs) {
        if (pgs.isDeleted() || pgs.getProgramGrade().isDeleted()
                || pgs.getProgramGrade().getProgram().isDeleted()) {
            throw new NotFoundException("ProgramGradeSubject not found: " + pgs.getId());
        }
    }
}
