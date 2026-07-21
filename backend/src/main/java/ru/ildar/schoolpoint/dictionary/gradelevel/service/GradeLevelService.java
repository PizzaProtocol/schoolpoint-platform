package ru.ildar.schoolpoint.dictionary.gradelevel.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.gradelevel.dto.GradeLevelResponse;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.i18n.service.TranslationService;

import java.util.List;

@Service
@RequiredArgsConstructor
public class GradeLevelService {

    private final GradeLevelRepository repository;
    private final TranslationService translationService;

    @Transactional(readOnly = true)
    public List<GradeLevelResponse> getAllActive() {
        return repository.findAllByActiveTrueOrderByLevelAsc().stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public GradeLevelResponse getByLevel(Integer level) {
        GradeLevelEntity entity = repository.findByLevel(level)
                .orElseThrow(() -> new NotFoundException("Grade level " + level + " not found"));

        return toResponse(entity);
    }

    @Transactional(readOnly = true)
    public GradeLevelResponse getByCode(String code) {
        GradeLevelEntity entity = repository.findByCode(code)
                .orElseThrow(() -> new NotFoundException("Grade level " + code + " not found"));

        return toResponse(entity);
    }

    @Transactional(readOnly = true)
    public GradeLevelResponse getById(Long id) {
        GradeLevelEntity entity = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Grade level not found"));

        return toResponse(entity);
    }

    private GradeLevelResponse toResponse(GradeLevelEntity entity) {
        return new GradeLevelResponse(
                entity.getId(),
                entity.getCode(),
                translationService.translate(entity.getNameKey()),
                entity.getLevel(),
                entity.isActive()
        );
    }
}
