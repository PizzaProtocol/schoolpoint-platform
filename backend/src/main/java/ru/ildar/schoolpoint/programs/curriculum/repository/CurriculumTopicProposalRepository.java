package ru.ildar.schoolpoint.programs.curriculum.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumTopicProposalEntity;
import ru.ildar.schoolpoint.programs.curriculum.enums.CurriculumTopicProposalStatus;

import java.util.Collection;
import java.util.List;

public interface CurriculumTopicProposalRepository
        extends JpaRepository<CurriculumTopicProposalEntity, Long>,
                JpaSpecificationExecutor<CurriculumTopicProposalEntity> {

    List<CurriculumTopicProposalEntity> findByCreatedByOrderByCreatedAtDesc(Long createdBy);

    boolean existsByCurriculumGradeSubjectIdAndNameIgnoreCaseAndStatusIn(
            Long curriculumGradeSubjectId, String name,
            Collection<CurriculumTopicProposalStatus> statuses);
}
