package ru.ildar.schoolpoint.roleassignment.mapper;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.i18n.service.TranslationService;
import ru.ildar.schoolpoint.roleassignment.dto.RoleDetailsResponse;
import ru.ildar.schoolpoint.roleassignment.dto.RoleSummaryResponse;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class RoleResponseMapper {

    private final TranslationService translationService;

    public RoleResponseMapper(TranslationService translationService) {
        this.translationService = translationService;
    }

    public RoleSummaryResponse toSummary(RoleEntity role) {
        Objects.requireNonNull(role, "role must not be null");
        String name = translationService.translate(role.getNameKey());
        return toSummary(role, Map.of(role.getNameKey(), name));
    }

    public List<RoleSummaryResponse> toSummaryList(Collection<RoleEntity> roles) {
        Objects.requireNonNull(roles, "roles must not be null");
        if (roles.isEmpty()) return List.of();

        Set<String> nameKeys = roles.stream()
                .map(RoleEntity::getNameKey)
                .collect(Collectors.toSet());

        Map<String, String> translations = translationService.translate(nameKeys);

        return roles.stream()
                .map(r -> toSummary(r, translations))
                .toList();
    }

    public RoleDetailsResponse toDetails(RoleEntity role, List<String> permissionCodes) {
        Objects.requireNonNull(role, "role must not be null");
        String code = role.getCode().name();
        String name = translationService.translate(role.getNameKey());
        return new RoleDetailsResponse(code, name, permissionCodes);
    }

    private static RoleSummaryResponse toSummary(RoleEntity role, Map<String, String> translations) {
        return new RoleSummaryResponse(
                role.getCode().name(),
                translations.getOrDefault(role.getNameKey(), role.getNameKey())
        );
    }
}