package ru.ildar.schoolpoint.dictionary.classletter.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.dictionary.classletter.dto.ClassLetterResponse;
import ru.ildar.schoolpoint.dictionary.classletter.dto.CreateClassLetterRequest;
import ru.ildar.schoolpoint.dictionary.classletter.dto.UpdateClassLetterRequest;
import ru.ildar.schoolpoint.dictionary.classletter.service.ClassLetterService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/class-letters")
@RequiredArgsConstructor
public class ClassLetterController {

    private final ClassLetterService classLetterService;

    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CLASS_LETTER_VIEW)")
    public ResponseEntity<List<ClassLetterResponse>> getAll(
            @RequestParam(required = false) Boolean active) {
        return ResponseEntity.ok(classLetterService.getAll(active));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CLASS_LETTER_VIEW)")
    public ResponseEntity<ClassLetterResponse> getById(@PathVariable Long id) {
        return ResponseEntity.ok(classLetterService.getById(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CLASS_LETTER_MANAGE)")
    public ResponseEntity<ClassLetterResponse> create(
            @Valid @RequestBody CreateClassLetterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(classLetterService.create(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CLASS_LETTER_MANAGE)")
    public ResponseEntity<ClassLetterResponse> update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateClassLetterRequest request) {
        return ResponseEntity.ok(classLetterService.update(id, request));
    }

    @PostMapping("/{id}/activate")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CLASS_LETTER_MANAGE)")
    public ResponseEntity<ClassLetterResponse> activate(@PathVariable Long id) {
        return ResponseEntity.ok(classLetterService.activate(id));
    }

    @PostMapping("/{id}/deactivate")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).CLASS_LETTER_MANAGE)")
    public ResponseEntity<ClassLetterResponse> deactivate(@PathVariable Long id) {
        return ResponseEntity.ok(classLetterService.deactivate(id));
    }
}
