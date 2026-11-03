package ru.ildar.schoolpoint.media.application.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import ru.ildar.schoolpoint.media.application.dto.AdminMediaAssetRegistryItem;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;
import ru.ildar.schoolpoint.user.application.port.out.UserQueryPort;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminMediaAssetRegistryServiceTest {

    private static final Pageable PAGEABLE = PageRequest.of(0, 20);

    @Mock
    private MediaAssetRepository mediaAssetRepository;

    @Mock
    private UserQueryPort userQueryPort;

    @Mock
    private ru.ildar.schoolpoint.education.infrastructure.repository.AdminExerciseAudioDocumentRepository adminExerciseAudioDocumentRepository;

    @Mock
    private ru.ildar.schoolpoint.education.infrastructure.repository.AdminPdfExerciseDocumentRepository adminPdfExerciseDocumentRepository;

    @Mock
    private ru.ildar.schoolpoint.education.infrastructure.repository.LessonDocumentRepository lessonDocumentRepository;

    @InjectMocks
    private AdminMediaAssetRegistryService service;

    @Test
    void enrichesPageItemsWithAuthorLoginsInOneBatch() {
        AdminMediaAssetRegistryItem first = item(1L, 10L);
        AdminMediaAssetRegistryItem second = item(2L, 20L);
        AdminMediaAssetRegistryItem duplicateAuthor = item(3L, 10L);
        AdminMediaAssetRegistryItem noAuthor = item(4L, null);
        Page<AdminMediaAssetRegistryItem> page =
                new PageImpl<>(List.of(first, second, duplicateAuthor, noAuthor));

        when(mediaAssetRepository.findAdminAudioRegistry(AssetType.AUDIO, "", PAGEABLE)).thenReturn(page);
        when(userQueryPort.findUsernamesByIds(Set.of(10L, 20L)))
                .thenReturn(Map.of(10L, "alice", 20L, "bob"));

        Page<AdminMediaAssetRegistryItem> result =
                service.getRegistry(AssetType.AUDIO, "", PAGEABLE);

        assertThat(result.getContent()).hasSize(4);
        assertThat(first.getCreatedByLogin()).isEqualTo("alice");
        assertThat(second.getCreatedByLogin()).isEqualTo("bob");
        assertThat(duplicateAuthor.getCreatedByLogin()).isEqualTo("alice");
        assertThat(noAuthor.getCreatedByLogin()).isNull();

        assertThat(first.getCreatedById()).isEqualTo(10L);
        assertThat(second.getCreatedById()).isEqualTo(20L);
        assertThat(noAuthor.getCreatedById()).isNull();

        verify(userQueryPort, times(1)).findUsernamesByIds(Set.of(10L, 20L));
    }

    @Test
    void leavesLoginNullWhenAuthorIsNotFound() {
        AdminMediaAssetRegistryItem item = item(1L, 99L);
        when(mediaAssetRepository.findAdminAudioRegistry(AssetType.AUDIO, "", PAGEABLE))
                .thenReturn(new PageImpl<>(List.of(item)));
        when(userQueryPort.findUsernamesByIds(Set.of(99L))).thenReturn(Map.of());

        service.getRegistry(AssetType.AUDIO, "", PAGEABLE);

        assertThat(item.getCreatedByLogin()).isNull();
        assertThat(item.getCreatedById()).isEqualTo(99L);
        verify(userQueryPort, times(1)).findUsernamesByIds(Set.of(99L));
    }

    @Test
    void skipsUserLookupForEmptyPage() {
        when(mediaAssetRepository.findAdminAudioRegistry(AssetType.AUDIO, "", PAGEABLE))
                .thenReturn(Page.empty(PAGEABLE));

        Page<AdminMediaAssetRegistryItem> result =
                service.getRegistry(AssetType.AUDIO, "", PAGEABLE);

        assertThat(result).isEmpty();
        verifyNoInteractions(userQueryPort);
    }

    @Test
    void skipsUserLookupWhenAllCreatedByAreNull() {
        AdminMediaAssetRegistryItem first = item(1L, null);
        AdminMediaAssetRegistryItem second = item(2L, null);
        when(mediaAssetRepository.findAdminAudioRegistry(AssetType.AUDIO, "", PAGEABLE))
                .thenReturn(new PageImpl<>(List.of(first, second)));

        service.getRegistry(AssetType.AUDIO, "", PAGEABLE);

        assertThat(first.getCreatedByLogin()).isNull();
        assertThat(second.getCreatedByLogin()).isNull();
        verifyNoInteractions(userQueryPort);
    }

    private static AdminMediaAssetRegistryItem item(Long id, Long createdById) {
        return new AdminMediaAssetRegistryItem(
                id,
                "file-" + id + ".pdf",
                "storage-key-" + id,
                createdById,
                null,
                false,
                Instant.parse("2026-01-01T00:00:00Z"),
                null,
                1024L,
                "application/pdf",
                "ACTIVE",
                null,
                null,
                null,
                new java.util.ArrayList<>(),
                0,
                new java.util.ArrayList<>(),
                null, null, null
        );
    }
}
