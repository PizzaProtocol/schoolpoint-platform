package ru.ildar.schoolpoint.programs.curriculum.service;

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
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumPatchRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumResponse;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumEntity;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumGradeEntity;
import ru.ildar.schoolpoint.programs.curriculum.repository.CurriculumGradeRepository;
import ru.ildar.schoolpoint.programs.curriculum.repository.CurriculumGradeSubjectRepository;
import ru.ildar.schoolpoint.programs.curriculum.repository.ProgramCurriculumRepository;
import ru.ildar.schoolpoint.programs.entity.ProgramEntity;
import ru.ildar.schoolpoint.programs.repository.ProgramRepository;

import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class ProgramCurriculumService {

    private final ProgramCurriculumRepository programCurriculumRepository;
    private final ProgramRepository programRepository;
    private final GradeLevelRepository gradeLevelRepository;
    private final CurriculumGradeRepository curriculumGradeRepository;
    private final CurriculumGradeSubjectRepository curriculumGradeSubjectRepository;
    private final Audit audit;

    @Transactional(readOnly = true)
    public CurriculumResponse findById(Long id) {
        CurriculumEntity entity = programCurriculumRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Curriculum not found: " + id));
        return toResponse(entity);
    }

    @Transactional(readOnly = true)
    public Page<CurriculumResponse> findAll(Pageable pageable) {
        return programCurriculumRepository.findAll(pageable)
                .map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public List<CurriculumResponse> findByProgramId(Long programId) {
        return programCurriculumRepository.findByProgramIdOrderBySortOrderAsc(programId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public CurriculumResponse create(Long programId, CurriculumRequest request, CurrentUser currentUser) {
        ProgramEntity program = programRepository.findById(programId)
                .orElseThrow(() -> new NotFoundException("Program not found: " + programId));

        if (request.code() != null && !request.code().isBlank()) {
            validateNoDuplicateCode(programId, request.code());
        }
        validateNoDuplicateName(programId, request.name());

        int sortOrder = request.sortOrder() != null ? request.sortOrder() : determineNextSortOrder(programId);

        CurriculumEntity entity = new CurriculumEntity(program, request.name(), sortOrder);
        entity.updateCode(request.code());
        entity.updateDescription(request.description());
        entity.markCreatedBy(currentUser.username());
        entity.markUpdatedBy(currentUser.username());

        CurriculumEntity saved = programCurriculumRepository.save(entity);

        List<GradeLevelEntity> activeGrades = gradeLevelRepository.findAllByActiveTrueOrderByLevelAsc();
        List<CurriculumGradeEntity> defaultGrades = new ArrayList<>();
        for (int i = 0; i < activeGrades.size(); i++) {
            defaultGrades.add(new CurriculumGradeEntity(saved, activeGrades.get(i), i));
        }
        if (!defaultGrades.isEmpty()) {
            curriculumGradeRepository.saveAll(defaultGrades);
        }

        audit.record()
            .custom(AuditEventType.CURRICULUM_CREATED, "CURRICULUM", saved.getId().toString(), saved.getName(),
                    ContentDetails.created("CURRICULUM", saved.getId().toString(), saved.getName()))
            .commit();

        log.info("Curriculum created: id={}, name={}, programId={}",
                saved.getId(), saved.getName(), programId);

        return toResponse(saved);
    }

    @Transactional
    public CurriculumResponse update(Long id, CurriculumRequest request, CurrentUser currentUser) {
        CurriculumEntity entity = programCurriculumRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Curriculum not found: " + id));

        Long programId = entity.getProgram().getId();

        if (!entity.getName().equals(request.name())) {
            validateNoDuplicateName(programId, request.name());
        }

        if (request.code() != null && !request.code().isBlank()
                && (entity.getCode() == null || !entity.getCode().equals(request.code()))) {
            validateNoDuplicateCode(programId, request.code());
        }

        entity.rename(request.name());
        entity.updateCode(request.code());
        entity.updateDescription(request.description());
        if (request.sortOrder() != null) {
            entity.reorder(request.sortOrder());
        }
        entity.markUpdatedBy(currentUser.username());

        CurriculumEntity saved = programCurriculumRepository.save(entity);

        audit.record()
            .custom(AuditEventType.CURRICULUM_UPDATED, "CURRICULUM", saved.getId().toString(), saved.getName(),
                    ContentDetails.updated("CURRICULUM", saved.getId().toString(), saved.getName()))
            .commit();

        log.info("Curriculum updated: id={}, name={}", saved.getId(), saved.getName());

        return toResponse(saved);
    }

    @Transactional
    public CurriculumResponse patch(Long id, CurriculumPatchRequest request, CurrentUser currentUser) {
        CurriculumEntity entity = programCurriculumRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Curriculum not found: " + id));

        if (request.name() != null) {
            if (!entity.getName().equals(request.name())) {
                validateNoDuplicateName(entity.getProgram().getId(), request.name());
            }
            entity.rename(request.name());
        }

        if (request.code() != null) {
            if (entity.getCode() == null || !entity.getCode().equals(request.code())) {
                validateNoDuplicateCode(entity.getProgram().getId(), request.code());
            }
            entity.updateCode(request.code());
        }

        if (request.description() != null) {
            entity.updateDescription(request.description());
        }

        if (request.sortOrder() != null) {
            entity.reorder(request.sortOrder());
        }

        entity.markUpdatedBy(currentUser.username());

        CurriculumEntity saved = programCurriculumRepository.save(entity);

        audit.record()
            .custom(AuditEventType.CURRICULUM_UPDATED, "CURRICULUM", saved.getId().toString(), saved.getName(),
                    ContentDetails.updated("CURRICULUM", saved.getId().toString(), saved.getName()))
            .commit();

        log.info("Curriculum patched: id={}", saved.getId());

        return toResponse(saved);
    }

    @Transactional
    public void delete(Long id, CurrentUser currentUser) {
        CurriculumEntity entity = programCurriculumRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Curriculum not found: " + id));

        curriculumGradeSubjectRepository.deleteByCurriculumId(id);
        curriculumGradeRepository.deleteByCurriculumId(id);
        programCurriculumRepository.deleteById(id);

        audit.record()
            .custom(AuditEventType.CURRICULUM_DELETED, "CURRICULUM", id.toString(), entity.getName(),
                    ContentDetails.deleted("CURRICULUM", id.toString(), entity.getName()))
            .commit();

        log.info("Curriculum deleted: id={}, name={}", id, entity.getName());
    }

    @Transactional
    public CurriculumResponse archive(Long id, CurrentUser currentUser) {
        CurriculumEntity entity = programCurriculumRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Curriculum not found: " + id));

        if (!entity.isActive()) {
            throw new BusinessException("Curriculum is already archived");
        }

        entity.deactivate();
        entity.markUpdatedBy(currentUser.username());
        CurriculumEntity saved = programCurriculumRepository.save(entity);

        audit.record()
            .custom(AuditEventType.CURRICULUM_ARCHIVED, "CURRICULUM", saved.getId().toString(), saved.getName(),
                    ContentDetails.archived("CURRICULUM", saved.getId().toString(), saved.getName()))
            .commit();

        return toResponse(saved);
    }

    @Transactional
    public CurriculumResponse restore(Long id, CurrentUser currentUser) {
        CurriculumEntity entity = programCurriculumRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Curriculum not found: " + id));

        if (entity.isActive()) {
            throw new BusinessException("Curriculum is already active");
        }

        entity.activate();
        entity.markUpdatedBy(currentUser.username());
        CurriculumEntity saved = programCurriculumRepository.save(entity);

        audit.record()
            .custom(AuditEventType.CURRICULUM_RESTORED, "CURRICULUM", saved.getId().toString(), saved.getName(),
                    ContentDetails.restored("CURRICULUM", saved.getId().toString(), saved.getName()))
            .commit();

        return toResponse(saved);
    }

    private void validateNoDuplicateCode(Long programId, String code) {
        if (programCurriculumRepository.existsByProgramIdAndCode(programId, code)) {
            throw new BusinessException("A curriculum with code '" + code
                    + "' already exists for this program");
        }
    }

    private void validateNoDuplicateName(Long programId, String name) {
        if (programCurriculumRepository.existsByProgramIdAndName(programId, name)) {
            throw new BusinessException("A curriculum with name '" + name
                    + "' already exists for this program");
        }
    }

    private int determineNextSortOrder(Long programId) {
        return programCurriculumRepository.findMaxSortOrderByProgramId(programId)
                .map(max -> max + 1)
                .orElse(0);
    }

    private CurriculumResponse toResponse(CurriculumEntity entity) {
        return new CurriculumResponse(
                entity.getId(),
                entity.getProgram().getId(),
                entity.getProgram().getName(),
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
