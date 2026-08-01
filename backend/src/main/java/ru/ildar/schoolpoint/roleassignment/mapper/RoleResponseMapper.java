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
        String displayName = translationService.translate(role.getNameKey());
        String description = translationService.translate(role.getDescriptionKey());
        return new RoleSummaryResponse(
                role.getCode().name(),
                displayName,
                description
        );
    }

    public List<RoleSummaryResponse> toSummaryList(Collection<RoleEntity> roles) {
        Objects.requireNonNull(roles, "roles must not be null");
        if (roles.isEmpty()) return List.of();

        Set<String> keys = roles.stream()
                .flatMap(r -> Set.of(r.getNameKey(), r.getDescriptionKey()).stream())
                .collect(Collectors.toSet());

        Map<String, String> translations = translationService.translate(keys);

        return roles.stream()
                .map(r -> toSummary(r, translations))
                .toList();
    }

    public RoleDetailsResponse toDetails(RoleEntity role, List<String> permissionCodes) {
        Objects.requireNonNull(role, "role must not be null");
        String code = role.getCode().name();
        String displayName = translationService.translate(role.getNameKey());
        String description = translationService.translate(role.getDescriptionKey());
        return new RoleDetailsResponse(code, displayName, description, permissionCodes);
    }

    private static RoleSummaryResponse toSummary(RoleEntity role, Map<String, String> translations) {
        return new RoleSummaryResponse(
                role.getCode().name(),
                translations.getOrDefault(role.getNameKey(), role.getNameKey()),
                translations.getOrDefault(role.getDescriptionKey(), role.getDescriptionKey())
        );
    }
}