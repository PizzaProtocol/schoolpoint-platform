package ru.ildar.schoolpoint.onboarding.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.onboarding.dto.OnboardingAnswerResponse;
import ru.ildar.schoolpoint.onboarding.dto.OnboardingProgressResponse;
import ru.ildar.schoolpoint.onboarding.dto.OnboardingQuestionResponse;
import ru.ildar.schoolpoint.onboarding.dto.OnboardingStateResponse;
import ru.ildar.schoolpoint.onboarding.dto.QuestionOnboardingAnswerRequest;
import ru.ildar.schoolpoint.onboarding.service.OnboardingService;

@RestController
@RequestMapping("/api/v1/onboarding")
@RequiredArgsConstructor
public class QuestionOnboardingController {

    private final OnboardingService onboardingService;

    @GetMapping("/question")
    public ResponseEntity<OnboardingQuestionResponse> getNextQuestion(CurrentUser currentUser) {
        return ResponseEntity.ok(onboardingService.getNextQuestion(currentUser));
    }

    @PostMapping("/answer")
    public ResponseEntity<OnboardingAnswerResponse> submitAnswer(
            @Valid @RequestBody QuestionOnboardingAnswerRequest request,
            CurrentUser currentUser) {
        return ResponseEntity.ok(onboardingService.submitAnswer(currentUser, request));
    }

    @GetMapping("/progress")
    public ResponseEntity<OnboardingProgressResponse> getProgress(CurrentUser currentUser) {
        return ResponseEntity.ok(onboardingService.getProgress(currentUser));
    }

    @GetMapping("/state")
    public ResponseEntity<OnboardingStateResponse> getState(CurrentUser currentUser) {
        return ResponseEntity.ok(onboardingService.getState(currentUser));
    }
}
