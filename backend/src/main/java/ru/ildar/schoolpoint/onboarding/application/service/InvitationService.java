package ru.ildar.schoolpoint.onboarding.application.service;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.ContentDetails;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.common.exception.BusinessException;
import ru.ildar.schoolpoint.common.exception.DuplicateException;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.identity.application.dto.command.CreateUserCommand;
import ru.ildar.schoolpoint.identity.application.service.IdentityService;
import ru.ildar.schoolpoint.user.identity.UserCreationContext;
import ru.ildar.schoolpoint.onboarding.application.dto.command.AcceptInvitationRequest;
import ru.ildar.schoolpoint.onboarding.application.dto.command.CreateInvitationCommand;
import ru.ildar.schoolpoint.onboarding.application.dto.response.InvitationAcceptanceResponse;
import ru.ildar.schoolpoint.onboarding.application.dto.response.InvitationDetailsResponse;
import ru.ildar.schoolpoint.onboarding.application.dto.response.InvitationResponse;
import ru.ildar.schoolpoint.onboarding.domain.InvitationExpiredException;
import ru.ildar.schoolpoint.onboarding.domain.InvitationEmailMismatchException;
import ru.ildar.schoolpoint.onboarding.domain.InvitationTokenGenerator;
import ru.ildar.schoolpoint.onboarding.domain.OrganizationNameResolver;
import ru.ildar.schoolpoint.onboarding.domain.event.InvitationAcceptedEvent;
import ru.ildar.schoolpoint.onboarding.domain.event.InvitationCreatedEvent;
import ru.ildar.schoolpoint.onboarding.domain.model.Invitation;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationStatus;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;
import ru.ildar.schoolpoint.onboarding.domain.repository.InvitationRepository;
import ru.ildar.schoolpoint.organization.application.service.MembershipService;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Clock;
import java.time.LocalDateTime;

@Service
public class InvitationService {

    private final InvitationRepository invitationRepository;
    private final IdentityService identityService;
    private final MembershipService membershipService;
    private final UserRepository userRepository;
    private final InvitationTokenGenerator tokenGenerator;
    private final OrganizationNameResolver organizationNameResolver;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;
    private final Audit audit;

    public InvitationService(InvitationRepository invitationRepository,
                             IdentityService identityService,
                             MembershipService membershipService,
                             UserRepository userRepository,
                             InvitationTokenGenerator tokenGenerator,
                             OrganizationNameResolver organizationNameResolver,
                             ApplicationEventPublisher eventPublisher,
                             Clock clock,
                             Audit audit) {
        this.invitationRepository = invitationRepository;
        this.identityService = identityService;
        this.membershipService = membershipService;
        this.userRepository = userRepository;
        this.tokenGenerator = tokenGenerator;
        this.organizationNameResolver = organizationNameResolver;
        this.eventPublisher = eventPublisher;
        this.clock = clock;
        this.audit = audit;
    }

    @Transactional
    public InvitationResponse createInvitation(CreateInvitationCommand command, Long createdByUserId) {
        // Fast-fail validation for better UX.
        // The database unique partial index (uq_invitations_pending_email_org)
        // is the source of truth for race-condition protection.
        invitationRepository.findPendingByEmailAndOrganizationId(command.email(), command.organizationId())
            .ifPresent(existing -> {
                throw new DuplicateException("A pending invitation already exists for this email in this organization");
            });

        String creatorUsername = resolveUsername(createdByUserId);
        String token = tokenGenerator.generate();

        Invitation invitation = new Invitation();
        invitation.setEmail(command.email());
        invitation.setType(command.type());
        invitation.setOrganizationId(command.organizationId());
        invitation.setToken(token);
        invitation.setCreatedByUserId(createdByUserId);
        invitation.setCreatedByUsername(creatorUsername);
        invitation.setMessage(command.message());
        invitation.setExpiresAt(command.expiresAt() != null
            ? command.expiresAt()
            : LocalDateTime.now(clock).plusDays(7));

        Invitation saved;
        try {
            saved = invitationRepository.save(invitation);
        } catch (DataIntegrityViolationException e) {
            throw new DuplicateException("A pending invitation already exists for this email in this organization");
        }

        eventPublisher.publishEvent(new InvitationCreatedEvent(saved.getId()));

        audit.record()
            .custom(AuditEventType.INVITATION_CREATED, "INVITATION", saved.getId().toString(), saved.getEmail(),
                    ContentDetails.created("INVITATION", saved.getId().toString(), saved.getEmail()))
            .commit();

        return toResponse(saved);
    }

    public InvitationDetailsResponse getInvitationDetails(String token) {
        Invitation invitation = invitationRepository.findByToken(token)
            .orElseThrow(() -> new NotFoundException("Invitation not found"));

        return new InvitationDetailsResponse(
            invitation.getType(),
            organizationNameResolver.resolveName(invitation.getOrganizationId()),
            invitation.getCreatedByUsername(),
            invitation.getExpiresAt(),
            invitation.isValid(clock)
        );
    }

