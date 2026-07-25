package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.CurriculumCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.CurriculumResponse;
import ru.ildar.schoolpoint.education.application.dto.CurriculumUpdateRequest;
import ru.ildar.schoolpoint.education.application.mapper.CurriculumMapper;
import ru.ildar.schoolpoint.education.domain.model.Curriculum;
import ru.ildar.schoolpoint.education.domain.model.CurriculumStatus;
import ru.ildar.schoolpoint.education.domain.model.GradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationCurriculumRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationGradeSubjectRepository;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CurriculumService {

    private static final String RESOURCE_TYPE = "CURRICULUM";

    private final EducationCurriculumRepository curriculumRepository;
    private final EducationGradeSubjectRepository gradeSubjectRepository;
    private final CurriculumMapper curriculumMapper;
    private final Audit audit;

    public Page<CurriculumResponse> search(String search, Pageable pageable) {
        return curriculumRepository.search(search, pageable)
                .map(curriculumMapper::toResponse);
    }

    public Page<CurriculumResponse> findByGradeSubject(Long gradeSubjectId, Pageable pageable) {
        return curriculumRepository.findByGradeSubjectIdAndIsDeletedFalse(gradeSubjectId, pageable)
                .map(curriculumMapper::toResponse);
    }

    public Page<CurriculumResponse> findByProgram(Long programId, Pageable pageable) {
        return curriculumRepository.findByProgramId(programId, pageable)
                .map(curriculumMapper::toResponse);
    }

    public CurriculumResponse findById(Long id) {
        return curriculumMapper.toResponse(getCurriculum(id));
    }

    @Transactional
    public CurriculumResponse create(CurriculumCreateRequest request, Long userId) {
        GradeSubject gradeSubject = gradeSubjectRepository.findByIdAndIsDeletedFalse(request.getGradeSubjectId())
                .orElseThrow(() -> new NotFoundException("GradeSubject not found: " + request.getGradeSubjectId()));

        Curriculum curriculum = new Curriculum(
            gradeSubject,
            request.getGradeLevel(),
            request.getTitle(),
            request.getHours(),
            request.getSortOrder(),
            userId
        );

        Curriculum saved = curriculumRepository.save(curriculum);
        log.info("CURRICULUM_CREATED id={} title={}", saved.getId(), saved.getTitle());

        audit.record()
            .custom(AuditEventType.CURRICULUM_CREATED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.created(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return curriculumMapper.toResponse(saved);
    }

    @Transactional
    public CurriculumResponse update(Long id, CurriculumUpdateRequest request, Long userId) {
        Curriculum curriculum = getCurriculum(id);

        curriculum.update(
            request.getGradeLevel(),
            request.getTitle(),
            request.getHours(),
            request.getSortOrder(),
            userId
        );

        Curriculum saved = curriculumRepository.save(curriculum);
        log.info("CURRICULUM_UPDATED id={}", saved.getId());

        audit.record()
            .custom(AuditEventType.CURRICULUM_UPDATED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return curriculumMapper.toResponse(saved);
    }

    @Transactional
    public void delete(Long id, Long userId) {
        Curriculum curriculum = getCurriculum(id);

        curriculum.markDeleted(userId);
        curriculumRepository.save(curriculum);
        log.info("CURRICULUM_DELETED id={}", id);

        audit.record()
            .custom(AuditEventType.CURRICULUM_DELETED, RESOURCE_TYPE, String.valueOf(id), curriculum.getTitle(),
                    ContentDetails.deleted(RESOURCE_TYPE, String.valueOf(id), curriculum.getTitle()))
            .by(userId, null, null, null)
            .commit();
    }

    @Transactional
    public CurriculumResponse publish(Long id, Long userId) {
        Curriculum curriculum = getCurriculum(id);

        if (curriculum.getStatus() == CurriculumStatus.PUBLISHED) {
            throw new BusinessException("Curriculum is already published: " + id);
        }
        if (curriculum.getStatus() == CurriculumStatus.ARCHIVED) {
            throw new BusinessException("Cannot publish archived curriculum: " + id);
        }

        curriculum.publish(userId);
        Curriculum saved = curriculumRepository.save(curriculum);
        log.info("CURRICULUM_PUBLISHED id={}", saved.getId());

        audit.record()
            .custom(AuditEventType.CURRICULUM_PUBLISHED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return curriculumMapper.toResponse(saved);
    }

    @Transactional
    public CurriculumResponse archive(Long id, Long userId) {
        Curriculum curriculum = getCurriculum(id);

        if (curriculum.getStatus() == CurriculumStatus.ARCHIVED) {
            throw new BusinessException("Curriculum is already archived: " + id);
        }

        curriculum.archive(userId);
        Curriculum saved = curriculumRepository.save(curriculum);
        log.info("CURRICULUM_ARCHIVED id={}", saved.getId());

        audit.record()
            .custom(AuditEventType.CURRICULUM_ARCHIVED, RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle(),
                    ContentDetails.updated(RESOURCE_TYPE, String.valueOf(saved.getId()), saved.getTitle()))
            .by(userId, null, null, null)
            .commit();

        return curriculumMapper.toResponse(saved);
    }

    private Curriculum getCurriculum(Long id) {
        return curriculumRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Curriculum not found: " + id));
    }
}
