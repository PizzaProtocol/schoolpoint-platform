package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.ProgramGradeSubjectResponse;
import ru.ildar.schoolpoint.education.application.mapper.ProgramGradeSubjectMapper;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

/**
 * Единственное место построения {@link ProgramGradeSubjectResponse} (CQRS: read side).
 * <p>
 * Отвечает только за чтение назначений «класс × предмет». Командные сервисы
 * не знают деталей построения DTO и не работают с репозиторием напрямую.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProgramGradeSubjectQueryService {

    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final ProgramGradeSubjectMapper programGradeSubjectMapper;
    private final ProgramGradeSubjectAggregateService programGradeSubjectAggregateService;

    public Page<ProgramGradeSubjectResponse> search(
            Long programId,
            Long programGradeId,
            Long gradeLevelId,
            Long subjectId,
            Boolean isActive,
            Pageable pageable,
            Long userId
    ) {
        Page<ProgramGradeSubjectResponse> page = programGradeSubjectRepository
                .search(programId, programGradeId, gradeLevelId, subjectId, isActive, pageable)
                .map(programGradeSubjectMapper::toResponse);
        return programGradeSubjectAggregateService.enrichPage(page, userId);
    }

    public ProgramGradeSubjectResponse getById(Long id, Long userId) {
        return toResponse(requireNotDeleted(id), userId);
    }

    public ProgramGradeSubjectResponse toResponse(ProgramGradeSubject pgs, Long userId) {
        ProgramGradeSubjectResponse response = programGradeSubjectMapper.toResponse(pgs);
        return programGradeSubjectAggregateService.enrich(response, userId);
    }

    private ProgramGradeSubject requireNotDeleted(Long id) {
        return programGradeSubjectRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("ProgramGradeSubject not found: " + id));
    }
}
