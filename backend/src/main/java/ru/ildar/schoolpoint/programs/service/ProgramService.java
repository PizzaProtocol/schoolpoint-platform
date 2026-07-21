package ru.ildar.schoolpoint.programs.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.programs.dto.ProgramPatchRequest;
import ru.ildar.schoolpoint.programs.dto.ProgramRequest;
import ru.ildar.schoolpoint.programs.dto.ProgramResponse;
import ru.ildar.schoolpoint.programs.entity.ProgramEntity;
import ru.ildar.schoolpoint.programs.repository.ProgramRepository;

@Service
@RequiredArgsConstructor
@Slf4j
public class ProgramService {

    private final ProgramRepository programRepository;
    private final Audit audit;

    @Transactional(readOnly = true)
    public ProgramResponse findById(Long id) {
        ProgramEntity entity = programRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Program not found: " + id));
        return toResponse(entity);
    }

    @Transactional(readOnly = true)
    public Page<ProgramResponse> findAll(Pageable pageable) {
        Page<ProgramResponse> result = programRepository.findAll(pageable)
                .map(this::toResponse);
        log.debug("findAll(pageable) returned {} programs (page {}/{})",
                result.getNumberOfElements(), result.getNumber(), result.getTotalPages());
        return result;
    }

    @Transactional
    public ProgramResponse create(ProgramRequest request, CurrentUser currentUser) {
        validateNoDuplicateName(request.name());

        int sortOrder = request.sortOrder() != null ? request.sortOrder() : determineNextSortOrder();

        ProgramEntity entity = new ProgramEntity(request.name(), sortOrder);
        entity.updateCode(request.code());
        entity.updateDescription(request.description());
        entity.markCreatedBy(currentUser.username());
        entity.markUpdatedBy(currentUser.username());

        ProgramEntity saved = programRepository.save(entity);

        audit.record()
            .custom(AuditEventType.PROGRAM_CREATED, "PROGRAM", saved.getId().toString(), saved.getName(),
                    ContentDetails.created("PROGRAM", saved.getId().toString(), saved.getName()))
            .commit();

        log.info("Program created: id={}, name={}", saved.getId(), saved.getName());

        return toResponse(saved);
    }

    @Transactional
    public ProgramResponse update(Long id, ProgramRequest request, CurrentUser currentUser) {
        ProgramEntity entity = programRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Program not found: " + id));

        if (!entity.getName().equals(request.name())) {
            validateNoDuplicateName(request.name());
        }

        entity.rename(request.name());
        entity.updateCode(request.code());
        entity.updateDescription(request.description());
        if (request.sortOrder() != null) {
            entity.reorder(request.sortOrder());
        }
        entity.markUpdatedBy(currentUser.username());

        ProgramEntity saved = programRepository.save(entity);

        audit.record()
            .custom(AuditEventType.PROGRAM_UPDATED, "PROGRAM", saved.getId().toString(), saved.getName(),
                    ContentDetails.updated("PROGRAM", saved.getId().toString(), saved.getName()))
            .commit();

        log.info("Program updated: id={}, name={}", saved.getId(), saved.getName());

        return toResponse(saved);
    }

    @Transactional
    public ProgramResponse patch(Long id, ProgramPatchRequest request, CurrentUser currentUser) {
        ProgramEntity entity = programRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Program not found: " + id));

        if (request.name() != null) {
            if (!entity.getName().equals(request.name())) {
                validateNoDuplicateName(request.name());
            }
            entity.rename(request.name());
        }

        if (request.code() != null) {
            entity.updateCode(request.code());
        }

        if (request.description() != null) {
            entity.updateDescription(request.description());
        }

        if (request.sortOrder() != null) {
            entity.reorder(request.sortOrder());
        }

        entity.markUpdatedBy(currentUser.username());

        ProgramEntity saved = programRepository.save(entity);

        audit.record()
            .custom(AuditEventType.PROGRAM_UPDATED, "PROGRAM", saved.getId().toString(), saved.getName(),
                    ContentDetails.updated("PROGRAM", saved.getId().toString(), saved.getName()))
            .commit();

        log.info("Program patched: id={}", saved.getId());

        return toResponse(saved);
    }

    @Transactional
    public void delete(Long id, CurrentUser currentUser) {
        ProgramEntity entity = programRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Program not found: " + id));

        programRepository.deleteById(id);

        audit.record()
            .custom(AuditEventType.PROGRAM_DELETED, "PROGRAM", id.toString(), entity.getName(),
                    ContentDetails.deleted("PROGRAM", id.toString(), entity.getName()))
            .commit();

        log.info("Program deleted: id={}, name={}", id, entity.getName());
    }

    private void validateNoDuplicateName(String name) {
        if (programRepository.existsByName(name)) {
            throw new BusinessException("A program with name '" + name + "' already exists");
        }
    }

    private int determineNextSortOrder() {
        return (int) programRepository.count();
    }

    private ProgramResponse toResponse(ProgramEntity entity) {
        return new ProgramResponse(
                entity.getId(),
                entity.getName(),
                entity.getCode(),
                entity.getDescription(),
                entity.getSortOrder(),
                entity.isActive(),
                entity.getCreatedBy(),
                entity.getUpdatedBy(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }
}
