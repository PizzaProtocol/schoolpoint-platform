package ru.ildar.schoolpoint.i18n.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import ru.ildar.schoolpoint.i18n.event.TranslationChangedEvent;

/**
 * Listens for {@link TranslationChangedEvent} and invalidates the corresponding
 * entry in the application-level cache after the originating transaction commits.
 *
 * <p>Uses {@code TransactionPhase.AFTER_COMMIT} so that cache invalidation only
 * occurs when the database change is confirmed. If the transaction rolls back,
 * no cache invalidation happens — this guarantees consistency between the
 * database and the cache.
 */
@Component
public class TranslationChangedEventListener {

    private static final Logger log = LoggerFactory.getLogger(TranslationChangedEventListener.class);

    private final TranslationService translationService;

    public TranslationChangedEventListener(TranslationService translationService) {
        this.translationService = translationService;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onTranslationChanged(TranslationChangedEvent event) {
        log.debug("Invalidating cache for key: {}", event.translationKey());
        translationService.invalidateKey(event.translationKey());
    }
}