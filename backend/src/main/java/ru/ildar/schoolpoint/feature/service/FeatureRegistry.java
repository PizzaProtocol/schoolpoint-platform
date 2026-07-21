package ru.ildar.schoolpoint.feature.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.feature.entity.PlatformFeatureEntity;
import ru.ildar.schoolpoint.feature.model.FeatureCode;
import ru.ildar.schoolpoint.feature.repository.PlatformFeatureRepository;
import ru.ildar.schoolpoint.workspace.model.Workspace;

import java.util.List;

@Service
public class FeatureRegistry {

    private final PlatformFeatureRepository featureRepository;

    public FeatureRegistry(PlatformFeatureRepository featureRepository) {
        this.featureRepository = featureRepository;
    }

    @Transactional(readOnly = true)
    public PlatformFeatureEntity getByCode(FeatureCode featureCode) {
        return featureRepository.findByCode(featureCode.value())
                .orElseThrow(() -> new NotFoundException("Feature not found: " + featureCode));
    }

    @Transactional(readOnly = true)
    public List<PlatformFeatureEntity> getAll() {
        return featureRepository.findAllActive();
    }

    @Transactional(readOnly = true)
    public List<PlatformFeatureEntity> getActive() {
        return featureRepository.findAll().stream()
                .filter(f -> f.isActive() && !f.isDeleted())
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PlatformFeatureEntity> getByWorkspace(Workspace workspace) {
        return featureRepository.findByWorkspaces(List.of(workspace));
    }

    @Transactional(readOnly = true)
    public List<PlatformFeatureEntity> getByModule(Long moduleId) {
        return featureRepository.findByModuleId(moduleId);
    }

    @Transactional(readOnly = true)
    public List<PlatformFeatureEntity> search(String query) {
        return featureRepository.search(query);
    }

    @Transactional(readOnly = true)
    public boolean exists(FeatureCode featureCode) {
        return featureRepository.existsByCode(featureCode.value());
    }

    @Transactional(readOnly = true)
    public boolean existsByCode(String code) {
        return featureRepository.existsByCode(code);
    }
}
