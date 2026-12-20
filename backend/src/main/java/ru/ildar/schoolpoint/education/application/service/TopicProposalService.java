package ru.ildar.schoolpoint.education.application.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.authorization.security.model.PermissionCode;
import ru.ildar.schoolpoint.common.exception.ConflictException;
import ru.ildar.schoolpoint.common.exception.ForbiddenException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.TopicCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicProposalCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicProposalRejectRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicProposalResponse;
import ru.ildar.schoolpoint.education.domain.model.*;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.TopicProposalRepository;
import java.util.List;

/**
 * Application service for Topic Proposal workflow.
 * <p>
 * Content Manager proposes topics; Administrator approves/rejects.
 * Approval creates the actual Topic through ADR-014 (EditableStructureService).
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TopicProposalService {

    private final TopicProposalRepository topicProposalRepository;
    private final ProgramGradeSubjectRepository programGradeSubjectRepository;
    private final ProgramGradeSubjectGuard programGradeSubjectGuard;
    private final EditableStructureService editableStructureService;
    private final TopicCommandService topicCommandService;
    private final TopicQueryService topicQueryService;
    private final EducationTopicRepository topicRepository;

    @Transactional
    public TopicProposalResponse createProposal(TopicProposalCreateRequest request, Long userId) {
        ProgramGradeSubject pgs = programGradeSubjectGuard.requireActiveProgramGradeSubject(
                request.getProgramGradeSubjectId());

        Program program = pgs.getProgramGrade().getProgram();
        if (program.isArchived()) {
            throw new ConflictException(
                    "Cannot propose topic for archived program: " + program.getId(),
                    "PROGRAM_ARCHIVED");
        }

        TopicProposal proposal = TopicProposal.create(
                program,
                pgs,
                request.getTitle(),
                request.getDescription(),
                request.getReason(),
                userId
        );

        TopicProposal saved = topicProposalRepository.save(proposal);
        log.info("TOPIC_PROPOSAL_CREATED id={} pgsId={} userId={}", saved.getId(), pgs.getId(), userId);
        return toResponse(saved);
    }

    public Page<TopicProposalResponse> getMyProposals(Long userId, TopicProposalStatus status, Pageable pageable) {
        Page<TopicProposal> page;
        if (status != null) {
            page = topicProposalRepository.findMyByStatus(userId, status, pageable);
        } else {
            page = topicProposalRepository.findMyAll(userId, pageable);
        }
        return page.map(this::toResponse);
    }

    public Page<TopicProposalResponse> getAllProposals(TopicProposalStatus status, Pageable pageable) {
        Page<TopicProposal> page;
        if (status != null) {
            page = topicProposalRepository.findByStatus(status, pageable);
        } else {
            page = topicProposalRepository.findAllOrdered(pageable);
        }
        return page.map(this::toResponse);
    }

    public TopicProposalResponse getById(Long id) {
        TopicProposal proposal = topicProposalRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Topic proposal not found: " + id));
        return toResponse(proposal);
    }

    @Transactional
    public TopicProposalResponse approveProposal(Long id, String reviewComment, Long adminId) {
        TopicProposal proposal = topicProposalRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Topic proposal not found: " + id));

        proposal.approve(adminId, reviewComment);

        ProgramGradeSubject sourcePgs = proposal.getProgramGradeSubject();
        Program sourceProgram = sourcePgs.getProgramGrade().getProgram();

        ProgramGradeSubject effectivePgs = editableStructureService.resolveProgramGradeSubject(
                sourcePgs.getId(), adminId);

        int nextSortOrder = computeNextSortOrder(effectivePgs);

        TopicCreateRequest topicRequest = new TopicCreateRequest(
                proposal.getTitle(),
                proposal.getDescription(),
                nextSortOrder,
                null,
                null
        );

        Topic topic = topicCommandService.create(effectivePgs, topicRequest, adminId);

        TopicProposal saved = topicProposalRepository.save(proposal);
        log.info("TOPIC_PROPOSAL_APPROVED id={} topicId={} effectivePgsId={} adminId={}",
                saved.getId(), topic.getId(), effectivePgs.getId(), adminId);
        return toResponse(saved);
    }

    @Transactional
    public TopicProposalResponse rejectProposal(Long id, TopicProposalRejectRequest request, Long adminId) {
        TopicProposal proposal = topicProposalRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Topic proposal not found: " + id));

        proposal.reject(adminId, request.getReviewComment());

        TopicProposal saved = topicProposalRepository.save(proposal);
        log.info("TOPIC_PROPOSAL_REJECTED id={} adminId={}", saved.getId(), adminId);
        return toResponse(saved);
    }

    @Transactional
    public TopicProposalResponse cancelProposal(Long id, Long userId) {
        TopicProposal proposal = topicProposalRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Topic proposal not found: " + id));

        if (!proposal.getCreatedBy().equals(userId)) {
            throw new ForbiddenException("Cannot cancel another user's proposal");
        }

        proposal.cancel(userId);

        TopicProposal saved = topicProposalRepository.save(proposal);
        log.info("TOPIC_PROPOSAL_CANCELLED id={} userId={}", saved.getId(), userId);
        return toResponse(saved);
    }

    private int computeNextSortOrder(ProgramGradeSubject pgs) {
        return topicRepository.maxSortOrderByProgramGradeSubjectId(pgs.getId()) + 1;
    }

    private boolean currentUserHasPermission(String permissionCode) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) {
            return false;
        }
        return auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals(permissionCode));
    }

    private TopicProposalResponse toResponse(TopicProposal proposal) {
        ProgramGradeSubject pgs = proposal.getProgramGradeSubject();
        Program program = pgs.getProgramGrade().getProgram();

        return TopicProposalResponse.builder()
                .id(proposal.getId())
                .programId(program.getId())
                .programTitle(program.getTitle())
                .programGradeSubjectId(pgs.getId())
                .subjectName(pgs.getSubject() != null ? pgs.getSubject().getName() : null)
                .gradeLevel(pgs.getProgramGrade().getGradeLevel() != null
                        ? pgs.getProgramGrade().getGradeLevel().getLevel() : null)
                .title(proposal.getTitle())
                .description(proposal.getDescription())
                .reason(proposal.getReason())
                .status(proposal.getStatus().name())
                .createdBy(proposal.getCreatedBy())
                .reviewedBy(proposal.getReviewedBy())
                .reviewedAt(proposal.getReviewedAt())
                .reviewComment(proposal.getReviewComment())
                .cancelledAt(proposal.getCancelledAt())
                .createdAt(proposal.getCreatedAt())
                .updatedAt(proposal.getUpdatedAt())
                .build();
    }
}
