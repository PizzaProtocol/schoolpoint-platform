package ru.ildar.schoolpoint.question.event;

import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.gamification.event.XPChangedEvent;
import ru.ildar.schoolpoint.question.entity.QuestionEntity;

import java.time.Instant;
import java.util.UUID;

@Component
@RequiredArgsConstructor
public class QuestionEventPublisher {

    private final ApplicationEventPublisher eventPublisher;

    public void publishQuestionSolvedEvent(UUID eventId, Long studentProfileId, Long questionId, boolean isCorrect, int earnedPoints, Instant timestamp, UUID interactionId) {
        QuestionSolvedEvent event = QuestionSolvedEvent.create(eventId, studentProfileId, questionId, isCorrect, earnedPoints, timestamp, interactionId);
        eventPublisher.publishEvent(event);
    }

    public void publishXPChangedEvent(UUID eventId, Long studentProfileId, long previousXP, long newXP, long deltaXP, Instant timestamp, UUID interactionId) {
        if (deltaXP > 0) {
            XPChangedEvent event = XPChangedEvent.create(eventId, studentProfileId, previousXP, newXP, (int) deltaXP, timestamp, interactionId);
            eventPublisher.publishEvent(event);
        }
    }

    public void publishLearningAnswerEvents(UUID questionEventId, UUID xpEventId, Long studentProfileId, Long questionId, boolean isCorrect, int earnedPoints, long previousXP, long newXP, Instant timestamp, UUID interactionId) {
        publishXPChangedEvent(xpEventId, studentProfileId, previousXP, newXP, earnedPoints, timestamp, interactionId);
        publishQuestionSolvedEvent(questionEventId, studentProfileId, questionId, isCorrect, earnedPoints, timestamp, interactionId);
    }
}
