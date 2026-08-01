package ru.ildar.schoolpoint.dictionary.gradelevel.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.code.CodeGenerator;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.convention.GradeLevelCodeConvention;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelCreateRequest;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelDetailResponse;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelResponse;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelUpdateRequest;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.mapper.GradeLevelMapper;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

import java.sql.SQLException;

import static ru.ildar.schoolpoint.audit.model.AuditEventType.GRADE_LEVEL_CREATED;
import static ru.ildar.schoolpoint.audit.model.AuditEventType.GRADE_LEVEL_CREATE_FAILED;
import static ru.ildar.schoolpoint.audit.model.AuditEventType.GRADE_LEVEL_DELETED;
import static ru.ildar.schoolpoint.audit.model.AuditEventType.GRADE_LEVEL_DELETE_FAILED;
import static ru.ildar.schoolpoint.audit.model.AuditEventType.GRADE_LEVEL_UPDATED;
import static ru.ildar.schoolpoint.audit.model.AuditEventType.GRADE_LEVEL_UPDATE_FAILED;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class GradeLevelService {

    private static final String RESOURCE_TYPE = "GRADE_LEVEL";
    private static final int MAX_RETRIES = 3;

    private final GradeLevelRepository repository;
    private final GradeLevelMapper mapper;
    private final EducationSystemRepository educationSystemRepository;
    private final ProgramGradeRepository programGradeRepository;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final Audit audit;
    private final CodeGenerator codeGenerator;
    private final GradeLevelCodeConvention gradeLevelCodeConvention;

    public Page<GradeLevelResponse> search(Long educationSystemId, String name, Boolean isActive, Pageable pageable) {
        return repository.search(educationSystemId, name, isActive, pageable)
                .map(mapper::toResponse);
    }

    public GradeLevelResponse getById(Long id) {
        return mapper.toResponse(findNotDeleted(id));
    }

    public GradeLevelDetailResponse getDetail(Long id) {
        GradeLevelEntity entity = findNotDeleted(id);
        GradeLevelResponse response = mapper.toResponse(entity);
        int programCount = programGradeRepository.countByGradeLevelIdAndIsDeletedFalse(id);
        int subjectCount = programGradeSubjectRepository.countDistinctSubjectsByGradeLevelId(id);
        return new GradeLevelDetailResponse(
                response, programCount, subjectCount,
                programCount == 0,
                entity.getCreatedBy(), entity.getUpdatedBy()
        );
    }

    @Transactional
    public GradeLevelResponse create(GradeLevelCreateRequest request, Long userId) {
        EducationSystemEntity educationSystem = findEducationSystem(request.educationSystemId());

        for (int attempt = 1; attempt <= MAX_RETRIES; attempt++) {
            try {
                return tryCreate(request, userId, educationSystem);
            } catch (DataIntegrityViolationException e) {
                if (isCodeUniqueViolation(e)) {
                    if (attempt < MAX_RETRIES) {
                        log.warn("Retrying grade level creation due to unique constraint violation " +
                                        "(attempt {}/{}): name={}",
                                attempt, MAX_RETRIES, request.name());
                    } else {
                        log.error("Failed to create grade level after {} retries: name={}",
                                MAX_RETRIES, request.name(), e);
                        recordAuditFailed(request, userId);
                        throw e;
                    }
                } else {
                    throw e;
                }
            } catch (Exception e) {
                recordAuditFailed(request, userId);
                throw e;
            }
        }

        throw new IllegalStateException(
                "Unreachable: retry loop must either return a result or throw an exception");
    }

    private GradeLevelResponse tryCreate(GradeLevelCreateRequest request, Long userId,
                                         EducationSystemEntity educationSystem) {
        String code = codeGenerator.generate(
                request.name(),
                c -> repository.existsByCodeAndEducationSystemIdAndIsDeletedFalse(c, request.educationSystemId()),
                gradeLevelCodeConvention);

        Integer sortOrder = request.sortOrder() != null
                ? request.sortOrder()
                : resolveNextSortOrder(educationSystem.getId());

        GradeLevelEntity entity = new GradeLevelEntity(
                code, request.name(), request.description(),
                educationSystem, sortOrder, userId);

        GradeLevelEntity saved = repository.save(entity);

        audit.record()
                .custom(GRADE_LEVEL_CREATED, RESOURCE_TYPE,
                        saved.getId().toString(), saved.getName(),
                        ContentDetails.created(RESOURCE_TYPE, saved.getId().toString(), saved.getName()))
                .by(userId, null, null, null)
                .commit();

        log.info("Created grade level: id={} code={} system={}", saved.getId(), saved.getCode(),
                saved.getEducationSystem().getCode());
        log.debug("Generated grade level code: {}", code);

        return mapper.toResponse(saved);
    }

    private void recordAuditFailed(GradeLevelCreateRequest request, Long userId) {
        audit.record()
                .custom(GRADE_LEVEL_CREATE_FAILED, RESOURCE_TYPE,
                        null, request.name(),
                        ContentDetails.of(RESOURCE_TYPE, null, request.name(), "CREATE_FAILED"))
                .by(userId, null, null, null)
                .commit();
    }

    private EducationSystemEntity findEducationSystem(Long id) {
        return educationSystemRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("EducationSystem not found: " + id));
    }

    /*
     * Detects whether the exception is a unique constraint violation for the
     * grade level code index (uq_grade_level_code_system).
     *
     * Uses two complementary strategies established in the project:
     * - SQLState "23505" (unique_violation) from the root SQLException,
     *   consistent with UserCreator.isUniqueConstraintViolation
     * - Constraint name matching via Hibernate ConstraintViolationException,
     *   consistent with DelegationRuleService.isDuplicateRuleViolation
     */
    private static boolean isCodeUniqueViolation(DataIntegrityViolationException e) {
        Throwable cause = e;
        while (cause != null) {
            if (cause instanceof SQLException sqlException
                    && "23505".equals(sqlException.getSQLState())) {
                return true;
            }
            if (cause instanceof ConstraintViolationException cve
                    && "uq_grade_level_code_system".equals(cve.getConstraintName())) {
                return true;
            }
            cause = cause.getCause();
        }
        return false;
    }

    @Transactional
    public GradeLevelResponse update(Long id, GradeLevelUpdateRequest request, Long userId) {
        GradeLevelEntity entity = findNotDeleted(id);

        entity.update(request.name(), request.description(), request.sortOrder(), userId);

        if (request.isActive()) {
            entity.activate(userId);
        } else {
            entity.deactivate(userId);
        }

        try {
            GradeLevelEntity saved = repository.save(entity);

            audit.record()
                    .custom(GRADE_LEVEL_UPDATED, RESOURCE_TYPE,
                            saved.getId().toString(), saved.getName(),
                            ContentDetails.updated(RESOURCE_TYPE, saved.getId().toString(), saved.getName()))
                    .by(userId, null, null, null)
                    .commit();

            log.info("Updated grade level: id={} code={}", saved.getId(), saved.getCode());

            return mapper.toResponse(saved);
        } catch (Exception e) {
            audit.record()
                    .custom(GRADE_LEVEL_UPDATE_FAILED, RESOURCE_TYPE,
                            id.toString(), entity.getName(),
                            ContentDetails.of(RESOURCE_TYPE, id.toString(), entity.getName(), "UPDATE_FAILED"))
                    .by(userId, null, null, null)
                    .commit();
            throw e;
        }
    }

    @Transactional
    public void delete(Long id, Long userId) {
        GradeLevelEntity entity = findNotDeleted(id);

        if (programGradeRepository.existsByGradeLevelIdAndIsDeletedFalse(id)) {
            throw new ConflictException(
                    "Grade level '" + entity.getName() + "' is used in programs and cannot be deleted");
        }

        entity.markDeleted(userId);
        repository.save(entity);

        audit.record()
                .custom(GRADE_LEVEL_DELETED, RESOURCE_TYPE,
                        id.toString(), entity.getName(),
                        ContentDetails.deleted(RESOURCE_TYPE, id.toString(), entity.getName()))
                .by(userId, null, null, null)
                .commit();

        log.info("Deleted grade level: id={} code={}", id, entity.getCode());
    }

    @Transactional
    public GradeLevelResponse activate(Long id, Long userId) {
        GradeLevelEntity entity = findNotDeleted(id);
        entity.activate(userId);
        GradeLevelEntity saved = repository.save(entity);
        log.info("Activated grade level: id={}", saved.getId());
        return mapper.toResponse(saved);
    }

    @Transactional
    public GradeLevelResponse deactivate(Long id, Long userId) {
        GradeLevelEntity entity = findNotDeleted(id);
        entity.deactivate(userId);
        GradeLevelEntity saved = repository.save(entity);
        log.info("Deactivated grade level: id={}", saved.getId());
        return mapper.toResponse(saved);
    }

    private Integer resolveNextSortOrder(Long educationSystemId) {
        return repository.findByEducationSystemIdAndIsDeletedFalseOrderBySortOrderAsc(educationSystemId)
                .stream()
                .mapToInt(GradeLevelEntity::getSortOrder)
                .max()
                .orElse(0) + 1;
    }

    private GradeLevelEntity findNotDeleted(Long id) {
        return repository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Grade level not found: " + id));
    }
}
