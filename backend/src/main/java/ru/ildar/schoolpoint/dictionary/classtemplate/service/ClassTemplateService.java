package ru.ildar.schoolpoint.dictionary.classtemplate.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.classletter.entity.ClassLetterEntity;
import ru.ildar.schoolpoint.dictionary.classletter.repository.ClassLetterRepository;
import ru.ildar.schoolpoint.dictionary.classtemplate.dto.ClassTemplateResponse;
import ru.ildar.schoolpoint.dictionary.classtemplate.dto.CreateClassTemplateRequest;
import ru.ildar.schoolpoint.dictionary.classtemplate.dto.GenerateTemplatesRequest;
import ru.ildar.schoolpoint.dictionary.classtemplate.entity.ClassTemplateEntity;
import ru.ildar.schoolpoint.dictionary.classtemplate.repository.ClassTemplateRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class ClassTemplateService {

    private final ClassTemplateRepository repository;
    private final GradeLevelRepository gradeLevelRepository;
    private final ClassLetterRepository classLetterRepository;
    private final Audit audit;

    @Transactional(readOnly = true)
    public List<ClassTemplateResponse> getAll(Boolean active) {
        List<ClassTemplateEntity> templates;
        if (active != null) {
            templates = active
                    ? repository.findAllActiveWithReferences()
                    : repository.findAllInactiveWithReferences();
        } else {
            templates = repository.findAllWithReferences();
        }
        return templates.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public ClassTemplateResponse getById(Long id) {
        return toResponse(repository.findByIdWithReferences(id)
                .orElseThrow(() -> new NotFoundException("Class template not found")));
    }

    @Transactional
    public ClassTemplateResponse create(CreateClassTemplateRequest request) {
        GradeLevelEntity gradeLevel = gradeLevelRepository.findById(request.gradeLevelId())
                .orElseThrow(() -> new NotFoundException("Grade level not found"));
        ClassLetterEntity classLetter = classLetterRepository.findById(request.classLetterId())
                .orElseThrow(() -> new NotFoundException("Class letter not found"));

        var existing = repository.findByIdsWithReferences(
                request.gradeLevelId(), request.classLetterId());
        if (existing.isPresent()) {
            ClassTemplateEntity entity = existing.get();
            if (entity.isActive()) {
                throw new BusinessException("Class template already exists");
            }
            entity.activate();
            audit.record()
                .custom(AuditEventType.CLASS_TEMPLATE_ACTIVATED, "CLASS_TEMPLATE", entity.getId().toString(), entity.getDisplayName(),
                        ContentDetails.activated("CLASS_TEMPLATE", entity.getId().toString(), entity.getDisplayName()))
                .commit();
            return toResponse(entity);
        }

        ClassTemplateEntity entity = new ClassTemplateEntity(gradeLevel, classLetter);
        ClassTemplateEntity saved = repository.save(entity);
        audit.record()
            .custom(AuditEventType.CLASS_TEMPLATE_CREATED, "CLASS_TEMPLATE", saved.getId().toString(), saved.getDisplayName(),
                    ContentDetails.created("CLASS_TEMPLATE", saved.getId().toString(), saved.getDisplayName()))
            .commit();
        log.info("Created class template: {}", saved.getDisplayName());
        return toResponse(saved);
    }

    @Transactional
    public List<ClassTemplateResponse> generate(GenerateTemplatesRequest request) {
        List<Long> uniqueGradeLevelIds = new ArrayList<>(new LinkedHashSet<>(request.gradeLevelIds()));
        List<Long> uniqueClassLetterIds = new ArrayList<>(new LinkedHashSet<>(request.classLetterIds()));

        List<GradeLevelEntity> gradeLevels = gradeLevelRepository.findAllById(uniqueGradeLevelIds);
        List<ClassLetterEntity> classLetters = classLetterRepository.findAllById(uniqueClassLetterIds);

        if (gradeLevels.size() != uniqueGradeLevelIds.size()) {
            List<Long> notFound = findMissingIds(uniqueGradeLevelIds, gradeLevels, GradeLevelEntity::getId);
            throw new NotFoundException("Grade levels not found: " + notFound);
        }
        if (classLetters.size() != uniqueClassLetterIds.size()) {
            List<Long> notFound = findMissingIds(uniqueClassLetterIds, classLetters, ClassLetterEntity::getId);
            throw new NotFoundException("Class letters not found: " + notFound);
        }

        Map<String, ClassTemplateEntity> index = new HashMap<>();
        for (ClassTemplateEntity t : repository.findAllWithReferences()) {
            index.put(t.getGradeLevel().getId() + ":" + t.getClassLetter().getId(), t);
        }

        int created = 0;
        int reactivated = 0;
        int skipped = 0;
        List<ClassTemplateEntity> results = new ArrayList<>();

        for (GradeLevelEntity gl : gradeLevels) {
            for (ClassLetterEntity cl : classLetters) {
                String key = gl.getId() + ":" + cl.getId();
                ClassTemplateEntity existing = index.get(key);
                if (existing != null) {
                    if (!existing.isActive()) {
                        existing.activate();
                        reactivated++;
                        results.add(existing);
                    } else {
                        skipped++;
                    }
                } else {
                    ClassTemplateEntity t = repository.save(new ClassTemplateEntity(gl, cl));
                    index.put(key, t);
                    created++;
                    results.add(t);
                }
            }
        }

        String details = String.format("Generated %d templates. Created: %d, Reactivated: %d, Skipped: %d",
                results.size(), created, reactivated, skipped);
        audit.record()
            .custom(AuditEventType.CLASS_TEMPLATES_GENERATED, "CLASS_TEMPLATE", null, null,
                    ContentDetails.of("CLASS_TEMPLATE", null, null, "GENERATED"))
            .commit();
        log.info(details);

        return results.stream().map(this::toResponse).toList();
    }

    @Transactional
    public ClassTemplateResponse activate(Long id) {
        ClassTemplateEntity entity = repository.findByIdWithReferences(id)
                .orElseThrow(() -> new NotFoundException("Class template not found"));
        entity.activate();
        audit.record()
            .custom(AuditEventType.CLASS_TEMPLATE_ACTIVATED, "CLASS_TEMPLATE", entity.getId().toString(), entity.getDisplayName(),
                    ContentDetails.activated("CLASS_TEMPLATE", entity.getId().toString(), entity.getDisplayName()))
            .commit();
        return toResponse(entity);
    }

    @Transactional
    public ClassTemplateResponse deactivate(Long id) {
        ClassTemplateEntity entity = repository.findByIdWithReferences(id)
                .orElseThrow(() -> new NotFoundException("Class template not found"));
        entity.deactivate();
        audit.record()
            .custom(AuditEventType.CLASS_TEMPLATE_DEACTIVATED, "CLASS_TEMPLATE", entity.getId().toString(), entity.getDisplayName(),
                    ContentDetails.deactivated("CLASS_TEMPLATE", entity.getId().toString(), entity.getDisplayName()))
            .commit();
        return toResponse(entity);
    }

    private <T> List<Long> findMissingIds(List<Long> requested, List<T> loaded, Function<T, Long> idExtractor) {
        Set<Long> found = loaded.stream().map(idExtractor).collect(Collectors.toSet());
        return requested.stream().filter(id -> !found.contains(id)).toList();
    }

    private ClassTemplateResponse toResponse(ClassTemplateEntity entity) {
        String gradeLevelName = entity.getGradeLevel() != null
                ? entity.getGradeLevel().getName() : null;
        String classLetterName = entity.getClassLetter() != null
                ? entity.getClassLetter().getName() : null;
        return new ClassTemplateResponse(
                entity.getId(),
                entity.getGradeLevel() != null ? entity.getGradeLevel().getId() : null,
                gradeLevelName,
                entity.getClassLetter() != null ? entity.getClassLetter().getId() : null,
                classLetterName,
                entity.getDisplayName(),
                entity.isActive());
    }
}
