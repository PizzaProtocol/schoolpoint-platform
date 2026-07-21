package ru.ildar.schoolpoint.dictionary.gradescale.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.dictionary.gradescale.dto.CreateGradeScaleRequest;
import ru.ildar.schoolpoint.dictionary.gradescale.dto.GradeScaleResponse;
import ru.ildar.schoolpoint.dictionary.gradescale.dto.PatchGradeScaleRequest;
import ru.ildar.schoolpoint.dictionary.gradescale.dto.UpdateGradeScaleRequest;
import ru.ildar.schoolpoint.dictionary.gradescale.entity.GradeScaleEntity;
import ru.ildar.schoolpoint.dictionary.gradescale.repository.GradeScaleRepository;

import java.util.List;

@Service
@Transactional
public class GradeScaleServiceImpl implements GradeScaleService {

    private final GradeScaleRepository repository;

    public GradeScaleServiceImpl(GradeScaleRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional(readOnly = true)
    public List<GradeScaleResponse> getAll() {
        return repository.findAll()
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    public GradeScaleResponse create(CreateGradeScaleRequest request) {

        if (repository.existsByCode(request.code())) {
            throw new RuntimeException("GradeScale with code already exists");
        }

        GradeScaleEntity entity = new GradeScaleEntity();
        entity.setCode(request.code());
        entity.setName(request.name());
        entity.setMinValue(request.minValue());
        entity.setMaxValue(request.maxValue());
        entity.setActive(request.active());

        return toResponse(repository.save(entity));
    }

    @Override
    @Transactional
    public GradeScaleResponse update(Long id, UpdateGradeScaleRequest request) {
        var entity = repository.findById(id)
                .orElseThrow(() -> new RuntimeException("GradeScale not found"));

        // Check uniqueness of code if it's being changed
        if (!entity.getCode().equals(request.code())
                && repository.existsByCode(request.code())) {
            throw new RuntimeException("GradeScale with code already exists");
        }

        // Business validation
        if (request.minValue() > request.maxValue()) {
            throw new RuntimeException("minValue cannot be greater than maxValue");
        }

        entity.setCode(request.code());
        entity.setName(request.name());
        entity.setMinValue(request.minValue());
        entity.setMaxValue(request.maxValue());
        entity.setActive(request.active());

        return toResponse(repository.save(entity));
    }

    @Override
    @Transactional
    public GradeScaleResponse patch(Long id, PatchGradeScaleRequest request) {
        var entity = repository.findById(id)
                .orElseThrow(() -> new RuntimeException("GradeScale not found"));

        if (request.code() != null) {
            if (!entity.getCode().equals(request.code())
                    && repository.existsByCode(request.code())) {
                throw new RuntimeException("GradeScale with code already exists");
            }
            entity.setCode(request.code());
        }

        if (request.name() != null) {
            entity.setName(request.name());
        }

        if (request.minValue() != null) {
            entity.setMinValue(request.minValue());
        }

        if (request.maxValue() != null) {
            entity.setMaxValue(request.maxValue());
        }

        if (request.active() != null) {
            entity.setActive(request.active());
        }

        // Validation after changes
        if (entity.getMinValue() > entity.getMaxValue()) {
            throw new RuntimeException("minValue cannot be greater than maxValue");
        }

        return toResponse(repository.save(entity));
    }

    private GradeScaleResponse toResponse(GradeScaleEntity entity) {
        return new GradeScaleResponse(
                entity.getId(),
                entity.getCode(),
                entity.getName(),
                entity.getMinValue(),
                entity.getMaxValue(),
                entity.isActive()
        );
    }
}
