package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.exception.ResourceHasActiveChildrenException;
import ru.ildar.schoolpoint.education.application.dto.CurriculumCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.CurriculumRestoreRequest;
import ru.ildar.schoolpoint.education.application.dto.CurriculumResponse;
import ru.ildar.schoolpoint.education.application.dto.CurriculumUpdateRequest;
import ru.ildar.schoolpoint.education.application.mapper.CurriculumMapper;
import ru.ildar.schoolpoint.education.domain.model.Curriculum;
import ru.ildar.schoolpoint.education.domain.model.CurriculumStatus;
import ru.ildar.schoolpoint.education.domain.model.ProgramGradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationCurriculumRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationProgramRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CurriculumService {

    private static final String RESOURCE_TYPE = "CURRICULUM";

    private final EducationCurriculumRepository curriculumRepository;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final EducationProgramRepository programRepository;
    private final EducationTopicRepository topicRepository;
    private final CurriculumMapper curriculumMapper;
    private final Audit audit;

    public Page<CurriculumResponse> search(String search, Pageable pageable) {
        return curriculumRepository.search(search, pageable)
                .map(curriculumMapper::toResponse);
    }

    public Page<CurriculumResponse> findByProgramGradeSubject(Long programGradeSubjectId, Pageable pageable) {
        return curriculumRepository.findByProgramGradeSubjectIdAndIsDeletedFalse(programGradeSubjectId, pageable)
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
        ProgramGradeSubject pgs = programGradeSubjectRepository.findByIdAndIsDeletedFalse(request.getProgramGradeSubjectId())
                .orElseThrow(() -> new NotFoundException("ProgramGradeSubject not found: " + request.getProgramGradeSubjectId()));

        Curriculum curriculum = new Curriculum(
            pgs,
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

        if (curriculum.getStatus() == CurriculumStatus.PUBLISHED) {
            throw new ConflictException(
                    "Cannot delete published curriculum. Archive it first.",
                    "CURRICULUM_PUBLISHED_DELETE_FORBIDDEN"
            );
        }

        if (topicRepository.existsByCurriculumIdAndIsDeletedFalse(id)) {
            throw new ResourceHasActiveChildrenException(
                    "Curriculum", "Topic",
                    "Cannot delete curriculum: it has active topics. Delete them first.");
        }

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

        if (topicRepository.countByCurriculumIdAndIsDeletedFalse(id) == 0) {
            throw new ConflictException(
                    "Cannot publish curriculum without topics. Add at least one topic first.",
                    "CURRICULUM_MUST_HAVE_TOPICS"
            );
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

    @Transactional
    public CurriculumResponse restore(Long id, CurriculumRestoreRequest request, Long userId) {
        Curriculum curriculum = findCurriculumById(id);

        if (!curriculum.isDeleted()) {
            return curriculumMapper.toResponse(curriculum);
        }

        ProgramGradeSubject pgs = programGradeSubjectRepository
                .findByIdAndIsDeletedFalse(curriculum.getProgramGradeSubject().getId())
                .orElseThrow(() -> new NotFoundException(
                        "ProgramGradeSubject not found: " + curriculum.getProgramGradeSubject().getId()));

        if (pgs.getProgramGrade().isDeleted()) {
            throw new NotFoundException("ProgramGrade not found: " + pgs.getProgramGrade().getId());
        }

        programRepository.findByIdAndIsDeletedFalse(pgs.getProgramGrade().getProgram().getId())
                .orElseThrow(() -> new NotFoundException("Program not found: " + pgs.getProgramGrade().getProgram().getId()));

        curriculum.restore(userId);

        try {
            curriculumRepository.saveAndFlush(curriculum);
        } catch (DataIntegrityViolationException e) {
            throw new ConflictException(
                    "Active curriculum already exists for this program grade subject and sort order.",
                    "CURRICULUM_RESTORE_CONFLICT"
            );
        }

        log.info("CURRICULUM_RESTORED id={} title={}", curriculum.getId(), curriculum.getTitle());

        audit.record()
                .custom(AuditEventType.CURRICULUM_RESTORED, RESOURCE_TYPE,
                        String.valueOf(curriculum.getId()), curriculum.getTitle(),
                        ContentDetails.restored(RESOURCE_TYPE, String.valueOf(curriculum.getId()), curriculum.getTitle()))
                .by(userId, null, null, null)
                .commit();

        return curriculumMapper.toResponse(curriculum);
    }

    private Curriculum findCurriculumById(Long id) {
        return curriculumRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Curriculum not found: " + id));
    }

    private Curriculum getCurriculum(Long id) {
        Curriculum curriculum = curriculumRepository.findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> new NotFoundException("Curriculum not found: " + id));
        assertChainActive(curriculum, id);
        return curriculum;
    }

    private void assertChainActive(Curriculum curriculum, Long id) {
        ProgramGradeSubject pgs = curriculum.getProgramGradeSubject();
        if (pgs.isDeleted() || pgs.getProgramGrade().isDeleted()
                || pgs.getProgramGrade().getProgram().isDeleted()) {
            throw new NotFoundException("Curriculum not found: " + id);
        }
    }
}
