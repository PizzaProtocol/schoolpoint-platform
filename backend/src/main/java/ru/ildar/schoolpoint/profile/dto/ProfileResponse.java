package ru.ildar.schoolpoint.profile.dto;

public record ProfileResponse(
    String displayName,
    int level,
    int totalXp,
    int currentStreak
) {}