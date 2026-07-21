package ru.ildar.schoolpoint.question.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.question.dto.StudentQuestionResponse;
import ru.ildar.schoolpoint.question.dto.StudentProgressResponse;
import ru.ildar.schoolpoint.question.dto.SubmitAnswerRequest;
import ru.ildar.schoolpoint.question.dto.SubmitAnswerResponse;
import ru.ildar.schoolpoint.question.service.QuestionService;

@RestController
@RequestMapping("/api/v1/questions")
@RequiredArgsConstructor
@Validated
public class QuestionController {

    private final QuestionService questionService;

    @GetMapping("/random")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    public StudentQuestionResponse getRandomQuestion(@AuthenticationPrincipal CurrentUser currentUser) {
        return questionService.getRandomQuestion(currentUser);
    }

    @PostMapping("/answer")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    public SubmitAnswerResponse submitAnswer(
            @AuthenticationPrincipal CurrentUser currentUser,
            @RequestBody @Valid SubmitAnswerRequest request
    ) {
        return questionService.submitAnswer(currentUser, request);
    }

    @GetMapping("/progress")
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).QUESTION_ANSWER)")
    public StudentProgressResponse getProgress(@AuthenticationPrincipal CurrentUser currentUser) {
        return questionService.getStudentProgress(currentUser);
    }
}
