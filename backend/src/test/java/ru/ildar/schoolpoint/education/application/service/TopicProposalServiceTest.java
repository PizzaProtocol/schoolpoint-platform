package ru.ildar.schoolpoint.education.application.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.ForbiddenException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.education.application.dto.TopicProposalCreateRequest;
import ru.ildar.schoolpoint.education.application.dto.TopicProposalRejectRequest;
import ru.ildar.schoolpoint.education.domain.model.*;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationTopicRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.TopicProposalRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@DisplayName("TopicProposalService")
class TopicProposalServiceTest {

    @Mock
    private TopicProposalRepository topicProposalRepository;
    @Mock
    private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Mock
    private ProgramGradeSubjectGuard programGradeSubjectGuard;
    @Mock
    private EditableStructureService editableStructureService;
    @Mock
    private TopicCommandService topicCommandService;
    @Mock
    private TopicQueryService topicQueryService;
    @Mock
    private EducationTopicRepository topicRepository;

    private TopicProposalService service;

    @BeforeEach
    void setUp() {
        service = new TopicProposalService(
                topicProposalRepository,
                programGradeSubjectRepository,
                programGradeSubjectGuard,
                editableStructureService,
                topicCommandService,
                topicQueryService,
                topicRepository
        );
    }

    @Nested
    @DisplayName("cancelProposal()")
    class CancelProposal {

        @Test
        @DisplayName("should cancel own PENDING proposal")
        void cancelOwnPendingProposal() {
            TopicProposal proposal = createSampleProposal(TopicProposalStatus.PENDING, 100L);
            when(topicProposalRepository.findById(1L)).thenReturn(Optional.of(proposal));
            when(topicProposalRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

            service.cancelProposal(1L, 100L);

            assertThat(proposal.getStatus()).isEqualTo(TopicProposalStatus.CANCELLED);
            verify(topicProposalRepository).save(proposal);
        }

        @Test
        @DisplayName("should reject cancellation of another user's proposal")
        void rejectCancellationOfOtherUsersProposal() {
            TopicProposal proposal = createSampleProposal(TopicProposalStatus.PENDING, 100L);
            when(topicProposalRepository.findById(1L)).thenReturn(Optional.of(proposal));

            assertThatThrownBy(() -> service.cancelProposal(1L, 200L))
                    .isInstanceOf(ForbiddenException.class);
        }

        @Test
        @DisplayName("should reject cancellation of non-PENDING proposal")
        void rejectCancellationOfNonPendingProposal() {
            TopicProposal proposal = createSampleProposal(TopicProposalStatus.APPROVED, 100L);
            when(topicProposalRepository.findById(1L)).thenReturn(Optional.of(proposal));

            assertThatThrownBy(() -> service.cancelProposal(1L, 100L))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Cannot cancel");
        }
    }

    @Nested
    @DisplayName("rejectProposal()")
    class RejectProposal {

        @Test
        @DisplayName("should reject PENDING proposal with reason")
        void rejectPendingProposal() {
            TopicProposal proposal = createSampleProposal(TopicProposalStatus.PENDING, 100L);
            when(topicProposalRepository.findById(1L)).thenReturn(Optional.of(proposal));
            when(topicProposalRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

            TopicProposalRejectRequest request = new TopicProposalRejectRequest();
            request.setReviewComment("Тема не соответствует программе");

            service.rejectProposal(1L, request, 200L);

            assertThat(proposal.getStatus()).isEqualTo(TopicProposalStatus.REJECTED);
            assertThat(proposal.getReviewComment()).isEqualTo("Тема не соответствует программе");
            assertThat(proposal.getReviewedBy()).isEqualTo(200L);
        }

        @Test
        @DisplayName("should reject rejection without reason")
        void rejectWithoutReason() {
            TopicProposal proposal = createSampleProposal(TopicProposalStatus.PENDING, 100L);
            when(topicProposalRepository.findById(1L)).thenReturn(Optional.of(proposal));

            TopicProposalRejectRequest request = new TopicProposalRejectRequest();
            request.setReviewComment("");

            assertThatThrownBy(() -> service.rejectProposal(1L, request, 200L))
                    .isInstanceOf(BusinessException.class)
                    .hasMessageContaining("Rejection reason is required");
        }
    }

    private TopicProposal createSampleProposal(TopicProposalStatus status, Long createdBy) {
        Program program = mock(Program.class);
        lenient().when(program.getId()).thenReturn(10L);
        lenient().when(program.getTitle()).thenReturn("Test Program");
        lenient().when(program.isArchived()).thenReturn(false);

        ProgramGrade programGrade = mock(ProgramGrade.class);
        lenient().when(programGrade.getProgram()).thenReturn(program);
        lenient().when(programGrade.getGradeLevel()).thenReturn(null);

        SubjectEntity subject = mock(SubjectEntity.class);
        lenient().when(subject.getName()).thenReturn("Математика");

        ProgramGradeSubject pgs = mock(ProgramGradeSubject.class);
        lenient().when(pgs.getId()).thenReturn(50L);
        lenient().when(pgs.getProgramGrade()).thenReturn(programGrade);
        lenient().when(pgs.getSubject()).thenReturn(subject);

        TopicProposal proposal = TopicProposal.create(
                program, pgs, "Test Topic", "Description", "Reason", createdBy);

        if (status != TopicProposalStatus.PENDING) {
            if (status == TopicProposalStatus.APPROVED) {
                proposal.approve(200L, "Approved");
            } else if (status == TopicProposalStatus.REJECTED) {
                proposal.reject(200L, "Rejected");
            } else if (status == TopicProposalStatus.CANCELLED) {
                proposal.cancel(createdBy);
            }
        }

        return proposal;
    }
}
