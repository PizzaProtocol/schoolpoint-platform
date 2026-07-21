package ru.ildar.schoolpoint.subject.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.subject.dto.CreateSubjectRequest;
import ru.ildar.schoolpoint.subject.dto.PatchSubjectRequest;
import ru.ildar.schoolpoint.subject.dto.SubjectResponse;
import ru.ildar.schoolpoint.subject.dto.UpdateSubjectRequest;
import ru.ildar.schoolpoint.subject.entity.SubjectDictionaryEntity;
import ru.ildar.schoolpoint.subject.entity.SubjectTypeEntity;
import ru.ildar.schoolpoint.subject.mapper.SubjectMapper;
import ru.ildar.schoolpoint.subject.repository.LegacySubjectDictionaryRepository;
import ru.ildar.schoolpoint.subject.repository.LegacySubjectTypeRepository;

import java.util.Locale;
import java.util.Objects;

@Slf4j
@Service
@RequiredArgsConstructor
public class SubjectDictionaryService {

    private final LegacySubjectDictionaryRepository repository;
    private final LegacySubjectTypeRepository typeRepository;
    private final SubjectMapper mapper;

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

    @Transactional(readOnly = true)
    public Page<SubjectResponse> search(String query, Pageable pageable) {
        Page<SubjectDictionaryEntity> page;
        if (query != null && !query.isBlank()) {
            page = repository.findByNameContainingIgnoreCase(query.trim(), pageable);
        } else {
            page = repository.findAll(pageable);
        }
        return page.map(mapper::toResponse);
    }

    @Transactional(readOnly = true)
    public SubjectResponse getById(Long id) {
        SubjectDictionaryEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject not found"));
        return mapper.toResponse(entity);
    }

    private SubjectTypeEntity getActiveSubjectType(Long typeId) {
        SubjectTypeEntity type = typeRepository.findById(typeId)
                .orElseThrow(() -> new BusinessException("Subject type not found"));

        if (!type.isActive()) {
            throw new BusinessException("Subject type is inactive");
        }
        return type;
    }

    @Transactional
    public SubjectResponse create(CreateSubjectRequest request) {
        String normalizedName = normalizeName(request.name());
        SubjectTypeEntity type = getActiveSubjectType(request.typeId());

        SubjectDictionaryEntity entity = new SubjectDictionaryEntity(normalizedName, type);
        entity.setSortOrder(0); // default sort order

        try {
            SubjectDictionaryEntity saved = repository.save(entity);
            log.info("Created subject: {} (type: {})", normalizedName, type.getCode());
            return mapper.toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Duplicate subject: {} with type: {}", normalizedName, type.getCode(), e);
            throw new BusinessException("Subject already exists");
        }
    }

    @Transactional
    public SubjectResponse update(Long id, UpdateSubjectRequest request) {
        SubjectDictionaryEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject not found"));

        String normalizedName = normalizeName(request.name());

        if (entity.getName().equals(normalizedName)) {
            log.debug("No changes detected for subject with id: {}. Skipping update.", id);
            return mapper.toResponse(entity);
        }

        entity.setName(normalizedName);

        try {
            SubjectDictionaryEntity saved = repository.save(entity);
            log.debug("Updated subject: {}", id);
            return mapper.toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to update subject {} with duplicate name '{}'", id, normalizedName, e);
            throw new BusinessException("Subject already exists");
        }
    }

    @Transactional
    public SubjectDictionaryEntity resolveDictionary(String name, Long typeId) {
        SubjectTypeEntity type = getActiveSubjectType(typeId);
        String normalizedName = normalizeName(name);

        var newEntity = new SubjectDictionaryEntity(normalizedName, type);
        try {
            return repository.save(newEntity);
        } catch (DataIntegrityViolationException e) {
            log.warn("Race condition detected for subject name '{}' and type '{}'. Retrying find.", normalizedName, typeId);
            return repository.findByNameAndType(normalizedName, type)
                    .orElseThrow(() -> new IllegalStateException("Failed to find subject after race condition. This should not happen."));
        }
    }

    @Transactional
    public void delete(Long id) {
        try {
            repository.deleteById(id);
            repository.flush();
            log.info("Deleted subject: {}", id);
        } catch (EmptyResultDataAccessException e) {
            throw new NotFoundException("Subject not found");
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to delete subject {} which is in use", id, e);
            throw new BusinessException("Subject is used in courses and cannot be deleted");
        }
    }

    @Transactional
    public SubjectResponse partialUpdate(Long id, PatchSubjectRequest request) {
        SubjectDictionaryEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject not found"));
        boolean hasChanges = false;
        String targetName = entity.getName();
        SubjectTypeEntity targetType = entity.getType();

        if (request.name() != null) {
            targetName = normalizeName(request.name());
        }
        if (request.typeId() != null) {
            SubjectTypeEntity newType = typeRepository.findById(request.typeId())
                    .orElseThrow(() -> new BusinessException("Subject type not found"));
            if (!newType.isActive()) {
                throw new BusinessException("Subject type is inactive");
            }
            targetType = newType;
        }

        boolean nameChanged = !entity.getName().equals(targetName);
        boolean typeChanged = !Objects.equals(entity.getType().getId(), targetType.getId());

        if (nameChanged) {
            entity.setName(targetName);
            hasChanges = true;
        }
        if (typeChanged) {
            entity.setType(targetType);
            hasChanges = true;
        }

        if (request.sortOrder() != null) {
            if (!Objects.equals(entity.getSortOrder(), request.sortOrder())) {
                entity.setSortOrder(request.sortOrder());
                hasChanges = true;
            }
        }

        if (request.isActive() != null) {
            if (!Objects.equals(entity.isActive(), request.isActive())) {
                entity.setActive(request.isActive());
                hasChanges = true;
            }
        }

        if (!hasChanges) {
            return mapper.toResponse(entity);
        }

        try {
            SubjectDictionaryEntity saved = repository.save(entity);
            log.debug("Partially updated subject: {}", id);
            return mapper.toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to partially update subject {} with duplicate data", id, e);
            throw new BusinessException("Subject already exists");
        }
    }
}
