package ru.ildar.schoolpoint.programs.curriculum.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.authorization.security.service.PermissionResolver;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicProposalFilter;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicProposalRejectRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicProposalRequest;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicProposalResponse;
import ru.ildar.schoolpoint.programs.curriculum.dto.CurriculumTopicRequest;
import ru.ildar.schoolpoint.programs.curriculum.entity.CurriculumTopicProposalEntity;
import ru.ildar.schoolpoint.programs.curriculum.enums.CurriculumTopicProposalStatus;
import ru.ildar.schoolpoint.programs.curriculum.repository.CurriculumTopicProposalRepository;
import ru.ildar.schoolpoint.programs.curriculum.repository.CurriculumTopicProposalSpecification;

import java.time.Instant;
import java.util.List;

import static ru.ildar.schoolpoint.programs.curriculum.enums.CurriculumTopicProposalStatus.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class CurriculumTopicProposalService {

    private final CurriculumTopicProposalRepository proposalRepository;
    private final CurriculumTopicService curriculumTopicService;
    private final Audit audit;
    private final PermissionResolver permissionResolver;

    @Transactional
    public CurriculumTopicProposalResponse create(CurriculumTopicProposalRequest request,
                                                   CurrentUser currentUser) {
        boolean duplicate = proposalRepository
                .existsByCurriculumGradeSubjectIdAndNameIgnoreCaseAndStatusIn(
                        request.curriculumGradeSubjectId(), request.name(),
                        List.of(NEW, IN_REVIEW));
        if (duplicate) {
            throw new BusinessException(
                    "A topic with name '" + request.name()
                    + "' is already proposed or in review for this subject");
        }

        CurriculumTopicProposalEntity entity = new CurriculumTopicProposalEntity(
                request.name(), request.code(), request.description(),
                request.comment(), request.curriculumGradeSubjectId(),
                currentUser.userId());

        CurriculumTopicProposalEntity saved;
        try {
            saved = proposalRepository.save(entity);
        } catch (DataIntegrityViolationException e) {
            throw new BusinessException(
                    "A topic with name '" + request.name()
                    + "' is already proposed or in review for this subject");
        }

        audit.record()
            .custom(AuditEventType.TOPIC_PROPOSAL_CREATED, "TOPIC_PROPOSAL", saved.getId().toString(), saved.getName(),
                    ContentDetails.created("TOPIC_PROPOSAL", saved.getId().toString(), saved.getName()))
            .commit();

        log.info("Topic proposal created: id={}, name={}, subjectId={}",
                saved.getId(), saved.getName(), request.curriculumGradeSubjectId());

        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<CurriculumTopicProposalResponse> findMy(CurrentUser currentUser) {
        return proposalRepository.findByCreatedByOrderByCreatedAtDesc(currentUser.userId())
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public Page<CurriculumTopicProposalResponse> findAll(CurriculumTopicProposalFilter filter,
                                                          Pageable pageable) {
        var spec = CurriculumTopicProposalSpecification.fromFilter(filter);
        return proposalRepository.findAll(spec, pageable)
                .map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public CurriculumTopicProposalResponse findById(Long id, CurrentUser currentUser) {
        CurriculumTopicProposalEntity entity = getProposal(id);
        boolean isAuthor = entity.getCreatedBy().equals(currentUser.userId());
        boolean isModerator = permissionResolver.hasPermission(PermissionCode.TOPIC_PROPOSAL_MODERATE);
        if (!isAuthor && !isModerator) {
            throw new NotFoundException("Topic proposal not found: " + id);
        }
        return toResponse(entity);
    }

    @Transactional
    public CurriculumTopicProposalResponse startReview(Long id, CurrentUser currentUser) {
        CurriculumTopicProposalEntity entity = getProposal(id);
        entity.startReview();
        CurriculumTopicProposalEntity saved = proposalRepository.save(entity);

        audit.record()
            .custom(AuditEventType.TOPIC_PROPOSAL_REVIEW_STARTED, "TOPIC_PROPOSAL", saved.getId().toString(), saved.getName(),
                    ContentDetails.of("TOPIC_PROPOSAL", saved.getId().toString(), saved.getName(), "REVIEW_STARTED"))
            .commit();

        return toResponse(saved);
    }

    @Transactional
    public CurriculumTopicProposalResponse approve(Long id, CurrentUser currentUser) {
        CurriculumTopicProposalEntity entity = getProposal(id);

        CurriculumTopicRequest topicRequest = new CurriculumTopicRequest(
                entity.getName(), entity.getCode(), entity.getDescription(), null);

        var createdTopic = curriculumTopicService.create(
                entity.getCurriculumGradeSubjectId(), topicRequest, currentUser);

        entity.approve(createdTopic.id(), currentUser.userId(), Instant.now());
        CurriculumTopicProposalEntity saved = proposalRepository.save(entity);

        audit.record()
            .custom(AuditEventType.TOPIC_PROPOSAL_APPROVED, "TOPIC_PROPOSAL", saved.getId().toString(), saved.getName(),
                    ContentDetails.of("TOPIC_PROPOSAL", saved.getId().toString(), saved.getName(), "APPROVED"))
            .commit();

        log.info("Topic proposal approved: id={}, topicId={}", saved.getId(), createdTopic.id());

        return toResponse(saved);
    }

    @Transactional
    public CurriculumTopicProposalResponse reject(Long id,
                                                   CurriculumTopicProposalRejectRequest request,
                                                   CurrentUser currentUser) {
        CurriculumTopicProposalEntity entity = getProposal(id);
        entity.reject(request.rejectionReason(), currentUser.userId(), Instant.now());
        CurriculumTopicProposalEntity saved = proposalRepository.save(entity);

        audit.record()
            .custom(AuditEventType.TOPIC_PROPOSAL_REJECTED, "TOPIC_PROPOSAL", saved.getId().toString(), saved.getName(),
                    ContentDetails.of("TOPIC_PROPOSAL", saved.getId().toString(), saved.getName(), "REJECTED"))
            .commit();

        return toResponse(saved);
    }

    private CurriculumTopicProposalEntity getProposal(Long id) {
        return proposalRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Topic proposal not found: " + id));
    }

    private CurriculumTopicProposalResponse toResponse(CurriculumTopicProposalEntity entity) {
        return new CurriculumTopicProposalResponse(
                entity.getId(),
                entity.getName(),
                entity.getCode(),
                entity.getDescription(),
                entity.getComment(),
                entity.getCurriculumGradeSubjectId(),
                entity.getStatus(),
                entity.getRejectionReason(),
                entity.getTopicId(),
                entity.getReviewedAt(),
                entity.getCreatedAt(),
                entity.getUpdatedAt()
        );
    }
}
