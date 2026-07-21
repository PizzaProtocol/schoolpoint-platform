package ru.ildar.schoolpoint.onboarding.dto;

import java.util.List;

public record OnboardingQuestion(String code, String question, List<OnboardingOptionResponse> options) {}
