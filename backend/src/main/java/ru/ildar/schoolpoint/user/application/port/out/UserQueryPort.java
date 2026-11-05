package ru.ildar.schoolpoint.user.application.port.out;

import java.util.Collection;
import java.util.Map;

/**
 * Outbound application contract for batch user lookups.
 *
 * <p>Exists so other modules (e.g. the media registry) can enrich DTOs with
 * user logins without depending on {@code UserRepository} or issuing one
 * query per row (N+1). Implementations MUST resolve the whole batch in a
 * single query.
 */
public interface UserQueryPort {

    /**
     * Batch-resolves usernames for the given user ids.
     *
     * <p>Semantics:
     * <ul>
     *   <li>{@code null} or empty input returns an empty map without querying
     *       the database;</li>
     *   <li>{@code null} elements are ignored;</li>
     *   <li>only existing users with a non-null username are present in the
     *       result — callers must treat missing ids as unknown.</li>
     * </ul>
     *
     * @param userIds user ids to resolve; may be {@code null}
     * @return map of {@code userId -> username}, possibly empty; never {@code null}
     */
    Map<Long, String> findUsernamesByIds(Collection<Long> userIds);

    /**
     * Batch-resolves display names (ФИО / отображаемое имя) for the given user ids.
     *
     * <p>Semantics:
     * <ul>
     *   <li>{@code null} or empty input returns an empty map without querying
     *       the database;</li>
     *   <li>{@code null} elements are ignored;</li>
     *   <li>only existing users with a non-null display name are present in the
     *       result — callers must treat missing ids as unknown.</li>
     * </ul>
     *
     * @param userIds user ids to resolve; may be {@code null}
     * @return map of {@code userId -> displayName}, possibly empty; never {@code null}
     */
    Map<Long, String> findDisplayNamesByIds(Collection<Long> userIds);
}
