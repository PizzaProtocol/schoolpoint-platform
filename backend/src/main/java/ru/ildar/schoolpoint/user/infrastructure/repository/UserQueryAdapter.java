package ru.ildar.schoolpoint.user.infrastructure.repository;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.user.application.port.out.UserQueryPort;
import ru.ildar.schoolpoint.user.infrastructure.projection.UsernameProjection;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Adapter implementing {@link UserQueryPort} via a single batch query.
 */
@Component
@RequiredArgsConstructor
public class UserQueryAdapter implements UserQueryPort {

    private final UserRepository userRepository;

    @Override
    public Map<Long, String> findUsernamesByIds(Collection<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            return Map.of();
        }

        Set<Long> distinctIds = userIds.stream()
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (distinctIds.isEmpty()) {
            return Map.of();
        }

        Map<Long, String> usernames = new HashMap<>(distinctIds.size());
        for (UsernameProjection row : userRepository.findUsernamesByIds(distinctIds)) {
            if (row.getId() != null && row.getUsername() != null) {
                usernames.put(row.getId(), row.getUsername());
            }
        }
        return usernames;
    }

    @Override
    public Map<Long, String> findDisplayNamesByIds(Collection<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            return Map.of();
        }

        Set<Long> distinctIds = userIds.stream()
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (distinctIds.isEmpty()) {
            return Map.of();
        }

        Map<Long, String> displayNames = new HashMap<>(distinctIds.size());
        for (Object[] row : userRepository.findDisplayNamesByIds(distinctIds)) {
            Long id = (Long) row[0];
            String displayName = row[1] != null ? row[1].toString() : null;
            if (displayName != null) {
                displayNames.put(id, displayName);
            }
        }
        return displayNames;
    }
}
