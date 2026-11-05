package ru.ildar.schoolpoint.media.integration;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import ru.ildar.schoolpoint.support.AbstractPostgresIntegrationTest;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("DB Constraint: partial unique index uq_media_asset_active_deletion_job")
class DeletionJobActiveIndexConstraintTest extends AbstractPostgresIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private void insertJob(Long mediaAssetId, String status, String reason) {
        jdbcTemplate.update(
                "INSERT INTO media_asset_deletion_jobs (id, media_asset_id, status, reason, initiated_by, created_at, updated_at) "
                        + "VALUES ('" + UUID.randomUUID() + "', "
                        + mediaAssetId + ", '" + status + "', '" + reason + "', 'admin', NOW(), NOW())");
    }

    @Test
    @DisplayName("second PENDING for same media_asset is rejected by DB constraint")
    void secondPendingForSameMediaAssetRejected() {
        insertJob(100L, "PENDING", "r1");
        assertThatThrownBy(() -> insertJob(100L, "PENDING", "r2"))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        Long count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM media_asset_deletion_jobs WHERE media_asset_id = 100 AND status = 'PENDING'",
                Long.class);
        assertThat(count).isEqualTo(1L);
    }

    @Test
    @DisplayName("second BLOCKED for same media_asset is rejected by DB constraint")
    void secondBlockedForSameMediaAssetRejected() {
        insertJob(101L, "BLOCKED", "reason");
        assertThatThrownBy(() -> insertJob(101L, "BLOCKED", "new reason"))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    @Test
    @DisplayName("second FAILED for same media_asset is rejected by DB constraint")
    void secondFailedForSameMediaAssetRejected() {
        insertJob(102L, "FAILED", "err");
        assertThatThrownBy(() -> insertJob(102L, "FAILED", "retry err"))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    @Test
    @DisplayName("COMPLETED does not prevent new Job creation")
    void completedDoesNotBlockNewJob() {
        insertJob(999L, "COMPLETED", "REDUNDANT");
        jdbcTemplate.update(
                "INSERT INTO media_asset_deletion_jobs (id, media_asset_id, status, reason, initiated_by, created_at, updated_at) "
                        + "VALUES ('" + UUID.randomUUID() + "', 999, 'PENDING', 'new', 'admin', NOW(), NOW())");
    }

    @Test
    @DisplayName("different media assets can have independent active jobs")
    void differentAssetsIndependent() {
        insertJob(1L, "PENDING", "a");
        insertJob(2L, "PENDING", "b");
    }

    @Test
    @DisplayName("active index definition includes all five blocking statuses")
    void indexDefinitionHasBlockingStatuses() {
        String def = jdbcTemplate.query(
                "SELECT pg_get_indexdef('uq_media_asset_active_deletion_job'::regclass)",
                (rs, i) -> rs.getString(1)).get(0);
        String[] parts = {"PENDING", "DEPENDENCIES_CLEANED", "FILE_DELETED", "BLOCKED", "FAILED"};
        for (String s : parts) {
            assertThat(def).contains(s);
        }
        assertThat(def).doesNotContain("COMPLETED");
    }
}
