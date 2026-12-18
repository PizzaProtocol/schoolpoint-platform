package ru.ildar.schoolpoint.user.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.user.dto.UpdatePreferencesRequest;
import ru.ildar.schoolpoint.user.dto.UserPreferencesResponse;
import ru.ildar.schoolpoint.user.service.UserSettingsService;

/**
 * Admin-only access to another user's lesson preferences.
 *
 * <p>Unlike {@link ru.ildar.schoolpoint.user.controller.UserSettingsController}
 * which operates on {@code /me} (the authenticated user's own preferences),
 * this controller accepts an explicit {@code userId} path variable and is
 * gated to administrators via {@code @PreAuthorize}. It reuses
 * {@link UserSettingsService} for all business logic — no logic is duplicated.
 */
@Tag(name = "User Settings", description = "Admin access to per-user UI preferences (language, theme, timezone, notification flags)")
@RestController
@RequestMapping("/api/v1/admin/users")
@RequiredArgsConstructor
public class AdminUserPreferencesController {

    private final UserSettingsService userSettingsService;

    @Operation(
            summary = "Get another user's lesson preferences (admin)",
            description = "Returns the lesson preferences of the user identified by {@code userId}. "
                    + "Available only to administrators (USER_VIEW)."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Preferences returned",
                    content = @Content(schema = @Schema(implementation = UserPreferencesResponse.class))),
            @ApiResponse(responseCode = "401", description = "Not authenticated", content = @Content),
            @ApiResponse(responseCode = "403", description = "Forbidden (not an administrator)", content = @Content),
            @ApiResponse(responseCode = "404", description = "User not found", content = @Content)
    })
    @GetMapping("/{userId}/preferences")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_VIEW)")
    public ResponseEntity<UserPreferencesResponse> getUserPreferences(@PathVariable Long userId) {
        Integer defaultLessonsPerTopic = userSettingsService.getDefaultLessonsPerTopic(userId);
        return ResponseEntity.ok(UserPreferencesResponse.of(defaultLessonsPerTopic));
    }

    @Operation(
            summary = "Update another user's lesson preferences (admin)",
            description = "Partially updates the lesson preferences of the user identified by {@code userId}. "
                    + "Available only to administrators (USER_EDIT)."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Preferences updated",
                    content = @Content(schema = @Schema(implementation = UserPreferencesResponse.class))),
            @ApiResponse(responseCode = "400", description = "Validation error (defaultLessonsPerTopic must be between 1 and 50)", content = @Content),
            @ApiResponse(responseCode = "401", description = "Not authenticated", content = @Content),
            @ApiResponse(responseCode = "403", description = "Forbidden (not an administrator)", content = @Content),
            @ApiResponse(responseCode = "404", description = "User not found", content = @Content)
    })
    @PatchMapping("/{userId}/preferences")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_EDIT)")
    public ResponseEntity<UserPreferencesResponse> updateUserPreferences(
            @PathVariable Long userId,
            @Valid @RequestBody UpdatePreferencesRequest request
    ) {
        Integer value = userSettingsService.updateDefaultLessonsPerTopic(userId, request.defaultLessonsPerTopic());
        return ResponseEntity.ok(UserPreferencesResponse.of(value));
    }
}
