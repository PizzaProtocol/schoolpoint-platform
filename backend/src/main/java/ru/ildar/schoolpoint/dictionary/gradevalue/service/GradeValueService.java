package ru.ildar.schoolpoint.dictionary.gradevalue.service;

import java.util.List;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.gradescale.entity.GradeScaleEntity;
import ru.ildar.schoolpoint.dictionary.gradescale.repository.GradeScaleRepository;
import ru.ildar.schoolpoint.dictionary.gradevalue.dto.CreateGradeValueRequest;
import ru.ildar.schoolpoint.dictionary.gradevalue.dto.GradeValueResponse;
import ru.ildar.schoolpoint.dictionary.gradevalue.entity.GradeValueEntity;
import ru.ildar.schoolpoint.dictionary.gradevalue.repository.GradeValueRepository;

@Service
public class GradeValueService {

    private final GradeValueRepository repository;
    private final GradeScaleRepository scaleRepository;

    public GradeValueService(GradeValueRepository repository,
                             GradeScaleRepository scaleRepository) {
        this.repository = repository;
        this.scaleRepository = scaleRepository;
    }

    @Transactional
    public GradeValueResponse create(Long scaleId, CreateGradeValueRequest dto) {

        if (scaleId == null) {
            throw new IllegalArgumentException("ScaleId is required");
        }

        if (dto == null) {
            throw new IllegalArgumentException("Request body is required");
        }

        GradeScaleEntity scale = scaleRepository.findById(scaleId)
                .orElseThrow(() -> new NotFoundException("Scale not found"));
                
        Long actualScaleId = scale.getId();

        // 💥 ВАЛИДАЦИЯ
        if (dto.value() == null) {
            throw new IllegalArgumentException("Value is required");
        }
        
        String label = dto.label() != null ? dto.label().trim() : null;
        
        if (label == null || label.isBlank()) {
            throw new IllegalArgumentException("Label is required");
        }
        if (dto.value() < scale.getMinValue() ||
            dto.value() > scale.getMaxValue()) {
            throw new IllegalArgumentException("Value must be between " + scale.getMinValue() + " and " + scale.getMaxValue());
        }

        boolean exists = repository.existsByGradeValueAndScaleId(
                dto.value(), actualScaleId
        );

        if (exists) {
            throw new DuplicateException("Value already exists");
        }

        // default values: sortOrder = 0, active = true
        GradeValueEntity value = new GradeValueEntity();
        value.setGradeValue(dto.value());
        value.setLabel(label);
        value.setShortLabel(dto.shortLabel());
        value.setSortOrder(dto.sortOrder() != null ? dto.sortOrder() : 0);
        value.setActive(dto.active() != null ? dto.active() : true);
        value.setScale(scale);

        try {
            return toResponse(repository.save(value));
        } catch (DataIntegrityViolationException e) {
            Throwable cause = e;
            while (cause != null) {
                if (cause instanceof ConstraintViolationException ex) {
                    if (ex.getConstraintName() != null && ex.getConstraintName().contains("uk_scale")) {
                        throw new DuplicateException("Value already exists");
                    }
                }
                cause = cause.getCause();
            }
            throw e;
        }
    }

    @Transactional(readOnly = true)
    public List<GradeValueResponse> getByScale(Long scaleId) {

        if (scaleId == null) {
            throw new IllegalArgumentException("ScaleId is required");
        }

        if (!scaleRepository.existsById(scaleId)) {
            throw new NotFoundException("Grade scale not found with id: " + scaleId);
        }
        return repository.findByScaleIdOrderBySortOrderAsc(scaleId)
                .stream()
                .map(this::toResponse)
                .toList();
    }
    
    @Transactional(readOnly = true)
    public List<GradeValueResponse> getAll() {
        return repository.findAll()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    private GradeValueResponse toResponse(GradeValueEntity entity) {
        Long scaleId = null;
        if (entity.getScale() != null) {
            scaleId = entity.getScale().getId();
        }

        return new GradeValueResponse(
                entity.getId(),
                entity.getGradeValue(),
                entity.getLabel(),
                entity.getShortLabel(),
                entity.getSortOrder(),
                entity.isActive(),
                scaleId
        );
    }
}
