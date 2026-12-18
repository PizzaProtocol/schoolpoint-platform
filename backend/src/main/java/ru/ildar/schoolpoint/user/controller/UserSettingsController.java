package ru.ildar.schoolpoint.user.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.ErrorResponse;
import ru.ildar.schoolpoint.user.dto.UpdatePreferencesRequest;
import ru.ildar.schoolpoint.user.dto.UpdateUserSettingsRequest;
import ru.ildar.schoolpoint.user.dto.UserPreferencesResponse;
import ru.ildar.schoolpoint.user.dto.UserSettingsResponse;
import ru.ildar.schoolpoint.user.service.UserSettingsService;

@Tag(name = "User Settings", description = "Per-user UI preferences (language, theme, timezone, notification flags)")
@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserSettingsController {

    private final UserSettingsService userSettingsService;

    @Operation(
            summary = "Get current user's settings",
            description = "Returns the authenticated user's UI settings. "
                    + "If no settings record exists yet, a default one is created on first read "
                    + "with database-defined defaults (language=ru, theme=dark, timezone=UTC, "
                    + "emailNotificationsEnabled=true, pushNotificationsEnabled=false)."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Settings returned",
                    content = @Content(schema = @Schema(implementation = UserSettingsResponse.class))),
            @ApiResponse(responseCode = "401", description = "Not authenticated", content = @Content),
            @ApiResponse(responseCode = "403", description = "Forbidden", content = @Content)
    })
    @GetMapping("/me/settings")
    public ResponseEntity<UserSettingsResponse> getCurrentUserSettings(CurrentUser currentUser) {
        return ResponseEntity.ok(userSettingsService.getCurrentUserSettings(currentUser));
    }

    @Operation(
            summary = "Get current user's lesson preferences",
            description = "Returns the authenticated user's lesson preferences. "
                    + "Currently exposes defaultLessonsPerTopic; if the stored value is "
                    + "null (legacy data), the service falls back to 5."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Preferences returned",
                    content = @Content(schema = @Schema(implementation = UserPreferencesResponse.class))),
            @ApiResponse(responseCode = "401", description = "Not authenticated", content = @Content),
            @ApiResponse(responseCode = "403", description = "Forbidden", content = @Content)
    })
    @GetMapping("/me/preferences")
    public ResponseEntity<UserPreferencesResponse> getCurrentUserPreferences(CurrentUser currentUser) {
        Integer defaultLessonsPerTopic = userSettingsService.getDefaultLessonsPerTopic(currentUser.userId());
        return ResponseEntity.ok(UserPreferencesResponse.of(defaultLessonsPerTopic));
    }

    /**
     * Handles Jackson deserialization failures (e.g. {@code "abc"}, {@code 7.5})
     * for {@code PATCH /me/preferences} and returns a uniform 400 message.
     */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleMessageNotReadable(HttpMessageNotReadableException ex) {
        return ResponseEntity
                .status(HttpStatus.BAD_REQUEST)
                .body(new ErrorResponse("defaultLessonsPerTopic must be an integer between 1 and 50",
                        "VALIDATION_ERROR"));
    }

    @Operation(
            summary = "Update current user's lesson preferences",
            description = "Partially updates the authenticated user's lesson preferences. "
                    + "Currently only defaultLessonsPerTopic can be updated. "
                    + "The value must be between 1 and 50 inclusive."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Preferences updated",
                    content = @Content(schema = @Schema(implementation = UserPreferencesResponse.class))),
            @ApiResponse(responseCode = "400", description = "Validation error (defaultLessonsPerTopic must be between 1 and 50)", content = @Content),
            @ApiResponse(responseCode = "401", description = "Not authenticated", content = @Content),
            @ApiResponse(responseCode = "403", description = "Forbidden", content = @Content),
            @ApiResponse(responseCode = "404", description = "User not found", content = @Content)
    })
    @PatchMapping("/me/preferences")
    public ResponseEntity<UserPreferencesResponse> updateCurrentUserPreferences(
            CurrentUser currentUser,
            @Valid @RequestBody UpdatePreferencesRequest request
    ) {
        Integer value = userSettingsService.updateDefaultLessonsPerTopic(currentUser.userId(), request.defaultLessonsPerTopic());
        return ResponseEntity.ok(UserPreferencesResponse.of(value));
    }

    @Operation(
            summary = "Replace current user's settings",
            description = "Full-replace update. All five fields are required. "
                    + "Allowed values: language=ru|en, theme=light|dark|system, "
                    + "timezone=non-blank IANA identifier up to 64 chars."
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Settings updated",
                    content = @Content(schema = @Schema(implementation = UserSettingsResponse.class))),
            @ApiResponse(responseCode = "400", description = "Validation error (invalid language/theme/timezone)", content = @Content),
            @ApiResponse(responseCode = "401", description = "Not authenticated", content = @Content),
            @ApiResponse(responseCode = "403", description = "Forbidden", content = @Content)
    })
    @PutMapping("/me/settings")
    public ResponseEntity<UserSettingsResponse> updateCurrentUserSettings(
            CurrentUser currentUser,
            @Valid @RequestBody UpdateUserSettingsRequest request
    ) {
        return ResponseEntity.ok(userSettingsService.updateCurrentUserSettings(currentUser, request));
    }
}