    @Transactional
    public InvitationAcceptanceResponse acceptInvitation(String token, AcceptInvitationRequest request, CurrentUser currentUser) {
        Invitation invitation = invitationRepository.findByTokenForUpdate(token)
            .orElseThrow(() -> new NotFoundException("Invitation not found"));

        if (!invitation.isValid(clock)) {
            throw new InvitationExpiredException();
        }

        var existingUser = identityService.findUserByEmail(invitation.getEmail());

        Long acceptedByUserId;
        String username;
        String displayName;

        if (existingUser.isPresent()) {
            UserEntity user = existingUser.get();
            if (currentUser == null || !currentUser.userId().equals(user.getId())) {
                throw new InvitationEmailMismatchException();
            }
            acceptedByUserId = user.getId();
            username = user.getUsername();
            displayName = user.getDisplayName();
        } else {
            if (currentUser != null) {
                throw new InvitationEmailMismatchException();
            }
            CreateUserCommand createUserCommand = new CreateUserCommand(
                invitation.getEmail(),
                null,
                request.password(),
                request.displayName(),
                null,
                null,
                request.avatarUrl()
            );
            UserCreationContext creationContext = mapInvitationTypeToCreationContext(invitation.getType());
            UserEntity user = identityService.createUser(createUserCommand, creationContext);
            acceptedByUserId = user.getId();
            username = user.getUsername();
            displayName = user.getDisplayName();
        }

        invitation.accept(acceptedByUserId, clock);
        invitationRepository.save(invitation);

        MembershipRole role = mapInvitationTypeToRole(invitation.getType());
        membershipService.createMembership(
            invitation.getOrganizationId(),
            acceptedByUserId,
            role
        );

        eventPublisher.publishEvent(new InvitationAcceptedEvent(
            invitation.getId(), acceptedByUserId,
            invitation.getOrganizationId(), role
        ));

        audit.record()
            .custom(AuditEventType.INVITATION_ACCEPTED, "INVITATION", invitation.getId().toString(), invitation.getEmail(),
                    ContentDetails.updated("INVITATION", invitation.getId().toString(), invitation.getEmail()))
            .commit();

        String authToken = identityService.generateToken(acceptedByUserId);

        return new InvitationAcceptanceResponse(
            acceptedByUserId, username, displayName,
            authToken, "Bearer", 3600L,
            invitation.getOrganizationId(),
            organizationNameResolver.resolveName(invitation.getOrganizationId()),
            role
        );
    }

    @Transactional
    public void declineInvitation(String token) {
        Invitation invitation = invitationRepository.findByTokenForUpdate(token)
            .orElseThrow(() -> new NotFoundException("Invitation not found"));

        invitation.decline(clock);
        invitationRepository.save(invitation);

        audit.record()
            .custom(AuditEventType.INVITATION_DECLINED, "INVITATION", invitation.getId().toString(), invitation.getEmail(),
                    ContentDetails.updated("INVITATION", invitation.getId().toString(), invitation.getEmail()))
            .commit();
    }

    @Transactional
    public void revokeInvitation(Long invitationId, Long revokedById) {
        Invitation invitation = invitationRepository.findByIdForUpdate(invitationId)
            .orElseThrow(() -> new NotFoundException("Invitation not found"));

        String revokerUsername = resolveUsername(revokedById);
        invitation.revoke(revokedById, revokerUsername, clock);
        invitationRepository.save(invitation);

        audit.record()
            .custom(AuditEventType.INVITATION_REVOKED, "INVITATION", invitation.getId().toString(), invitation.getEmail(),
                    ContentDetails.updated("INVITATION", invitation.getId().toString(), invitation.getEmail()))
            .commit();
    }

    @Transactional(readOnly = true)
    public Page<InvitationResponse> getInvitationsByOrganization(Long organizationId, Pageable pageable) {
        if (pageable.getPageSize() > 100) {
            throw new BusinessException("Page size exceeds maximum of 100");
        }
        return invitationRepository.findByOrganizationId(organizationId, pageable)
            .map(this::toResponse);
    }

    @Transactional
    public void expirePendingInvitations() {
        LocalDateTime now = LocalDateTime.now(clock);
        invitationRepository.findExpiredForUpdate(InvitationStatus.PENDING, now)
            .forEach(Invitation::expire);
    }

    @Transactional
    public void cleanupOldInvitations() {
        LocalDateTime cutoff = LocalDateTime.now(clock).minusDays(30);
        invitationRepository.deleteByStatusAndCreatedAtBefore(InvitationStatus.EXPIRED, cutoff);
    }

    private String resolveUsername(Long userId) {
        return userRepository.findById(userId)
            .map(UserEntity::getDisplayName)
            .orElse("Unknown");
    }

    private MembershipRole mapInvitationTypeToRole(InvitationType type) {
        return switch (type) {
            case TEACHER -> MembershipRole.TEACHER;
            case PARENT -> MembershipRole.PARENT;
            case ADMIN -> MembershipRole.ADMIN;
        };
    }

    private UserCreationContext mapInvitationTypeToCreationContext(InvitationType type) {
        return switch (type) {
            case TEACHER -> UserCreationContext.INVITATION_TEACHER;
            case PARENT -> UserCreationContext.INVITATION_PARENT;
            case ADMIN -> UserCreationContext.INVITATION_ADMIN;
        };
    }

    private InvitationResponse toResponse(Invitation invitation) {
        return new InvitationResponse(
            invitation.getId(),
            invitation.getEmail(),
            invitation.getType(),
            invitation.getOrganizationId(),
            organizationNameResolver.resolveName(invitation.getOrganizationId()),
            invitation.getStatus(),
            invitation.getCreatedAt(),
            invitation.getExpiresAt(),
            invitation.getMessage()
        );
    }
}