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
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.ErrorResponse;
import ru.ildar.schoolpoint.user.dto.UpdatePreferencesRequest;
import ru.ildar.schoolpoint.user.dto.UserPreferencesResponse;
import ru.ildar.schoolpoint.user.service.UserSettingsService;

@Tag(name = "User Preferences", description = "Per-user lesson preferences")
@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserPreferencesController {

    private static final String DEFAULT_LESSONS_PER_TOPIC_MESSAGE =
            "defaultLessonsPerTopic must be an integer between 1 and 50";

    private final UserSettingsService userSettingsService;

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
     * Handles Bean Validation failures and Jackson deserialization failures for
     * {@code PATCH /me/preferences} and returns the same 400 body for all invalid inputs.
     * Local to this controller, so other controllers (including
     * {@code PUT /me/settings}) are handled by {@code GlobalExceptionHandler}.
     */
    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class})
    public ResponseEntity<ErrorResponse> handleInvalidPreferencesRequest() {
        return ResponseEntity
                .status(HttpStatus.BAD_REQUEST)
                .body(new ErrorResponse(DEFAULT_LESSONS_PER_TOPIC_MESSAGE, "VALIDATION_ERROR"));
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
}
