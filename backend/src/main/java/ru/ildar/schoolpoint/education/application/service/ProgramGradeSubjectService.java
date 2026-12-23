package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectResponse;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectUpdateRequest;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;

/**
 * Оркестрационный Application Service над {@link ProgramGradeSubject} —
 * предмета, назначенного конкретному классу конкретной образовательной
 * программы.
 * <p>
 * Координирует только выполнение use case'ов и не содержит ни бизнес-
 * алгоритмов, ни технических деталей:
 * <ul>
 *   <li>{@link ProgramGradeSubjectCommandService} — все команды (валидация, мутация, персистентность, лог)</li>
 *   <li>{@link ProgramGradeSubjectQueryService} — построение {@link ProgramGradeSubjectResponse}</li>
 *   <li>{@link ProgramGradeSubjectAuditService} — аудит</li>
 * </ul>
 * <p>
 * Сервис не знает о JPA, не содержит {@code log.info(...)}, не вызывает
 * инфраструктурные helper-классы.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProgramGradeSubjectService {

    private final ProgramGradeSubjectCommandService programGradeSubjectCommandService;
    private final ProgramGradeSubjectQueryService programGradeSubjectQueryService;
    private final ProgramGradeSubjectAuditService programGradeSubjectAuditService;

    public Page<ProgramGradeSubjectResponse> search(
            Long programId,
            Long programGradeId,
            Long gradeLevelId,
            Long subjectId,
            Boolean isActive,
            Pageable pageable,
            Long userId
    ) {
        return programGradeSubjectQueryService.search(
                programId, programGradeId, gradeLevelId, subjectId, isActive, pageable, userId);
    }

    public ProgramGradeSubjectResponse getById(Long id, Long userId) {
        return programGradeSubjectQueryService.getById(id, userId);
    }

    @Transactional
    public ProgramGradeSubjectResponse create(ProgramGradeSubjectCreateRequest request, Long userId) {
        ProgramGradeSubject created = programGradeSubjectCommandService.create(request, userId);
        programGradeSubjectAuditService.recordCreated(created, userId);
        return programGradeSubjectQueryService.toResponse(created, userId);
    }

    @Transactional
    public ProgramGradeSubjectResponse update(Long id, ProgramGradeSubjectUpdateRequest request, Long userId) {
        ProgramGradeSubject updated = programGradeSubjectCommandService.update(id, request, userId);
        programGradeSubjectAuditService.recordUpdated(updated, userId);
        return programGradeSubjectQueryService.toResponse(updated, userId);
    }

    @Transactional
    public void delete(Long id, Long userId) {
        ProgramGradeSubject deleted = programGradeSubjectCommandService.delete(id, userId);
        programGradeSubjectAuditService.recordDeleted(deleted, userId);
    }
}