package ru.ildar.schoolpoint.audit.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.config.AuditHashConstants;
import ru.ildar.schoolpoint.audit.entity.AuditHashChainState;
import ru.ildar.schoolpoint.audit.exception.AuditHashComputationException;
import ru.ildar.schoolpoint.audit.repository.AuditHashChainStateRepository;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/**
 * Сервис обеспечения целостности аудита через Hash Chain.
 *
 * <p><b>Алгоритм:</b>
 * <ol>
 *   <li>Потокобезопасность обеспечивается через {@code PESSIMISTIC_WRITE} lock
 *       на единственную запись в таблице {@code audit_hash_chain_state}.</li>
 *   <li>В одной транзакции: блокируем состояние → читаем previousHash →
 *       вычисляем новый hash → обновляем состояние → сохраняем событие.</li>
 *   <li>Lock гарантирует линейность цепочки даже при конкурентной записи.</li>
 * </ol>
 *
 * <p><b>Ответственность:</b>
 * <ul>
 *   <li>Вычисление SHA-256 поверх canonical JSON.</li>
 *   <li>Продвижение цепочки (PESSIMISTIC_WRITE + обновление состояния).</li>
 *   <li>Валидация хэша при проверке целостности.</li>
 * </ul>
 */
@Service
public class AuditHashChainService {

    private static final Logger log = LoggerFactory.getLogger(AuditHashChainService.class);

    private static final long CHAIN_STATE_ID = 1L;

    private final AuditHashChainStateRepository stateRepository;
    private final CanonicalJsonSerializer canonicalJsonSerializer;

    public AuditHashChainService(AuditHashChainStateRepository stateRepository,
                                  CanonicalJsonSerializer canonicalJsonSerializer) {
        this.stateRepository = stateRepository;
        this.canonicalJsonSerializer = canonicalJsonSerializer;
    }

    /**
     * Вычисляет и сохраняет хэш для записи аудита.
     * Потокобезопасность: PESSIMISTIC_WRITE lock на состояние цепочки.
     *
     * @param auditData данные для хэширования (будут сериализованы в canonical JSON)
     * @return объект с previousHash и hash
     * @throws AuditHashComputationException если вычисление хэша невозможно
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public HashChainResult computeAndAdvance(Object auditData) {
        AuditHashChainState state = stateRepository.findByIdWithLock(CHAIN_STATE_ID)
            .orElseGet(this::initializeChainState);

        String previousHash = state.getLastHash();
        String canonicalJson = canonicalJsonSerializer.serialize(auditData);
        String hash = computeSha256(previousHash != null ? previousHash : AuditHashConstants.ZERO_HASH, canonicalJson);

        state.setLastHash(hash);
        state.setLastEventId(auditData instanceof HashableEvent e ? e.getEventId() : null);
        stateRepository.save(state);

        log.debug("HASH_CHAIN_ADVANCED previousHash={} hash={}", previousHash, hash);
        return new HashChainResult(previousHash, hash);
    }

    /**
     * Вычисляет ожидаемый хэш для верификации (без блокировки).
     */
    public String computeHash(String previousHash, Object auditData) {
        if (previousHash == null) previousHash = AuditHashConstants.ZERO_HASH;
        String canonicalJson = canonicalJsonSerializer.serialize(auditData);
        return computeSha256(previousHash, canonicalJson);
    }

    private AuditHashChainState initializeChainState() {
        AuditHashChainState state = new AuditHashChainState();
        state.setId(CHAIN_STATE_ID);
        state.setLastHash(AuditHashConstants.ZERO_HASH);
        state.setLastEventId(null);
        return stateRepository.save(state);
    }

    private static String computeSha256(String previousHash, String canonicalJson) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            String input = previousHash + canonicalJson;
            byte[] hashBytes = digest.digest(input.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashBytes);
        } catch (NoSuchAlgorithmException e) {
            throw new AuditHashComputationException(
                AuditHashComputationException.Reason.HASH_ALGORITHM_NOT_AVAILABLE,
                "SHA-256 algorithm not available", e);
        }
    }

    public record HashChainResult(String previousHash, String hash) {
    }

    public interface HashableEvent {
        String getEventId();
    }
}
