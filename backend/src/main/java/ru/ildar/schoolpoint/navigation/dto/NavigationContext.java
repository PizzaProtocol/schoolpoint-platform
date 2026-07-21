package ru.ildar.schoolpoint.navigation.dto;

import lombok.Builder;
import lombok.Value;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.Collections;
import java.util.Map;
import java.util.Set;

@Value
@Builder
public class NavigationContext {
    UserEntity user;
    RoleCode roleCode;
    boolean systemAdmin;

    @Builder.Default
    Set<String> effectivePermissionCodes = Collections.emptySet();

    @Builder.Default
    Map<String, Set<String>> screenPermissions = Collections.emptyMap();
}
