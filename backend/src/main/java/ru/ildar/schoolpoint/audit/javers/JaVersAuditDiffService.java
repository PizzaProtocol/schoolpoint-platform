package ru.ildar.schoolpoint.audit.javers;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.javers.core.Javers;
import org.javers.core.diff.Diff;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.audit.dsl.AuditDiffService;
import ru.ildar.schoolpoint.audit.model.ContentDetails;

import java.util.List;
import java.util.Map;

/**
 * Реализация AuditDiffService на базе JaVers.
 *
 * <p>Единственная точка вычисления изменений между объектами.
 * JaVers используется как промышленный Diff Engine вместо самописного
 * Reflection-кода.
 *
 * <p>Потокобезопасна. Использует один экземпляр JaVers.
 */
@Service
public class JaVersAuditDiffService implements AuditDiffService {

    private static final Logger log = LoggerFactory.getLogger(JaVersAuditDiffService.class);

    private final Javers javers;
    private final AuditChangeMapper changeMapper;
    private final ObjectMapper objectMapper;

    public JaVersAuditDiffService(Javers javers,
                                   AuditChangeMapper changeMapper,
                                   ObjectMapper objectMapper) {
        this.javers = javers;
        this.changeMapper = changeMapper;
        this.objectMapper = objectMapper;
    }

    @Override
    public List<ContentDetails.FieldChange> compare(Object before, Object after) {
        if (before == null && after == null) return List.of();
        if (before == null) {
            return List.of(new ContentDetails.FieldChange(
                resolveType(after), null, after));
        }
        if (after == null) {
            return List.of(new ContentDetails.FieldChange(
                resolveType(before), before, null));
        }

        try {
            Diff diff = javers.compare(before, after);
            List<org.javers.core.diff.Change> changes = diff.getChanges();
            return changeMapper.toFieldChanges(changes);
        } catch (Exception e) {
            log.warn("JA VERS_COMPARE_FAILED between {} and {}: {}",
                before.getClass().getSimpleName(), after.getClass().getSimpleName(), e.getMessage());
            return List.of(new ContentDetails.FieldChange(
                ".",
                "<diff_error>", "<diff_error>"
            ));
        }
    }

    @Override
    public Map<String, Object> snapshot(Object entity) {
        if (entity == null) return Map.of();
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> result = objectMapper.convertValue(entity, Map.class);
            return result != null ? result : Map.of();
        } catch (Exception e) {
            log.warn("JA VERS_SNAPSHOT_FAILED for {}: {}",
                entity.getClass().getSimpleName(), e.getMessage());
            return Map.of();
        }
    }

    private static String resolveType(Object obj) {
        if (obj == null) return "null";
        Class<?> cls = obj.getClass();
        if (cls.isAnonymousClass()) return cls.getSuperclass().getSimpleName();
        if (cls.isSynthetic()) return cls.getSuperclass().getSimpleName();
        return cls.getSimpleName();
    }
}
