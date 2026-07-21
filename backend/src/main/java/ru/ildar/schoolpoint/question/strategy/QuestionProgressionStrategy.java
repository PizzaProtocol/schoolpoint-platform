package ru.ildar.schoolpoint.question.strategy;

import ru.ildar.schoolpoint.progression.domain.ProgressionResult;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.Instant;
import java.util.UUID;

public interface QuestionProgressionStrategy {

    ProgressionResult applyProgression(
            StudentProfileEntity studentProfile,
            int rawPoints,
            Instant timestamp,
            UUID interactionId
    );
}
