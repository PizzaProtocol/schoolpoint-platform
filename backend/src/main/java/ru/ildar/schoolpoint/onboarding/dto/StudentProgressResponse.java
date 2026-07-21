package ru.ildar.schoolpoint.onboarding.dto;

public record StudentProgressResponse(Integer totalXp, Integer level, Integer currentStreak, Boolean onboardingCompleted) {}