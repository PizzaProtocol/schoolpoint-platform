package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectUpdateRequest;
import ru.ildar.schoolpoint.education.domain.model.ProgramGrade;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

/**
 * Командный конвейер {@link ProgramGradeSubject}: разрешение рабочего контекста →
 * валидация → мутация → персистентность → лог.
 * <p>
 * Единственный компонент, который видит все детали выполнения команд:
 * {@link ProgramGradeSubjectValidationService}, {@link ProgramGradeSubjectFactory},
 * {@link ProgramGradeSubjectPersistenceService} и {@link EditableStructureService}.
 * Оркестрационный слой ({@link ProgramGradeSubjectService}) зависит только
 * от этого класса.
 */
@Service
@RequiredArgsConstructor
public class ProgramGradeSubjectCommandService {

    private final EditableStructureService editableStructureService;
    private final ProgramGradeSubjectValidationService programGradeSubjectValidationService;
    private final ProgramGradeSubjectFactory programGradeSubjectFactory;
    private final ProgramGradeSubjectPersistenceService programGradeSubjectPersistenceService;
    private final ProgramGradeSubjectAuditService programGradeSubjectAuditService;

    public ProgramGradeSubject create(ProgramGradeSubjectCreateRequest request, Long userId) {
        ProgramGrade grade = programGradeSubjectValidationService.requireProgramGrade(request.programGradeId());
        editableStructureService.resolveProgram(grade.getProgram(), userId);
        SubjectEntity subject = programGradeSubjectValidationService.requireSubject(request.subjectId());
        programGradeSubjectValidationService.validateCreate(grade, subject);

        try {
            return createInternal(grade, subject, request.sortOrder(), request.active(), userId);
        } catch (DataIntegrityViolationException e) {
            programGradeSubjectAuditService.recordCreateFailed(subject.getName(), userId);
            throw new ConflictException(
                    "Subject '" + subject.getName() + "' is already assigned to program grade "
                            + grade.getId(),
                    "PROGRAM_GRADE_SUBJECT_DUPLICATE");
        }
    }

    public ProgramGradeSubject update(Long id, ProgramGradeSubjectUpdateRequest request, Long userId) {
        ProgramGradeSubject entity = programGradeSubjectPersistenceService.requireNotDeleted(id);
        editableStructureService.resolveProgram(entity.getProgramGrade().getProgram(), userId);

        entity.update(request.sortOrder(), request.active(), userId);

        try {
            return programGradeSubjectPersistenceService.save(entity);
        } catch (DataIntegrityViolationException e) {
            programGradeSubjectAuditService.recordUpdateFailed(entity, userId);
            throw new ConflictException(
                    "Sort order " + entity.getSortOrder() + " is already used within program grade "
                            + entity.getProgramGrade().getId(),
                    "PROGRAM_GRADE_SUBJECT_SORT_ORDER_CONFLICT");
        }
    }

    public ProgramGradeSubject delete(Long id, Long userId) {
        ProgramGradeSubject entity = programGradeSubjectPersistenceService.requireNotDeleted(id);
        editableStructureService.resolveProgram(entity.getProgramGrade().getProgram(), userId);

        programGradeSubjectValidationService.validateDeletable(entity);

        entity.markDeleted(userId);
        return programGradeSubjectPersistenceService.save(entity);
    }

    /**
     * Создаёт {@link ProgramGradeSubject}. Общая точка создания для структуры
     * программы ({@link ProgramStructureService}) и ресурсного CRUD.
     * <p>
     * Не выполняет аудит самого назначения — вызывающий слой аудитирует операцию.
     */
    public ProgramGradeSubject createInternal(ProgramGrade grade, SubjectEntity subject,
                                              Integer sortOrder, Boolean isActive, Long userId) {
        ProgramGradeSubject pgs = programGradeSubjectFactory.create(grade, subject, sortOrder, isActive, userId);
        return programGradeSubjectPersistenceService.save(pgs);
    }
}