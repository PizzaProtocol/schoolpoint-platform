package ru.ildar.schoolpoint.dictionary.educationsystem.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.educationsystem.dto.EducationSystemResponse;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;

import java.util.List;
import java.util.Locale;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class EducationSystemService {

    private final EducationSystemRepository repository;

    @Transactional(readOnly = true)
    public List<EducationSystemResponse> getAll() {
        return repository.findByIsActiveTrueOrderByNameAsc().stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public EducationSystemResponse getById(Long id) {
        Objects.requireNonNull(id, "id must not be null");
        return repository.findById(id)
                .map(this::toResponse)
                .orElseThrow(() -> new NotFoundException("Education system with id '%s' not found".formatted(id)));
    }

    @Transactional(readOnly = true)
    public EducationSystemResponse getByCode(String code) {
        Objects.requireNonNull(code, "code must not be null");
        return repository.findByCodeAndIsActiveTrue(code.toUpperCase(Locale.ROOT))
                .map(this::toResponse)
                .orElseThrow(() -> new NotFoundException("Education system with code '%s' not found".formatted(code)));
    }

    private EducationSystemResponse toResponse(EducationSystemEntity entity) {
        return new EducationSystemResponse(
                entity.getId(),
                entity.getCode(),
                entity.getName(),
                entity.getDescription(),
                Boolean.TRUE.equals(entity.getIsActive())
        );
    }
}
