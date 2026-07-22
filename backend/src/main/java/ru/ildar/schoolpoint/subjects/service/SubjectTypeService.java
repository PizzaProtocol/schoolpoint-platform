package ru.ildar.schoolpoint.subjects.service;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.util.SlugService;
import ru.ildar.schoolpoint.subjects.component.SubjectTypeCodeNormalizer;
import ru.ildar.schoolpoint.subjects.dto.SubjectTypeResponse;
import ru.ildar.schoolpoint.subjects.dto.CreateSubjectTypeRequest;
import ru.ildar.schoolpoint.subjects.dto.UpdateSubjectTypeRequest;
import ru.ildar.schoolpoint.subjects.dto.PatchSubjectTypeRequest;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;
import ru.ildar.schoolpoint.subjects.mapper.SubjectMapper;
import ru.ildar.schoolpoint.subjects.repository.SubjectTypeRepository;

import java.util.List;
import java.util.Locale;
import java.util.Objects;

@Slf4j
@Service
@RequiredArgsConstructor
public class SubjectTypeService {
    
    private final SubjectTypeRepository repository;
    private final SubjectMapper mapper;
    private final SubjectTypeCodeNormalizer codeNormalizer;
    private final SlugService slugService;
    private final EducationSystemRepository educationSystemRepository;
    private final Audit audit;
    
