package ru.ildar.schoolpoint.dictionary.learningarea.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.util.SlugService;
import ru.ildar.schoolpoint.dictionary.learningarea.dto.*;
import ru.ildar.schoolpoint.dictionary.learningarea.entity.LearningAreaEntity;
import ru.ildar.schoolpoint.dictionary.learningarea.repository.LearningAreaRepository;
import ru.ildar.schoolpoint.dictionary.subject.repository.DictionarySubjectRepository;
import ru.ildar.schoolpoint.i18n.service.TranslationService;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Slf4j
@Service
@RequiredArgsConstructor
public class LearningAreaService {

    private final LearningAreaRepository repository;
    private final DictionarySubjectRepository dictionarySubjectRepository;
    private final SubjectRepository legacySubjectRepository;
    private final TranslationService translationService;
    private final UserRepository userRepository;
    private final SlugService slugService;
    private final Audit audit;

    // ── List ──────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<LearningAreaResponse> getAllActive() {
        List<LearningAreaEntity> entities = repository.findAllByIsActiveTrueOrderBySortOrderAscIdAsc();
        return enrichWithSubjectsCount(entities);
    }

    // ── Get by ID ─────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public LearningAreaDetailResponse getById(Long id) {
        LearningAreaEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Learning area not found"));

        int dictCount = dictionarySubjectRepository.findByLearningAreaIdAndIsDeletedFalse(id).size();
        int legCount = legacySubjectRepository.findByLearningAreaId(id, Pageable.unpaged()).getNumberOfElements();
        int subjectsCount = dictCount + legCount;

        List<SubjectRefResponse> subjects = new ArrayList<>();
        for (var s : dictionarySubjectRepository.findByLearningAreaIdAndIsDeletedFalse(id)) {
            subjects.add(new SubjectRefResponse(
                    s.getId(),
                    translationService.translate(s.getNameKey())));
        }
        for (var s : legacySubjectRepository.findByLearningAreaId(id, Pageable.unpaged()).getContent()) {
            String name = s.getNameKey() != null
                    ? translationService.translate(s.getNameKey())
                    : s.getName();
            subjects.add(new SubjectRefResponse(s.getId(), name));
        }

        String description = entity.getDescriptionKey() != null
                ? translationService.translate(entity.getDescriptionKey())
                : null;

        Map<Long, String> userNames = resolveUserNames(
                Stream.of(entity.getCreatedBy(), entity.getUpdatedBy())
                        .filter(Objects::nonNull)
                        .collect(Collectors.toSet()));

        return new LearningAreaDetailResponse(
                entity.getId(),
                entity.getCode(),
                translationService.translate(entity.getNameKey()),
                description,
                entity.getIcon(),
                entity.getColor(),
                entity.getSortOrder(),
                entity.getIsActive(),
                subjectsCount,
                subjects,
                entity.getCreatedAt(),
                entity.getUpdatedAt(),
                entity.getCreatedBy(),
                userNames.get(entity.getCreatedBy()),
                entity.getUpdatedBy(),
                userNames.get(entity.getUpdatedBy())
        );
    }

    // ── Statistics ────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public LearningAreaStatisticsResponse getStatistics() {
        long total = repository.countTotal();
        long active = repository.countByIsDeletedFalseAndIsActiveTrue();
        long inactive = repository.countInactive();
        long totalSubjects = repository.countAllDictionarySubjects()
                           + repository.countAllLegacySubjects();
        long unused = repository.findUnusedLearningAreaIds().size();

        return new LearningAreaStatisticsResponse(total, active, inactive, totalSubjects, unused);
    }

    // ── CRUD ──────────────────────────────────────────────────────────────

    @Transactional
    public LearningAreaResponse create(LearningAreaCreateRequest request) {
        String name = normalizeName(request.name());
        String code = slugService.generateUniqueSlug(name, repository::existsByCode);

        String nameKey = "learning.area." + code + ".name";
        String descriptionKey = request.description() != null && !request.description().isBlank()
                ? "learning.area." + code + ".description"
                : null;

        LearningAreaEntity entity = new LearningAreaEntity(
                code, name, nameKey, descriptionKey,
                request.icon(), request.color(),
                request.sortOrder() != null ? request.sortOrder() : 1,
                0L);

        try {
            LearningAreaEntity saved = repository.saveAndFlush(entity);
            audit.record()
                .custom(AuditEventType.LEARNING_AREA_CREATED, "LEARNING_AREA", saved.getId().toString(), saved.getName(),
                        ContentDetails.created("LEARNING_AREA", saved.getId().toString(), saved.getName()))
                .commit();
            log.info("Created learning area: {} (code: {})", saved.getId(), code);
            return toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Duplicate learning area code or name: {} / {}", code, name, e);
            throw new BusinessException("Learning area already exists");
        }
    }

    @Transactional
    public LearningAreaResponse update(Long id, LearningAreaUpdateRequest request) {
        LearningAreaEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Learning area not found"));

        String name = normalizeName(request.name());

        String descriptionKey = request.description() != null && !request.description().isBlank()
                ? "learning.area." + entity.getCode() + ".description"
                : null;

        entity.update(name, descriptionKey, request.icon(), request.color(),
                request.sortOrder(), 0L);

        if (request.isActive()) {
            entity.activate(0L);
        } else {
            entity.deactivate(0L);
        }

        try {
            LearningAreaEntity saved = repository.saveAndFlush(entity);
            audit.record()
                .custom(AuditEventType.LEARNING_AREA_UPDATED, "LEARNING_AREA", saved.getId().toString(), saved.getName(),
                        ContentDetails.updated("LEARNING_AREA", saved.getId().toString(), saved.getName()))
                .commit();
            return toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to update learning area {} with duplicate data", id, e);
            throw new BusinessException("Learning area already exists");
        }
    }

    @Transactional
    public LearningAreaResponse partialUpdate(Long id, PatchLearningAreaRequest request) {
        LearningAreaEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Learning area not found"));

        boolean hasChanges = false;

        if (request.name() != null) {
            String name = normalizeName(request.name());
            if (!name.equals(entity.getName())) {
                entity.update(name, entity.getDescriptionKey(), entity.getIcon(),
                        entity.getColor(), entity.getSortOrder(), 0L);
                hasChanges = true;
            }
        }
        if (request.description() != null) {
            String descriptionKey = !request.description().isBlank()
                    ? "learning.area." + entity.getCode() + ".description"
                    : null;
            entity.update(entity.getName(), descriptionKey, entity.getIcon(),
                    entity.getColor(), entity.getSortOrder(), 0L);
            hasChanges = true;
        }
        if (request.icon() != null) {
            entity.update(entity.getName(), entity.getDescriptionKey(),
                    request.icon(), entity.getColor(),
                    entity.getSortOrder(), 0L);
            hasChanges = true;
        }
        if (request.color() != null) {
            entity.update(entity.getName(), entity.getDescriptionKey(),
                    entity.getIcon(), request.color(),
                    entity.getSortOrder(), 0L);
            hasChanges = true;
        }
        if (request.sortOrder() != null) {
            if (!request.sortOrder().equals(entity.getSortOrder())) {
                entity.update(entity.getName(), entity.getDescriptionKey(),
                        entity.getIcon(), entity.getColor(),
                        request.sortOrder(), 0L);
                hasChanges = true;
            }
        }
        if (request.isActive() != null) {
            if (!request.isActive().equals(entity.getIsActive())) {
                if (request.isActive()) {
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
            LearningAreaEntity saved = repository.saveAndFlush(entity);
            audit.record()
                .custom(AuditEventType.LEARNING_AREA_UPDATED, "LEARNING_AREA", saved.getId().toString(), saved.getName(),
                        ContentDetails.updated("LEARNING_AREA", saved.getId().toString(), saved.getName()))
                .commit();
            return toResponse(saved);
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to partially update learning area {} with duplicate data", id, e);
            throw new BusinessException("Learning area already exists");
        }
    }

    @Transactional
    public void delete(Long id) {
        LearningAreaEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Learning area not found"));
        try {
            repository.deleteById(id);
            repository.flush();
            audit.record()
                .custom(AuditEventType.LEARNING_AREA_DELETED, "LEARNING_AREA", id.toString(), entity.getName(),
                        ContentDetails.deleted("LEARNING_AREA", id.toString(), entity.getName()))
                .commit();
            log.info("Deleted learning area: {}", id);
        } catch (DataIntegrityViolationException e) {
            log.warn("Attempt to delete learning area {} which is in use", id, e);
            throw new BusinessException("Learning area is used in subjects and cannot be deleted");
        }
    }

    // ── Internals ─────────────────────────────────────────────────────────

    private List<LearningAreaResponse> enrichWithSubjectsCount(List<LearningAreaEntity> entities) {
        if (entities.isEmpty()) return List.of();

        Map<Long, Integer> dictCounts = aggregateCounts(repository.countDictionarySubjectsByLearningArea());
        Map<Long, Integer> legacyCounts = aggregateCounts(repository.countLegacySubjectsByLearningArea());

        Set<Long> userIds = entities.stream()
                .flatMap(e -> Stream.of(e.getCreatedBy(), e.getUpdatedBy()))
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, String> userNames = resolveUserNames(userIds);

        return entities.stream()
                .map(entity -> {
                    int count = dictCounts.getOrDefault(entity.getId(), 0)
                               + legacyCounts.getOrDefault(entity.getId(), 0);
                    return toFullResponse(entity, count, userNames);
                })
                .toList();
    }

    private Map<Long, Integer> aggregateCounts(List<Object[]> rows) {
        Map<Long, Integer> result = new HashMap<>();
        for (Object[] row : rows) {
            if (row[0] != null) {
                Long id = (Long) row[0];
                Long cnt = (Long) row[1];
                result.merge(id, cnt.intValue(), Integer::sum);
            }
        }
        return result;
    }

    private Map<Long, String> resolveUserNames(Set<Long> userIds) {
        userIds.remove(null);
        userIds.remove(0L);
        if (userIds.isEmpty()) return Map.of();
        List<Object[]> rows = userRepository.findDisplayNamesByIds(userIds);
        Map<Long, String> result = new HashMap<>();
        for (Object[] row : rows) {
            result.put((Long) row[0], (String) row[1]);
        }
        for (Long id : userIds) {
            result.putIfAbsent(id, "System");
        }
        return result;
    }

    private String normalizeCode(String code) {
        if (code == null || code.isBlank()) {
            throw new BusinessException("Code must not be blank");
        }
        return code.trim().toLowerCase();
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

    private LearningAreaResponse toResponse(LearningAreaEntity entity) {
        String description = entity.getDescriptionKey() != null
                ? translationService.translate(entity.getDescriptionKey())
                : null;
        return new LearningAreaResponse(
                entity.getId(),
                entity.getCode(),
                entity.getName(),
                description,
                entity.getIcon(),
                entity.getColor(),
                entity.getSortOrder(),
                entity.getIsActive());
    }

    private LearningAreaResponse toFullResponse(LearningAreaEntity entity, int subjectsCount,
                                                 Map<Long, String> userNames) {
        String description = entity.getDescriptionKey() != null
                ? translationService.translate(entity.getDescriptionKey())
                : null;
        return new LearningAreaResponse(
                entity.getId(),
                entity.getCode(),
                entity.getName(),
                description,
                entity.getIcon(),
                entity.getColor(),
                entity.getSortOrder(),
                entity.getIsActive(),
                subjectsCount,
                entity.getCreatedAt(),
                entity.getUpdatedAt(),
                entity.getCreatedBy(),
                userNames.get(entity.getCreatedBy()),
                entity.getUpdatedBy(),
                userNames.get(entity.getUpdatedBy())
        );
    }
}
