package ru.ildar.schoolpoint.dictionary.educationsystem.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.dictionary.educationsystem.dto.EducationSystemResponse;
import ru.ildar.schoolpoint.dictionary.educationsystem.service.EducationSystemService;

import java.util.List;

@Tag(name = "Education Systems", description = "API for managing education systems")
@RestController
@RequestMapping("/api/v1/education-systems")
@RequiredArgsConstructor
@Validated
public class EducationSystemController {

    private final EducationSystemService educationSystemService;

    @Operation(summary = "Get all active education systems",
               description = "Returns all active education systems")
    @ApiResponse(responseCode = "200", description = "Successful retrieval",
                 content = @Content(schema = @Schema(implementation = EducationSystemResponse.class)))
    @ApiResponse(responseCode = "403", description = "Access denied")
    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EDUCATION_SYSTEM_VIEW)")
    public List<EducationSystemResponse> getAll() {
        return educationSystemService.getAll();
    }

    @Operation(summary = "Get education system by ID",
               description = "Returns an education system by its ID")
    @ApiResponse(responseCode = "200", description = "Successful retrieval",
                 content = @Content(schema = @Schema(implementation = EducationSystemResponse.class)))
    @ApiResponse(responseCode = "403", description = "Access denied")
    @ApiResponse(responseCode = "404", description = "Education system not found")
    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EDUCATION_SYSTEM_VIEW)")
    public EducationSystemResponse getById(
            @PathVariable
            @Parameter(description = "ID of the education system", required = true, example = "1")
            @Positive
            Long id) {
        return educationSystemService.getById(id);
    }

    @Operation(summary = "Get education system by code",
               description = "Returns an education system by its uppercase code (e.g. RUSSIA, IB)")
    @ApiResponse(responseCode = "200", description = "Successful retrieval",
                 content = @Content(schema = @Schema(implementation = EducationSystemResponse.class)))
    @ApiResponse(responseCode = "403", description = "Access denied")
    @ApiResponse(responseCode = "404", description = "Education system not found")
    @GetMapping("/code/{code}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EDUCATION_SYSTEM_VIEW)")
    public EducationSystemResponse getByCode(
            @PathVariable
            @NotBlank(message = "Code must not be blank")
            @Size(max = 50, message = "Code must not exceed 50 characters")
            @Parameter(description = "Uppercase code of the education system", required = true, example = "RUSSIA")
            String code) {
        return educationSystemService.getByCode(code);
    }

    @Operation(summary = "Delete education system by ID",
               description = "Soft-deletes an education system if it has no active programs")
    @ApiResponse(responseCode = "204", description = "Successfully deleted")
    @ApiResponse(responseCode = "403", description = "Access denied")
    @ApiResponse(responseCode = "404", description = "Education system not found")
    @ApiResponse(responseCode = "409", description = "Education system has active programs")
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).EDUCATION_SYSTEM_VIEW)")
    public void delete(
            @PathVariable
            @Parameter(description = "ID of the education system", required = true, example = "1")
            @Positive
            Long id,
            CurrentUser currentUser) {
        educationSystemService.delete(id, currentUser.userId());
    }
}
