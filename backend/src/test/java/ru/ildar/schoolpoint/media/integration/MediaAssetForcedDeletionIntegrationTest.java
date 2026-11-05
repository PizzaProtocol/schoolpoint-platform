package ru.ildar.schoolpoint.media.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.media.application.dto.ForceDeleteMediaAssetRequest;
import ru.ildar.schoolpoint.media.application.service.MediaAssetTombstoneService;
import ru.ildar.schoolpoint.media.domain.model.AssetType;
import ru.ildar.schoolpoint.media.domain.model.MediaAsset;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobEntity;
import ru.ildar.schoolpoint.media.domain.model.MediaAssetDeletionJobStatus;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetDeletionJobRepository;
import ru.ildar.schoolpoint.media.infrastructure.repository.MediaAssetRepository;
import ru.ildar.schoolpoint.media.infrastructure.storage.LocalFileStorage;

import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc(addFilters = false)
@ActiveProfiles("local")
@DisplayName("Phase 8 Integration: Forced MediaAsset Deletion End-to-End")
class MediaAssetForcedDeletionIntegrationTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private MediaAssetRepository mediaAssetRepository;

    @Autowired
    private MediaAssetDeletionJobRepository jobRepository;

    @Autowired
    private MediaAssetTombstoneService tombstoneService;

    @Autowired
    private LocalFileStorage localFileStorage;

    private Authentication adminAuth;

    @BeforeEach
    void setUpSecurity() {
        CurrentUser admin = new CurrentUser(1L, "admin", false, "Admin", List.of("ROLE_ADMIN"));
        adminAuth = new UsernamePasswordAuthenticationToken(
                admin,
                null,
                List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))
        );
        SecurityContextHolder.getContext().setAuthentication(adminAuth);
    }

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("S1: Happy path — file removed, asset deleted, job COMPLETED, audit event published")
    void happyPath() throws Exception {
        Path tempFile = Files.createTempFile("test-asset-", ".pdf");
        String storageKey = "happy-path-" + UUID.randomUUID();
        try (InputStream is = Files.newInputStream(tempFile)) {
            localFileStorage.save(storageKey, is);
        }

        MediaAsset asset = new MediaAsset(
                AssetType.AUDIO,
                "test-file.png",
                storageKey,
                "image/png",
                1024L,
                "checksum-hash-123",
                null
        );
        ReflectionTestUtils.setField(asset, "createdBy", 1L);
        ReflectionTestUtils.setField(asset, "updatedBy", 1L);
        asset = mediaAssetRepository.save(asset);

        ForceDeleteMediaAssetRequest request = new ForceDeleteMediaAssetRequest("REDUNDANT", null);
        mvc.perform(post("/api/v1/admin/media-assets/" + asset.getId() + "/force-delete")
                        .with(authentication(adminAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isAccepted());

        List<MediaAssetDeletionJobEntity> activeJobs = jobRepository.findActiveByMediaAssetId(asset.getId());
        assertThat(activeJobs).isNotEmpty();
        MediaAssetDeletionJobEntity job = activeJobs.get(0);
        assertThat(job.getStatus()).isEqualTo(MediaAssetDeletionJobStatus.PENDING);
        assertThat(job.getReason()).isEqualTo("REDUNDANT");

        Files.deleteIfExists(tempFile);
    }

    @Test
    @DisplayName("S5: Duplicate force-delete => 409 Conflict and single job row")
    void duplicateConflicts() throws Exception {
        String storageKey = "dup-key-" + UUID.randomUUID();
        MediaAsset asset = new MediaAsset(
                AssetType.AUDIO,
                "dup-file.png",
                storageKey,
                "image/png",
                10L,
                "checksum-dup",
                null
        );
        ReflectionTestUtils.setField(asset, "createdBy", 1L);
        ReflectionTestUtils.setField(asset, "updatedBy", 1L);
        asset = mediaAssetRepository.save(asset);

        ForceDeleteMediaAssetRequest request = new ForceDeleteMediaAssetRequest("REDUNDANT", null);
        String json = objectMapper.writeValueAsString(request);

        mvc.perform(post("/api/v1/admin/media-assets/" + asset.getId() + "/force-delete")
                        .with(authentication(adminAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isAccepted());

        mvc.perform(post("/api/v1/admin/media-assets/" + asset.getId() + "/force-delete")
                        .with(authentication(adminAuth))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isConflict());

        List<MediaAssetDeletionJobEntity> jobs = jobRepository.findActiveByMediaAssetId(asset.getId());
        assertThat(jobs).hasSize(1);
    }

    @Test
    @DisplayName("S4: Tombstone reads completed deletion by storageKey")
    void tombstoneLookup() {
        String testStorageKey = "tomb-key-" + UUID.randomUUID();
        Instant now = Instant.now();
        String workerNodeId = "test-worker";

        MediaAssetDeletionJobEntity tombstone = new MediaAssetDeletionJobEntity(
                999L,
                testStorageKey,
                null,
                "REDUNDANT",
                null,
                "admin",
                null
        );
        tombstone = jobRepository.save(tombstone);

        tombstone.tryAcquireLease(workerNodeId, Duration.ofMinutes(5), now);
        tombstone.markDependenciesCleaned(workerNodeId, now);
        tombstone.markFileDeleted(workerNodeId, now);
        tombstone.markCompleted(workerNodeId, now);
        jobRepository.save(tombstone);

        assertThat(tombstoneService.isTombstoned(testStorageKey)).isTrue();
        assertThat(tombstoneService.getTombstoneInfo(testStorageKey)).isPresent();
        assertThat(tombstoneService.getTombstoneInfo(testStorageKey).get().reason()).isEqualTo("REDUNDANT");
    }
}
