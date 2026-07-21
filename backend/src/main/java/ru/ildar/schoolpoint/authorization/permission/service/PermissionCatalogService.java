package ru.ildar.schoolpoint.authorization.permission.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.permission.dto.PermissionCatalogResponse;
import ru.ildar.schoolpoint.authorization.permission.dto.PermissionResponse;
import ru.ildar.schoolpoint.authorization.permission.mapper.PermissionResponseMapper;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Service
public class PermissionCatalogService {

    private final PermissionRepository permissionRepository;
    private final PermissionResponseMapper permissionResponseMapper;

    public PermissionCatalogService(PermissionRepository permissionRepository,
                                    PermissionResponseMapper permissionResponseMapper) {
        this.permissionRepository = permissionRepository;
        this.permissionResponseMapper = permissionResponseMapper;
    }

    @Transactional(readOnly = true)
    public PermissionCatalogResponse getActivePermissionCatalog() {
        List<PermissionEntity> entities = findAllActiveAndNonDeprecated();

        List<PermissionResponse> permissions = permissionResponseMapper.toResponseList(entities);

        long version = computeCatalogVersion();
        return new PermissionCatalogResponse(version, permissions);
    }

    @Transactional(readOnly = true)
    public List<PermissionEntity> findAllActive() {
        return permissionRepository.findByActiveTrue();
    }

    @Transactional(readOnly = true)
    public List<PermissionEntity> findAllActiveAndNonDeprecated() {
        return permissionRepository.findByActiveTrue().stream()
                .filter(p -> !p.isDeprecated())
                .toList();
    }

    @Transactional(readOnly = true)
    public Set<String> getActivePermissionCodes() {
        return Set.copyOf(permissionRepository.findAllActiveCodes());
    }

    @Transactional(readOnly = true)
    public long computeCatalogVersion() {
        Optional<Instant> maxUpdatedAt = permissionRepository.findMaxUpdatedAtOfActive();
        return maxUpdatedAt.map(Instant::toEpochMilli).orElse(0L);
    }
}
