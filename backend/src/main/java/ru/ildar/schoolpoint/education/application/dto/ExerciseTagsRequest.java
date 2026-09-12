package ru.ildar.schoolpoint.education.application.dto;

import java.util.List;
import java.util.UUID;

public record ExerciseTagsRequest(List<UUID> tagIds) {}
