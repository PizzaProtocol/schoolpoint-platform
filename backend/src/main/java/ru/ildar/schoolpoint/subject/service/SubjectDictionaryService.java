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
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;
import ru.ildar.schoolpoint.subject.dto.CreateSubjectRequest;
import ru.ildar.schoolpoint.subject.dto.PatchSubjectRequest;
import ru.ildar.schoolpoint.subject.dto.SubjectResponse;
import ru.ildar.schoolpoint.subject.dto.UpdateSubjectRequest;
import ru.ildar.schoolpoint.subject.mapper.SubjectMapper;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectTypeRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

import java.util.Locale;

@Slf4j
@Service
@RequiredArgsConstructor
public class SubjectDictionaryService {

    private final SubjectRepository repository;
    private final SubjectTypeRepository typeRepository;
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
        Page<SubjectEntity> page;
        if (query != null && !query.isBlank()) {
            page = repository.findByNameContainingIgnoreCase(query.trim(), pageable);
        } else {
            page = repository.findAll(pageable);
        }
        return page.map(mapper::toResponse);
    }

    @Transactional(readOnly = true)
    public SubjectResponse getById(Long id) {
        SubjectEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject not found"));
        return mapper.toResponse(entity);
    }

    private SubjectTypeEntity getActiveSubjectType(Long typeId) {
        SubjectTypeEntity type = typeRepository.findById(typeId)
                .orElseThrow(() -> new BusinessException("Subject type not found"));

        if (!type.getActive()) {
            throw new BusinessException("Subject type is inactive");
        }
        return type;
    }

    @Transactional
    public SubjectResponse create(CreateSubjectRequest request) {
        String normalizedName = normalizeName(request.name());
        SubjectTypeEntity type = getActiveSubjectType(request.typeId());

        SubjectEntity entity = SubjectEntity.create(normalizedName, type);

        try {
            SubjectEntity saved = repository.save(entity);
            log.info("Created subject: {} (type: {})", normalizedName, type.getCode());
            return mapper.toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Duplicate subject: {} with type: {}", normalizedName, type.getCode(), e);
            throw new BusinessException("Subject already exists");
        }
    }

    @Transactional
    public SubjectResponse update(Long id, UpdateSubjectRequest request) {
        SubjectEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject not found"));

        String normalizedName = normalizeName(request.name());

        if (entity.getName().equals(normalizedName)) {
            log.debug("No changes detected for subject with id: {}. Skipping update.", id);
            return mapper.toResponse(entity);
        }

        entity.rename(normalizedName);

        try {
            SubjectEntity saved = repository.save(entity);
            log.debug("Updated subject: {}", id);
            return mapper.toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to update subject {} with duplicate name '{}'", id, normalizedName, e);
            throw new BusinessException("Subject already exists");
        }
    }

    @Transactional
    public SubjectEntity resolveDictionary(String name, Long typeId) {
        SubjectTypeEntity type = getActiveSubjectType(typeId);
        String normalizedName = normalizeName(name);

        SubjectEntity entity = SubjectEntity.create(normalizedName, type);
        try {
            return repository.save(entity);
        } catch (DataIntegrityViolationException e) {
            log.warn("Race condition detected for subject name '{}' and type '{}'. Retrying find.", normalizedName, typeId);
            return repository.findByNameIgnoreCaseAndType(normalizedName, type)
                    .orElseThrow(() -> new IllegalStateException("Failed to find subject after race condition. This should not happen."));
        }
    }

    @Transactional
    public void delete(Long id) {
        try {
            SubjectEntity entity = repository.findById(id)
                    .orElseThrow(() -> new NotFoundException("Subject not found"));
            repository.delete(entity);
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
        SubjectEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Subject not found"));
        boolean changed = false;

        if (request.name() != null) {
            changed |= entity.rename(normalizeName(request.name()));
        }

        if (request.typeId() != null) {
            SubjectTypeEntity newType = typeRepository.findById(request.typeId())
                    .orElseThrow(() -> new BusinessException("Subject type not found"));
            if (!newType.getActive()) {
                throw new BusinessException("Subject type is inactive");
            }
            changed |= entity.changeType(newType);
        }

        if (request.sortOrder() != null) {
            changed |= entity.reorder(request.sortOrder());
        }

        if (!changed) {
            return mapper.toResponse(entity);
        }

        try {
            SubjectEntity saved = repository.save(entity);
            log.debug("Partially updated subject: {}", id);
            return mapper.toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to partially update subject {} with duplicate data", id, e);
            throw new BusinessException("Subject already exists");
        }
    }
}
