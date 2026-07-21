package ru.ildar.schoolpoint.auth.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionEntity;
import ru.ildar.schoolpoint.authorization.security.repository.PermissionRepository;

import jakarta.annotation.PostConstruct;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Component
public class PermissionAuthorityProvider {

    private static final Logger log = LoggerFactory.getLogger(PermissionAuthorityProvider.class);

    private final PermissionRepository permissionRepository;
    private List<SimpleGrantedAuthority> allPermissionAuthorities;

    public PermissionAuthorityProvider(PermissionRepository permissionRepository) {
        this.permissionRepository = permissionRepository;
    }

    @PostConstruct
    public void loadPermissions() {
        List<PermissionEntity> allPermissions = permissionRepository.findByActiveTrue();
        this.allPermissionAuthorities = allPermissions.stream()
            .map(permission -> new SimpleGrantedAuthority(permission.getCode()))
            .collect(Collectors.toList());
        log.info("PERMISSION_AUTHORITY_PROVIDER: loaded {} active permissions: {}",
                allPermissionAuthorities.size(),
                allPermissionAuthorities.stream()
                        .map(SimpleGrantedAuthority::getAuthority)
                        .sorted()
                        .collect(Collectors.toList()));
    }

    public List<SimpleGrantedAuthority> getAllPermissionAuthorities() {
        return new ArrayList<>(allPermissionAuthorities);
    }
}