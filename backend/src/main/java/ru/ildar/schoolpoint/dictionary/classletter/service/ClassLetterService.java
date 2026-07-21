package ru.ildar.schoolpoint.dictionary.classletter.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.classletter.dto.ClassLetterResponse;
import ru.ildar.schoolpoint.dictionary.classletter.dto.CreateClassLetterRequest;
import ru.ildar.schoolpoint.dictionary.classletter.dto.UpdateClassLetterRequest;
import ru.ildar.schoolpoint.dictionary.classletter.entity.ClassLetterEntity;
import ru.ildar.schoolpoint.dictionary.classletter.repository.ClassLetterRepository;
import ru.ildar.schoolpoint.i18n.service.TranslationService;

import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class ClassLetterService {

    private final ClassLetterRepository repository;
    private final Audit audit;
    private final TranslationService translationService;

    @Transactional(readOnly = true)
    public List<ClassLetterResponse> getAll(Boolean active) {
        List<ClassLetterEntity> letters;
        if (active != null) {
            letters = active
                    ? repository.findAllByActiveTrueOrderBySortOrderAscNameAsc()
                    : repository.findAllByActiveFalseOrderBySortOrderAscNameAsc();
        } else {
            letters = repository.findAllByOrderBySortOrderAscNameAsc();
        }
        return letters.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public ClassLetterResponse getById(Long id) {
        return toResponse(repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Class letter not found")));
    }

    @Transactional
    public ClassLetterResponse create(CreateClassLetterRequest request) {
        String normalizedCode = request.code().trim().toUpperCase(Locale.ROOT);

        Optional<ClassLetterEntity> existing = repository.findByCodeIgnoreCase(normalizedCode);
        if (existing.isPresent()) {
            throw new BusinessException("Class letter with code '" + normalizedCode + "' already exists");
        }

        ClassLetterEntity entity = new ClassLetterEntity(
                normalizedCode, request.name().trim(), request.sortOrder());
        ClassLetterEntity saved = repository.save(entity);
        audit.record()
            .created(saved)
            .commit();
        log.info("Created class letter: {} ({})", saved.getCode(), saved.getName());
        return toResponse(saved);
    }

    @Transactional
    public ClassLetterResponse update(Long id, UpdateClassLetterRequest request) {
        ClassLetterEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Class letter not found"));
        if (request.name() != null) {
            entity.rename(request.name().trim());
        }
        if (request.sortOrder() != null) {
            entity.reorder(request.sortOrder());
        }
        ClassLetterEntity saved = repository.save(entity);
        audit.record()
            .updated(saved)
            .commit();
        return toResponse(saved);
    }

    @Transactional
    public ClassLetterResponse activate(Long id) {
        ClassLetterEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Class letter not found"));
        entity.activate();
        ClassLetterEntity saved = repository.save(entity);
        audit.record()
            .activated(saved)
            .commit();
        return toResponse(saved);
    }

    @Transactional
    public ClassLetterResponse deactivate(Long id) {
        ClassLetterEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Class letter not found"));
        entity.deactivate();
        ClassLetterEntity saved = repository.save(entity);
        audit.record()
            .deactivated(saved)
            .commit();
        return toResponse(saved);
    }

    private ClassLetterResponse toResponse(ClassLetterEntity entity) {
        return new ClassLetterResponse(
                entity.getId(), entity.getCode(), translationService.translate(entity.getNameKey()),
                entity.getSortOrder(), entity.isActive());
    }
}
