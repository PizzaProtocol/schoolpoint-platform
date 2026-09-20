package ru.ildar.schoolpoint.onboarding.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.common.security.CurrentUserProvider;
import ru.ildar.schoolpoint.onboarding.dto.QuizQuestionResponse;
import ru.ildar.schoolpoint.onboarding.dto.QuizSubmitRequest;
import ru.ildar.schoolpoint.onboarding.dto.QuizSubmitResponse;
import ru.ildar.schoolpoint.onboarding.service.OnboardingService;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.util.List;

@RestController
@RequestMapping("/api/v1/onboarding")
@RequiredArgsConstructor
public class OnboardingController {

    private final OnboardingService onboardingService;
    private final CurrentUserProvider currentUserProvider;

    @GetMapping("/quiz")
    public ResponseEntity<List<QuizQuestionResponse>> getQuiz() {
        UserEntity currentUser = currentUserProvider.getCurrentUser();
        return ResponseEntity.ok(onboardingService.getQuiz(currentUser));
    }

    @PostMapping("/quiz/submit")
    public ResponseEntity<QuizSubmitResponse> submitQuiz(@Valid @RequestBody QuizSubmitRequest request) {
        UserEntity currentUser = currentUserProvider.getCurrentUser();
        return ResponseEntity.ok(onboardingService.submitQuiz(currentUser, request));
    }
}