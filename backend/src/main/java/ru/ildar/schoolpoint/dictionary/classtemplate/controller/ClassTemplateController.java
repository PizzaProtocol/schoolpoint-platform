package ru.ildar.schoolpoint.dictionary.classtemplate.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.dictionary.classtemplate.dto.ClassTemplateResponse;
import ru.ildar.schoolpoint.dictionary.classtemplate.dto.CreateClassTemplateRequest;
import ru.ildar.schoolpoint.dictionary.classtemplate.dto.GenerateTemplatesRequest;
import ru.ildar.schoolpoint.dictionary.classtemplate.service.ClassTemplateService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/class-templates")
@RequiredArgsConstructor
public class ClassTemplateController {

    private final ClassTemplateService classTemplateService;

    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CLASS_TEMPLATE_VIEW)")
    public ResponseEntity<List<ClassTemplateResponse>> getAll(
            @RequestParam(required = false) Boolean active) {
        return ResponseEntity.ok(classTemplateService.getAll(active));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CLASS_TEMPLATE_VIEW)")
    public ResponseEntity<ClassTemplateResponse> getById(@PathVariable Long id) {
        return ResponseEntity.ok(classTemplateService.getById(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CLASS_TEMPLATE_MANAGE)")
    public ResponseEntity<ClassTemplateResponse> create(
            @Valid @RequestBody CreateClassTemplateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(classTemplateService.create(request));
    }

    @PostMapping("/generate")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CLASS_TEMPLATE_MANAGE)")
    public ResponseEntity<List<ClassTemplateResponse>> generate(
            @Valid @RequestBody GenerateTemplatesRequest request) {
        return ResponseEntity.ok(classTemplateService.generate(request));
    }

    @PostMapping("/{id}/activate")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CLASS_TEMPLATE_MANAGE)")
    public ResponseEntity<ClassTemplateResponse> activate(@PathVariable Long id) {
        return ResponseEntity.ok(classTemplateService.activate(id));
    }

    @PostMapping("/{id}/deactivate")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CLASS_TEMPLATE_MANAGE)")
    public ResponseEntity<ClassTemplateResponse> deactivate(@PathVariable Long id) {
        return ResponseEntity.ok(classTemplateService.deactivate(id));
    }
}
