package ru.ildar.schoolpoint.programs.curriculum.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradePatchRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradeRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumGradeResponse;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumEntity;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumGradeEntity;
import ru.ildar.schoolpoint.programs.curriculum.repository.CurriculumGradeRepository;
import ru.ildar.schoolpoint.programs.curriculum.repository.CurriculumGradeSubjectRepository;
import ru.ildar.schoolpoint.programs.curriculum.repository.ProgramCurriculumRepository;

import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class CurriculumGradeService {

    private final CurriculumGradeRepository gradeRepository;
    private final CurriculumGradeSubjectRepository curriculumGradeSubjectRepository;
    private final ProgramCurriculumRepository programCurriculumRepository;
    private final GradeLevelRepository gradeLevelRepository;
    private final Audit audit;

    @Transactional(readOnly = true)
    public CurriculumGradeResponse findById(Long id) {
        CurriculumGradeEntity entity = gradeRepository.findDetailedById(id)
                .orElseThrow(() -> new NotFoundException("Curriculum grade not found: " + id));
        return toResponse(entity);
    }

    @Transactional(readOnly = true)
    public List<CurriculumGradeResponse> findByCurriculumId(Long curriculumId) {
        log.debug("CurriculumGradeService.findByCurriculumId({}) called", curriculumId);
        List<CurriculumGradeEntity> entities = gradeRepository
                .findAllByCurriculumIdOrderBySortOrderAscGradeLevelLevelAsc(curriculumId);
        log.debug("Found {} entities for curriculumId={}", entities.size(), curriculumId);
        List<CurriculumGradeResponse> result = entities.stream()
                .map(this::toResponse)
                .toList();
        log.debug("Returning {} CurriculumGradeResponse DTOs", result.size());
        return result;
    }

    @Transactional
    public CurriculumGradeResponse create(CurriculumGradeRequest request, CurrentUser currentUser) {
        CurriculumEntity curriculum = programCurriculumRepository.findById(request.curriculumId())
                .orElseThrow(() -> new NotFoundException("Curriculum not found: " + request.curriculumId()));

        GradeLevelEntity gradeLevel = getGradeLevel(request.gradeLevelId());
        validateUniqueGradeLevel(request.curriculumId(), null, request.gradeLevelId());

        int sortOrder = request.sortOrder() != null
                ? request.sortOrder()
                : determineNextSortOrder(request.curriculumId());

        CurriculumGradeEntity entity = new CurriculumGradeEntity(curriculum, gradeLevel, sortOrder);
        CurriculumGradeEntity saved = gradeRepository.save(entity);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_CREATED, "CURRICULUM_GRADE", saved.getId().toString(), gradeLevel.getName(),
                    ContentDetails.created("CURRICULUM_GRADE", saved.getId().toString(), gradeLevel.getName()))
            .commit();

        log.info("Curriculum grade created: id={}, gradeLevel={}, curriculumId={}",
                saved.getId(), gradeLevel.getName(), request.curriculumId());

        return toResponse(saved);
    }

    @Transactional
    public CurriculumGradeResponse update(Long id, CurriculumGradeRequest request, CurrentUser currentUser) {
        CurriculumGradeEntity entity = gradeRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Curriculum grade not found: " + id));

        if (!entity.getCurriculum().getId().equals(request.curriculumId())) {
            throw new BusinessException("Cannot change curriculum of a grade");
        }

        GradeLevelEntity gradeLevel = getGradeLevel(request.gradeLevelId());
        validateUniqueGradeLevel(request.curriculumId(), entity.getGradeLevel().getId(), request.gradeLevelId());

        entity.updateGradeLevel(gradeLevel);
        if (request.sortOrder() != null) {
            entity.reorder(request.sortOrder());
        }
        CurriculumGradeEntity saved = gradeRepository.save(entity);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_UPDATED, "CURRICULUM_GRADE", saved.getId().toString(), gradeLevel.getName(),
                    ContentDetails.updated("CURRICULUM_GRADE", saved.getId().toString(), gradeLevel.getName()))
            .commit();

        log.info("Curriculum grade updated: id={}, gradeLevel={}",
                saved.getId(), gradeLevel.getName());

        return toResponse(saved);
    }

    @Transactional
    public CurriculumGradeResponse patch(Long id, CurriculumGradePatchRequest request, CurrentUser currentUser) {
        CurriculumGradeEntity entity = gradeRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Curriculum grade not found: " + id));

        if (request.gradeLevelId() != null) {
            GradeLevelEntity gradeLevel = getGradeLevel(request.gradeLevelId());
            validateUniqueGradeLevel(entity.getCurriculum().getId(), entity.getGradeLevel().getId(), request.gradeLevelId());
            entity.updateGradeLevel(gradeLevel);
        }

        if (request.sortOrder() != null) {
            entity.reorder(request.sortOrder());
        }

        CurriculumGradeEntity saved = gradeRepository.save(entity);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_UPDATED, "CURRICULUM_GRADE", saved.getId().toString(), saved.getGradeLevel().getName(),
                    ContentDetails.updated("CURRICULUM_GRADE", saved.getId().toString(), saved.getGradeLevel().getName()))
            .commit();

        log.info("Curriculum grade patched: id={}", saved.getId());

        return toResponse(saved);
    }

    @Transactional
    public void delete(Long id, CurrentUser currentUser) {
        CurriculumGradeEntity entity = gradeRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Curriculum grade not found: " + id));

        curriculumGradeSubjectRepository.deleteByCurriculumGradeId(id);
        gradeRepository.deleteById(id);

        audit.record()
            .custom(AuditEventType.CURRICULUM_GRADE_DELETED, "CURRICULUM_GRADE", id.toString(), entity.getGradeLevel().getName(),
                    ContentDetails.deleted("CURRICULUM_GRADE", id.toString(), entity.getGradeLevel().getName()))
            .commit();

        log.info("Curriculum grade deleted: id={}, gradeLevel={}",
                id, entity.getGradeLevel().getName());
    }

    private GradeLevelEntity getGradeLevel(Long gradeLevelId) {
        return gradeLevelRepository.findById(gradeLevelId)
                .orElseThrow(() -> new NotFoundException("Grade level not found: " + gradeLevelId));
    }

    private void validateUniqueGradeLevel(Long curriculumId, Long currentGradeLevelId, Long newGradeLevelId) {
        if (currentGradeLevelId != null && currentGradeLevelId.equals(newGradeLevelId)) {
            return;
        }
        if (gradeRepository.existsByCurriculumIdAndGradeLevelId(curriculumId, newGradeLevelId)) {
            throw new BusinessException("This grade level is already added to this curriculum");
        }
    }

    private int determineNextSortOrder(Long curriculumId) {
        return gradeRepository.findMaxSortOrderByCurriculumId(curriculumId)
                .map(max -> max + 1)
                .orElse(0);
    }

    private CurriculumGradeResponse toResponse(CurriculumGradeEntity entity) {
        return new CurriculumGradeResponse(
                entity.getId(),
                entity.getCurriculum().getId(),
                entity.getCurriculum().getName(),
                entity.getGradeLevel().getId(),
                entity.getGradeLevel().getName(),
                entity.getGradeLevel().getLevel(),
                entity.getSortOrder(),
                entity.isActive(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }
}
