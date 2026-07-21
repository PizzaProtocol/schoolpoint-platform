package ru.ildar.schoolpoint.question.strategy;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.progression.domain.ProgressionResult;
import ru.ildar.schoolpoint.progression.service.StudentProgressionService;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;

import java.time.Instant;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class LearningProgressionStrategy implements QuestionProgressionStrategy {

    private final StudentProgressionService studentProgressionService;

    @Override
    public ProgressionResult applyProgression(
            StudentProfileEntity studentProfile,
            int rawPoints,
            Instant timestamp,
            UUID interactionId
    ) {
        return studentProgressionService.applyQuestionProgression(studentProfile, rawPoints, timestamp);
    }
}
