package ru.ildar.schoolpoint.subject.service;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.subject.component.SubjectTypeCodeNormalizer;
import ru.ildar.schoolpoint.subject.dto.SubjectTypeResponse;
import ru.ildar.schoolpoint.subject.dto.CreateSubjectTypeRequest;
import ru.ildar.schoolpoint.subject.dto.UpdateSubjectTypeRequest;
import ru.ildar.schoolpoint.subject.dto.PatchSubjectTypeRequest;
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;
import ru.ildar.schoolpoint.subject.mapper.SubjectMapper;
import ru.ildar.schoolpoint.subjects.repository.SubjectTypeRepository;

import java.util.List;
import java.util.Locale;

@Slf4j
@Service("legacySubjectTypeService")
@RequiredArgsConstructor
public class SubjectTypeService {
    
    private final SubjectTypeRepository repository;
    private final SubjectMapper mapper;
    private final SubjectTypeCodeNormalizer codeNormalizer;
    
    @Transactional(readOnly = true)
    public List<SubjectTypeResponse> getAllActive() {
        return repository.findAllByActiveTrueOrderBySortOrderAscIdAsc().stream()
                .map(mapper::toTypeResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public SubjectTypeResponse getById(Long id) {
        SubjectTypeEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject type not found"));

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
        return normalized.toLowerCase(Locale.ROOT);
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
        String code = codeNormalizer.normalize(request.code());
        String normalizedName = normalizeName(request.name());
        
        ensureNameNotExists(normalizedName, null);

        SubjectTypeEntity entity = new SubjectTypeEntity(code, normalizedName, "subject.type." + code + ".name",
                request.sortOrder() != null ? request.sortOrder() : 1, 0L);
        
        try {
            SubjectTypeEntity saved = repository.saveAndFlush(entity);
            log.info("Created subject type: {}", code);
            return mapper.toTypeResponse(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Duplicate subject type code or name: {} / {}", code, normalizedName, e);
            throw new BusinessException("Subject type already exists");
        }
    }

    @Transactional
    public SubjectTypeResponse update(Long id, UpdateSubjectTypeRequest request) {
        SubjectTypeEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject type not found"));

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
            SubjectTypeResponse response = mapper.toTypeResponse(repository.saveAndFlush(entity));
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
                .orElseThrow(() -> new NotFoundException("Subject type not found"));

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
            SubjectTypeResponse response = mapper.toTypeResponse(repository.saveAndFlush(entity));
            log.debug("Partially updated subject type: {}", id);
            return response;
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to partially update subject type {} with duplicate name '{}'", id, request.name(), e);
            throw new BusinessException("Subject type already exists");
        }
    }

    @Transactional
    public void delete(Long id) {
        try {
            SubjectTypeEntity entity = repository.findById(id)
                    .orElseThrow(() -> new NotFoundException("Subject type not found"));
            repository.delete(entity);
            repository.flush();
            log.info("Deleted subject type: {}", id);
        } catch (EmptyResultDataAccessException e) {
            throw new NotFoundException("Subject type not found");
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to delete subject type {} which is in use", id, e);
            throw new BusinessException("Subject type is used in subjects and cannot be deleted");
        }
    }
}
