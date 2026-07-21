package ru.ildar.schoolpoint.cmf.infrastructure.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.cmf.domain.enums.ContentType;
import ru.ildar.schoolpoint.cmf.domain.model.ContentSnapshot;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ContentSnapshotRepository extends JpaRepository<ContentSnapshot, UUID> {

    Optional<ContentSnapshot> findBySnapshotId(UUID snapshotId);

    @Query("SELECT cs FROM ContentSnapshot cs WHERE cs.contentType = :contentType AND cs.contentId = :contentId " +
           "ORDER BY cs.versionNumber DESC")
    List<ContentSnapshot> findByContentTypeAndContentIdOrderByVersionNumberDesc(
        @Param("contentType") ContentType contentType,
        @Param("contentId") Long contentId
    );

    Page<ContentSnapshot> findByContentTypeAndContentId(
        ContentType contentType, Long contentId, Pageable pageable
    );

    Optional<ContentSnapshot> findByContentTypeAndContentIdAndVersionNumber(
        ContentType contentType, Long contentId, Integer versionNumber
    );

    @Query("SELECT MAX(cs.versionNumber) FROM ContentSnapshot cs WHERE cs.contentType = :contentType AND cs.contentId = :contentId")
    Optional<Integer> findMaxVersionNumber(
        @Param("contentType") ContentType contentType,
        @Param("contentId") Long contentId
    );

    boolean existsByContentTypeAndContentIdAndVersionNumber(
        ContentType contentType, Long contentId, Integer versionNumber
    );
}
