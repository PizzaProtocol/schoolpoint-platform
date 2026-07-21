package ru.ildar.schoolpoint.gamification.event.listener;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import ru.ildar.schoolpoint.gamification.event.XPChangedEvent;

@Slf4j
@Component
@RequiredArgsConstructor
public class XPChangedEventListener {

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handleXPChangedEvent(XPChangedEvent event) {
        log.info("XP changed event processed - studentId: {}, previousXP: {}, newXP: {}, deltaXP: {}, interactionId: {}",
                event.studentProfileId(), event.previousXP(), event.newXP(), event.deltaXP(), event.interactionId());
    }
}
