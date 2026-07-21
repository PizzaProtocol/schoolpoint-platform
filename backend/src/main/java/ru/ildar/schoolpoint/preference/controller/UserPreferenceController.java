package ru.ildar.schoolpoint.preference.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.preference.dto.UpdateUserPreferenceRequest;
import ru.ildar.schoolpoint.preference.dto.UserPreferenceResponse;
import ru.ildar.schoolpoint.preference.service.UserPreferenceService;

@Tag(name = "User Preferences", description = "Authenticated user preference management")
@RestController
@RequestMapping("/api/v1/profile/preferences")
@RequiredArgsConstructor
@Validated
public class UserPreferenceController {

    private final UserPreferenceService userPreferenceService;

    @Operation(
            summary = "Get current user's preferences",
            description = "Returns the authenticated user's UI preferences. "
                    + "Preferences are always present and created automatically on user creation.",
            security = @SecurityRequirement(name = "bearerAuth")
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Preferences returned",
                    content = @Content(schema = @Schema(implementation = UserPreferenceResponse.class))),
            @ApiResponse(responseCode = "401", description = "Not authenticated", content = @Content),
            @ApiResponse(responseCode = "403", description = "Forbidden", content = @Content)
    })
    @GetMapping
    public ResponseEntity<UserPreferenceResponse> getCurrentUserPreferences(
            @ru.ildar.schoolpoint.auth.annotation.CurrentUser ru.ildar.schoolpoint.auth.model.CurrentUser currentUser
    ) {
        return ResponseEntity.ok(userPreferenceService.getCurrentUserPreferences(currentUser));
    }

    @Operation(
            summary = "Update current user's preferences",
            description = "Updates authenticated user's preferences.",
            security = @SecurityRequirement(name = "bearerAuth")
    )
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Preferences updated",
                    content = @Content(schema = @Schema(implementation = UserPreferenceResponse.class))),
            @ApiResponse(responseCode = "400", description = "Validation error (invalid enum/timezone)", content = @Content),
            @ApiResponse(responseCode = "401", description = "Not authenticated", content = @Content),
            @ApiResponse(responseCode = "403", description = "Forbidden", content = @Content),
            @ApiResponse(responseCode = "409", description = "Preferences were modified by another session", content = @Content)
    })
    @PutMapping
    public ResponseEntity<UserPreferenceResponse> updateCurrentUserPreferences(
            @ru.ildar.schoolpoint.auth.annotation.CurrentUser ru.ildar.schoolpoint.auth.model.CurrentUser currentUser,
            @Valid @RequestBody UpdateUserPreferenceRequest request
    ) {
        return ResponseEntity.ok(userPreferenceService.updateCurrentUserPreferences(currentUser, request));
    }
}