    @Transactional(readOnly = true)
    public List<SubjectTypeResponse> getAllActive() {
        return repository.findAllByActiveTrueOrderBySortOrderAscIdAsc().stream()
                .map(mapper::toTypeResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<SubjectTypeResponse> getAllActive(Long educationSystemId) {
        return repository.findByEducationSystemIdAndActiveTrueOrderBySortOrderAscIdAsc(educationSystemId).stream()
                .map(mapper::toTypeResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<SubjectTypeResponse> getAllActive(String educationSystemCode) {
        EducationSystemEntity system = educationSystemRepository.findByCodeAndIsActiveTrue(educationSystemCode.toUpperCase(Locale.ROOT))
                .orElseThrow(() -> new NotFoundException("Education system with code '%s' not found".formatted(educationSystemCode)));
        return getAllActive(system.getId());
    }

    @Transactional(readOnly = true)
    public SubjectTypeResponse getById(Long id) {
        Objects.requireNonNull(id, "id must not be null");
        SubjectTypeEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject type with id '%s' not found".formatted(id)));

        return mapper.toTypeResponse(entity);
    }
    
    private String normalizeName(String name) {
        if (name == null) {
            throw new BusinessException("Name cannot be null");
        }
        String normalized = name.trim();
        if (normalized.isBlank()) {
            throw new BusinessException("Name cannot be blank");
        }
        return normalized;
    }
     
    private void ensureNameNotExists(String name, Long excludeId) {
        boolean exists = excludeId == null 
            ? repository.existsByNameIgnoreCase(name) 
            : repository.existsByNameIgnoreCaseAndIdNot(name, excludeId);
            
        if (exists) {
            throw new BusinessException("Subject type already exists");
        }
    }

    @Transactional
    public SubjectTypeResponse create(CreateSubjectTypeRequest request) {
        String rawName = request.name().trim();
        String normalizedName = normalizeName(rawName);
        
        ensureNameNotExists(normalizedName, null);

        String code = slugService.generateUniqueSlug(normalizedName, repository::existsByCode);
        String nameKey = "subject.type." + code + ".name";

        EducationSystemEntity defaultSystem = educationSystemRepository.findByCodeAndIsActiveTrue("RUSSIA")
                .orElseThrow(() -> new IllegalStateException("Default education system RUSSIA not found"));

        SubjectTypeEntity entity = new SubjectTypeEntity(
                code, normalizedName, nameKey,
                request.sortOrder() != null ? request.sortOrder() : 1, 0L);
        entity.assignEducationSystem(defaultSystem);

        if (request.active() != null && !request.active()) {
            entity.deactivate(0L);
        }

        try {
            SubjectTypeEntity saved = repository.saveAndFlush(entity);
            log.info("Created subject type: {} (code: {})", saved.getId(), code);
            audit.record()
                .custom(AuditEventType.SUBJECT_TYPE_CREATED, "SUBJECT_TYPE", String.valueOf(saved.getId()), saved.getName(),
                        ContentDetails.created("SUBJECT_TYPE", String.valueOf(saved.getId()), saved.getName()))
                .commit();
            return mapper.toTypeResponse(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Duplicate subject type code or name: {} / {}", code, normalizedName, e);
            throw new BusinessException("Subject type already exists");
        }
    }

    @Transactional
    public SubjectTypeResponse update(Long id, UpdateSubjectTypeRequest request) {
        SubjectTypeEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject type with id '%s' not found".formatted(id)));

        String normalizedName = normalizeName(request.name());
        
        if (!normalizedName.equals(entity.getName())) {
            ensureNameNotExists(normalizedName, id);
            entity.update(normalizedName, entity.getNameKey(), entity.getSortOrder(), 0L);
        }
        
        entity.update(entity.getName(), entity.getNameKey(), request.sortOrder(), 0L);
        if (request.active() != null) {
            if (request.active()) {
                entity.activate(0L);
            } else {
                entity.deactivate(0L);
            }
        }

        try {
            SubjectTypeEntity saved = repository.saveAndFlush(entity);
            audit.record()
                .custom(AuditEventType.SUBJECT_TYPE_UPDATED, "SUBJECT_TYPE", String.valueOf(id), saved.getName(),
                        ContentDetails.updated("SUBJECT_TYPE", String.valueOf(id), saved.getName()))
                .commit();
            SubjectTypeResponse response = mapper.toTypeResponse(saved);
            log.debug("Updated subject type: {}", id);
            return response;
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to update subject type {} with duplicate name '{}'", id, normalizedName, e);
            throw new BusinessException("Subject type already exists");
        }
    }

    @Transactional
    public SubjectTypeResponse partialUpdate(@Positive Long id, @Valid PatchSubjectTypeRequest request) {
        SubjectTypeEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject type with id '%s' not found".formatted(id)));

        boolean hasChanges = false;

        if (request.name() != null) {
            String normalizedName = normalizeName(request.name());
            if (!normalizedName.equals(entity.getName())) {
                ensureNameNotExists(normalizedName, id);
                entity.update(normalizedName, entity.getNameKey(), entity.getSortOrder(), 0L);
                hasChanges = true;
            }
        }
        
        if (request.sortOrder() != null) {
            if (!request.sortOrder().equals(entity.getSortOrder())) {
                entity.update(entity.getName(), entity.getNameKey(), request.sortOrder(), 0L);
                hasChanges = true;
            }
        }
        
        if (request.active() != null) {
            if (!request.active().equals(entity.getActive())) {
                if (request.active()) {
                    entity.activate(0L);
                } else {
                    entity.deactivate(0L);
                }
                hasChanges = true;
            }
        }

        if (!hasChanges) {
            throw new BusinessException("No fields to update");
        }

        try {
            SubjectTypeEntity saved = repository.saveAndFlush(entity);
            audit.record()
                .custom(AuditEventType.SUBJECT_TYPE_UPDATED, "SUBJECT_TYPE", String.valueOf(id), saved.getName(),
                        ContentDetails.updated("SUBJECT_TYPE", String.valueOf(id), saved.getName()))
                .commit();
            SubjectTypeResponse response = mapper.toTypeResponse(saved);
            log.debug("Partially updated subject type: {}", id);
            return response;
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to partially update subject type {} with duplicate name '{}'", id, request.name(), e);
            throw new BusinessException("Subject type already exists");
        }
    }

    @Transactional
    public void delete(Long id) {
        SubjectTypeEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject type with id '%s' not found".formatted(id)));
        try {
            repository.delete(entity);
            repository.flush();
            log.info("Deleted subject type: {}", id);
            audit.record()
                .custom(AuditEventType.SUBJECT_TYPE_DELETED, "SUBJECT_TYPE", String.valueOf(id), entity.getName(),
                        ContentDetails.deleted("SUBJECT_TYPE", String.valueOf(id), entity.getName()))
                .commit();
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to delete subject type {} which is in use", id, e);
            throw new BusinessException("Subject type is used in subjects and cannot be deleted");
        }
    }
}
