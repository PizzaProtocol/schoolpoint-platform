package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("MediaAssetOwnershipGuard: cross-lesson доступ к asset'ам")
class MediaAssetOwnershipGuardTest {

    private static final Long LESSON_ID = 10L;
    private static final String OWN_KEY = "11111111-1111-1111-1111-111111111111";
    private static final String FOREIGN_KEY = "99999999-9999-9999-9999-999999999999";

    @Mock
    private MediaAssetRepository mediaAssetRepository;

    private MediaAssetOwnershipGuard guard;

    @BeforeEach
    void setUp() {
        guard = new MediaAssetOwnershipGuard(mediaAssetRepository);
    }

    @Test
    @DisplayName("Все ссылки принадлежат уроку → ок")
    void ownedKeysPass() {
        when(mediaAssetRepository.existsByStorageKeyAndLessonIdAndIsDeletedFalse(OWN_KEY, LESSON_ID))
                .thenReturn(true);

        assertThatCode(() -> guard.assertOwnedByLesson(LESSON_ID, List.of(OWN_KEY)))
                .doesNotThrowAnyException();
    }

    @Test
    @DisplayName("Ссылка на asset другого урока → BusinessException")
    void foreignKeyRejected() {
        when(mediaAssetRepository.existsByStorageKeyAndLessonIdAndIsDeletedFalse(FOREIGN_KEY, LESSON_ID))
                .thenReturn(false);

        assertThatThrownBy(() -> guard.assertOwnedByLesson(LESSON_ID, List.of(FOREIGN_KEY)))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("not owned");
    }

    @Test
    @DisplayName("Пустой список ссылок — проверка пропускается")
    void emptyKeysPass() {
        assertThatCode(() -> guard.assertOwnedByLesson(LESSON_ID, List.of()))
                .doesNotThrowAnyException();
        verify(mediaAssetRepository, never()).existsByStorageKeyAndLessonIdAndIsDeletedFalse(
                org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyLong());
    }
}