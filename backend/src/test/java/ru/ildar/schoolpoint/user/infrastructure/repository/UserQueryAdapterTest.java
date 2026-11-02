package ru.ildar.schoolpoint.user.infrastructure.repository;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.user.infrastructure.projection.UsernameProjection;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserQueryAdapterTest {

    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private UserQueryAdapter adapter;

    @Test
    void returnsEmptyMapAndSkipsQueryForNullInput() {
        Map<Long, String> result = adapter.findUsernamesByIds(null);

        assertThat(result).isEmpty();
        verifyNoInteractions(userRepository);
    }

    @Test
    void returnsEmptyMapAndSkipsQueryForEmptyInput() {
        Map<Long, String> result = adapter.findUsernamesByIds(List.of());

        assertThat(result).isEmpty();
        verifyNoInteractions(userRepository);
    }

    @Test
    void returnsEmptyMapAndSkipsQueryWhenAllIdsAreNull() {
        Map<Long, String> result = adapter.findUsernamesByIds(java.util.Arrays.asList(null, null));

        assertThat(result).isEmpty();
        verifyNoInteractions(userRepository);
    }

    @Test
    void resolvesUsernamesInSingleQueryAndOmitsUnknownOrNullUsernames() {
        Set<Long> expectedIds = Set.of(1L, 2L, 3L);
        when(userRepository.findUsernamesByIds(expectedIds)).thenReturn(List.of(
                new Row(1L, "alice"),
                new Row(3L, null)
        ));

        Map<Long, String> result = adapter.findUsernamesByIds(
                java.util.Arrays.asList(1L, 2L, 3L, null, 1L)
        );

        assertThat(result).containsExactlyInAnyOrderEntriesOf(Map.of(1L, "alice"));
        verify(userRepository, times(1)).findUsernamesByIds(expectedIds);
        verify(userRepository, never()).findUsernamesByIds(Set.of());
    }

    @Test
    void returnsEmptyMapWhenRepositoryFindsNoMatchingUsers() {
        when(userRepository.findUsernamesByIds(Set.of(42L))).thenReturn(List.of());

        Map<Long, String> result = adapter.findUsernamesByIds(List.of(42L));

        assertThat(result).isEmpty();
        verify(userRepository, times(1)).findUsernamesByIds(Set.of(42L));
    }

    private record Row(Long id, String username) implements UsernameProjection {
        @Override
        public Long getId() {
            return id;
        }

        @Override
        public String getUsername() {
            return username;
        }
    }
}
