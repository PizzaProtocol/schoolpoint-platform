package ru.ildar.schoolpoint.question.event.listener;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import ru.ildar.schoolpoint.question.event.QuestionSolvedEvent;

@Slf4j
@Component
@RequiredArgsConstructor
public class QuestionSolvedEventListener {

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleQuestionSolvedEvent(QuestionSolvedEvent event) {
        log.info("Question solved event processed - studentId: {}, questionId: {}, correct: {}, earnedPoints: {}, interactionId: {}",
                event.studentProfileId(), event.questionId(), event.correct(), event.earnedPoints(), event.interactionId());
    }
}
