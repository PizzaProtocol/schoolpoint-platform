package ru.ildar.schoolpoint.education.infrastructure.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.audio.ExerciseAudioDocumentEntity;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

@Repository
public interface AdminExerciseAudioDocumentRepository extends JpaRepository<ExerciseAudioDocumentEntity, UUID>, JpaSpecificationExecutor<ExerciseAudioDocumentEntity> {

    @Query("SELECT d FROM ExerciseAudioDocumentEntity d WHERE d.mediaAsset.id IN :mediaAssetIds AND d.isDeleted = false")
    List<ExerciseAudioDocumentEntity> findActiveByMediaAssetIds(@Param("mediaAssetIds") Collection<Long> mediaAssetIds);
}
