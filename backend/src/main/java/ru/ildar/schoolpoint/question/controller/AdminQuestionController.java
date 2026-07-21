package ru.ildar.schoolpoint.question.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.question.dto.CreateQuestionRequest;
import ru.ildar.schoolpoint.question.dto.QuestionAdminResponse;
import ru.ildar.schoolpoint.question.dto.UpdateQuestionRequest;
import ru.ildar.schoolpoint.question.service.AdminQuestionService;

@RestController
@RequestMapping("/api/admin/questions")
@RequiredArgsConstructor
public class AdminQuestionController {

    private final AdminQuestionService adminQuestionService;

    @PostMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_CREATE)")
    public ResponseEntity<QuestionAdminResponse> create(@Valid @RequestBody CreateQuestionRequest request) {
        QuestionAdminResponse response = adminQuestionService.create(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_EDIT)")
    public QuestionAdminResponse update(@PathVariable Long id, @Valid @RequestBody UpdateQuestionRequest request) {
        return adminQuestionService.update(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_DELETE)")
    public void delete(@PathVariable Long id) {
        adminQuestionService.deactivate(id);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_VIEW)")
    public QuestionAdminResponse getById(@PathVariable Long id) {
        return adminQuestionService.getById(id);
    }

    @GetMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_VIEW)")
    public Page<QuestionAdminResponse> getAll(Pageable pageable) {
        return adminQuestionService.getAll(pageable);
    }
}
