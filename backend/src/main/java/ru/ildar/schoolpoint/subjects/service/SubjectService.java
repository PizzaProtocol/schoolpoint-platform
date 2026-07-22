package ru.ildar.schoolpoint.subjects.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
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
import ru.ildar.schoolpoint.dictionary.learningarea.entity.LearningAreaEntity;
import ru.ildar.schoolpoint.dictionary.learningarea.repository.LearningAreaRepository;
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;
import ru.ildar.schoolpoint.subjects.dto.CreateSubjectRequest;
import ru.ildar.schoolpoint.subjects.dto.PatchSubjectRequest;
import ru.ildar.schoolpoint.subjects.dto.SubjectResponse;
import ru.ildar.schoolpoint.subjects.dto.UpdateSubjectActiveRequest;
import ru.ildar.schoolpoint.subjects.dto.UpdateSubjectRequest;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.mapper.SubjectMapper;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectTypeRepository;

import java.util.Locale;

@Slf4j
@Service
@RequiredArgsConstructor
public class SubjectService {

    private final SubjectRepository repository;
    private final SubjectTypeRepository typeRepository;
    private final LearningAreaRepository learningAreaRepository;
    private final SubjectMapper mapper;
    private final Audit audit;

    // ── Public API ───────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Page<SubjectResponse> search(String query, Pageable pageable) {
        Page<SubjectEntity> page;
        if (query != null && !query.isBlank()) {
            page = repository.findByNameContainingIgnoreCase(query.trim(), pageable);
        } else {
            page = repository.findAll(pageable);
        }
        return page.map(mapper::toResponse);
    }

    @Transactional(readOnly = true)
    public Page<SubjectResponse> searchByLearningArea(Long learningAreaId, Pageable pageable) {
        return repository.findByLearningAreaId(learningAreaId, pageable)
                .map(mapper::toResponse);
    }

    @Transactional(readOnly = true)
    public SubjectResponse getById(Long id) {
        return mapper.toResponse(getSubject(id));
    }

    @Transactional
    public SubjectResponse create(CreateSubjectRequest request, CurrentUser currentUser) {
        String name = normalizeName(request.name());
        SubjectTypeEntity type = getActiveSubjectType(request.typeId());
        int sortOrder = request.sortOrder() != null ? request.sortOrder() : SubjectEntity.DEFAULT_SORT_ORDER;

        SubjectEntity entity = SubjectEntity.create(name, type, sortOrder);
        if (request.learningAreaId() != null) {
            entity.changeLearningArea(getActiveLearningArea(request.learningAreaId()));
        }

        try {
            SubjectEntity saved = repository.save(entity);
            log.info("Created subject: {} (type: {})", name, type.getCode());
            audit.record().created(saved).by(currentUser).commit();
            return mapper.toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Duplicate subject: {} (type: {})", name, type.getCode(), e);
            return repository.findByNameIgnoreCaseAndType(name, type)
                    .map(mapper::toResponse)
                    .orElseThrow(() -> new IllegalStateException("Duplicate exists but not found"));
        }
    }

    @Transactional
    public SubjectResponse update(Long id, UpdateSubjectRequest request, CurrentUser currentUser) {
        SubjectEntity entity = getSubject(id);
        String name = normalizeName(request.name());
        SubjectTypeEntity type = getActiveSubjectType(request.typeId());
        LearningAreaEntity learningArea = request.learningAreaId() != null
                ? getActiveLearningArea(request.learningAreaId())
                : null;

        boolean changed = entity.rename(name);
        changed |= entity.changeType(type);
        changed |= entity.changeLearningArea(learningArea);
        changed |= entity.reorder(request.sortOrder());

        if (!changed) {
            log.debug("No changes detected for subject with id: {}. Skipping update.", id);
            return mapper.toResponse(entity);
        }
        return saveAndAuditUpdate(entity, currentUser);
    }

    @Transactional
    public SubjectResponse partialUpdate(Long id, PatchSubjectRequest request, CurrentUser currentUser) {
        SubjectEntity entity = getSubject(id);
        boolean changed = false;

        if (request.name() != null) {
            changed |= entity.rename(normalizeName(request.name()));
        }

        if (request.typeId() != null) {
            changed |= entity.changeType(getActiveSubjectType(request.typeId()));
        }

        if (Boolean.TRUE.equals(request.clearLearningArea())) {
            changed |= entity.changeLearningArea(null);
        } else if (request.learningAreaId() != null) {
            changed |= entity.changeLearningArea(getActiveLearningArea(request.learningAreaId()));
        }

        if (request.sortOrder() != null) {
            changed |= entity.reorder(request.sortOrder());
        }

        if (!changed) {
            return mapper.toResponse(entity);
        }
        return saveAndAuditUpdate(entity, currentUser);
    }

    @Transactional
    public SubjectResponse changeActive(Long id, UpdateSubjectActiveRequest request, CurrentUser currentUser) {
        SubjectEntity entity = getSubject(id);
        boolean activating = Boolean.TRUE.equals(request.active());

        if (entity.isActive() == activating) {
            return mapper.toResponse(entity);
        }

        entity.setActive(activating);
        SubjectEntity saved = repository.save(entity);

        AuditEventType eventType = activating ? AuditEventType.SUBJECT_ACTIVATED : AuditEventType.SUBJECT_DEACTIVATED;
        log.info("{} subject: {} (id={})", activating ? "Activated" : "Deactivated", saved.getName(), saved.getId());
        audit.record()
                .custom(eventType, "SUBJECT", String.valueOf(saved.getId()), saved.getName(),
                        ContentDetails.updated("SUBJECT", String.valueOf(saved.getId()), saved.getName()))
                .by(currentUser)
                .commit();

        return mapper.toResponse(saved);
    }

    @Transactional
    public void delete(Long id, CurrentUser currentUser) {
        SubjectEntity entity = getSubject(id);
        String subjectName = entity.getName();
        try {
            repository.delete(entity);
            repository.flush();
            log.info("Deleted subject: {} (id={})", subjectName, id);
            audit.record().deleted(entity).by(currentUser).commit();
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to delete subject {} which is in use", id, e);
            throw new BusinessException("Subject is used in courses and cannot be deleted");
        }
    }

    @Transactional
    public SubjectEntity findOrCreate(String name, Long typeId) {
        SubjectTypeEntity type = getActiveSubjectType(typeId);
        String normalizedName = normalizeName(name);
        SubjectEntity entity = SubjectEntity.create(normalizedName, type);
        try {
            return repository.save(entity);
        } catch (DataIntegrityViolationException e) {
            log.warn("Race condition detected for subject '{}' (type {}). Retrying find.", normalizedName, typeId);
            return repository.findByNameIgnoreCaseAndType(normalizedName, type)
                    .orElseThrow(() -> new IllegalStateException(
                            "Failed to find subject after race condition. This should not happen."));
        }
    }

    // ── Private helpers ──────────────────────────────────────────────────

    private SubjectEntity getSubject(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject not found"));
    }

    private String normalizeName(String name) {
        if (name == null) {
            throw new BusinessException("Name cannot be null");
        }
        String trimmed = name.trim();
        if (trimmed.isEmpty()) {
            throw new BusinessException("Name cannot be blank");
        }
        return trimmed.toLowerCase(Locale.ROOT);
    }

    private SubjectTypeEntity getActiveSubjectType(Long typeId) {
        SubjectTypeEntity type = typeRepository.findById(typeId)
                .orElseThrow(() -> new BusinessException("Subject type not found"));
        if (!type.getActive()) {
            throw new BusinessException("Subject type is inactive");
        }
        return type;
    }

    private LearningAreaEntity getActiveLearningArea(Long learningAreaId) {
        LearningAreaEntity la = learningAreaRepository.findById(learningAreaId)
                .orElseThrow(() -> new BusinessException("Learning area not found"));
        if (!la.getIsActive()) {
            throw new BusinessException("Learning area is inactive");
        }
        return la;
    }

    private SubjectResponse saveAndAuditUpdate(SubjectEntity entity, CurrentUser currentUser) {
        try {
            SubjectEntity saved = repository.save(entity);
            log.debug("Updated subject: {}", saved.getId());
            audit.record().updated(saved).by(currentUser).commit();
            return mapper.toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to update subject with duplicate data", e);
            throw new BusinessException("Subject already exists");
        }
    }
}
