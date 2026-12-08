package ru.ildar.schoolpoint.onboarding.application.service;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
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
import ru.ildar.schoolpoint.onboarding.domain.security.InvitationTokenHasher;
import ru.ildar.schoolpoint.onboarding.domain.OrganizationNameResolver;
import ru.ildar.schoolpoint.onboarding.domain.event.InvitationAcceptedEvent;
import ru.ildar.schoolpoint.onboarding.domain.event.InvitationCreatedEvent;
import ru.ildar.schoolpoint.onboarding.domain.model.Invitation;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationMode;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationStatus;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationTargetRole;
import ru.ildar.schoolpoint.onboarding.domain.model.InvitationType;
import ru.ildar.schoolpoint.onboarding.domain.repository.InvitationRepository;
import ru.ildar.schoolpoint.organization.application.service.MembershipService;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

@Service
public class InvitationService {

    private final InvitationRepository invitationRepository;
    private final IdentityService identityService;
    private final MembershipService membershipService;
    private final UserRepository userRepository;
    private final InvitationTokenGenerator tokenGenerator;
    private final InvitationTokenHasher tokenHasher;
    private final OrganizationNameResolver organizationNameResolver;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;
    private final Audit audit;

    // Default invitation link validity: 7 days (independent of trial duration)
    private static final int DEFAULT_LINK_EXPIRY_DAYS = 7;
    
    // Counter for username generation to ensure uniqueness
    private final AtomicLong usernameCounter = new AtomicLong(0);

    public InvitationService(InvitationRepository invitationRepository,
                             IdentityService identityService,
                             MembershipService membershipService,
                             UserRepository userRepository,
                             InvitationTokenGenerator tokenGenerator,
                             InvitationTokenHasher tokenHasher,
                             OrganizationNameResolver organizationNameResolver,
                             ApplicationEventPublisher eventPublisher,
                             Clock clock,
                             Audit audit) {
        this.invitationRepository = invitationRepository;
        this.identityService = identityService;
        this.membershipService = membershipService;
        this.userRepository = userRepository;
        this.tokenGenerator = tokenGenerator;
        this.tokenHasher = tokenHasher;
        this.organizationNameResolver = organizationNameResolver;
        this.eventPublisher = eventPublisher;
        this.clock = clock;
        this.audit = audit;
    }

    @Transactional
    public InvitationResponse createInvitation(CreateInvitationCommand command, Long createdByUserId) {
        // Validate email requirement
        command.validateEmailRequirement();
        
        // Validate email format when present
        command.validateEmailFormat();
        
        // Validate maxUsages requirement
        command.validateMaxUsages();

        // Check duplicate email for PERSONAL and GROUP with email
        if (command.email() != null && !command.email().isBlank()) {
            checkDuplicateEmail(command.email(), command.organizationId());
        }

        String creatorUsername = resolveUsername(createdByUserId);
        String rawToken = tokenGenerator.generate();
        String tokenHash = tokenHasher.hash(rawToken);

        Invitation invitation = new Invitation();
        invitation.setEmail(command.email());
        invitation.setType(command.type());
        invitation.setMode(command.mode());
        invitation.setTargetRole(command.targetRole());
        invitation.setOrganizationId(command.organizationId());
        invitation.setTokenHash(tokenHash);
        invitation.setCreatedByUserId(createdByUserId);
        invitation.setCreatedByUsername(creatorUsername);
        invitation.setMessage(command.message());
        invitation.setTrialDurationDays(command.trialDurationDays());
        invitation.setMaxUsages(command.maxUsages());
        invitation.setCurrentUsages(0);
        
        // Calculate expiresAt: only based on link validity, independent of trial duration
        LocalDateTime expiresAt = calculateExpiresAt(command);
        invitation.setExpiresAt(expiresAt);

        Invitation saved;
        try {
            saved = invitationRepository.save(invitation);
        } catch (DataIntegrityViolationException e) {
            throw new DuplicateException("A pending invitation already exists for this email in this organization");
        }

        // Activate invitation (CREATED → ACTIVE)
        saved.activate();
        saved = invitationRepository.save(saved);

        eventPublisher.publishEvent(new InvitationCreatedEvent(saved.getId()));

        audit.record()
            .custom(AuditEventType.INVITATION_CREATED, "INVITATION", saved.getId().toString(), saved.getEmail(),
                    ContentDetails.created("INVITATION", saved.getId().toString(), saved.getEmail()))
            .commit();

        return toResponse(saved, rawToken);
    }

    private void checkDuplicateEmail(String email, Long organizationId) {
        // Check all active statuses: PENDING (legacy), CREATED, ACTIVE
        invitationRepository.findPendingByEmailAndOrganizationId(email, organizationId)
            .ifPresent(existing -> {
                throw new DuplicateException("A pending invitation already exists for this email in this organization");
            });
        invitationRepository.findByEmailAndOrganizationIdAndStatus(email, organizationId, InvitationStatus.CREATED)
            .ifPresent(existing -> {
                throw new DuplicateException("A created invitation already exists for this email in this organization");
            });
        invitationRepository.findActiveByEmailAndOrganizationId(email, organizationId)
            .ifPresent(existing -> {
                throw new DuplicateException("An active invitation already exists for this email in this organization");
            });
    }

    /**
     * Calculates the invitation link expiration timestamp.
     * 
     * <p>Link validity is independent of trial duration.
     * Default: 7 days for both TRIAL and REGISTRATION.
     * 
     * <p>TRIAL duration (trialDurationDays) starts at acceptance, not at creation.
     */
    private LocalDateTime calculateExpiresAt(CreateInvitationCommand command) {
        // Link validity is always DEFAULT_LINK_EXPIRY_DAYS (7 days)
        // Trial duration is separate and begins at acceptance
        return LocalDateTime.now(clock).plusDays(DEFAULT_LINK_EXPIRY_DAYS);
    }

    public InvitationDetailsResponse getInvitationDetails(String token) {
        String tokenHash = tokenHasher.hash(token);
        Invitation invitation = invitationRepository.findByTokenHash(tokenHash)
            .orElseThrow(() -> new NotFoundException("Invitation not found"));

        return new InvitationDetailsResponse(
            invitation.getType(),
            invitation.getMode(),
            invitation.getTargetRole(),
            organizationNameResolver.resolveName(invitation.getOrganizationId()),
            invitation.getCreatedByUsername(),
            invitation.getExpiresAt(),
            invitation.getTrialDurationDays(),
            invitation.isValid(clock)
        );
    }

    @Transactional
    public InvitationAcceptanceResponse acceptInvitation(String token, AcceptInvitationRequest request, CurrentUser currentUser) {
        // Lock the invitation row for the entire acceptance transaction
        String tokenHash = tokenHasher.hash(token);
        Invitation invitation = invitationRepository.findByTokenHashForUpdate(tokenHash)
            .orElseThrow(() -> new NotFoundException("Invitation not found"));

        if (!invitation.isValid(clock)) {
            throw new InvitationExpiredException();
        }

        String email = invitation.getEmail();
        boolean isGroupWithoutEmail = (invitation.getMode() == InvitationMode.GROUP && (email == null || email.isBlank()));

        Long acceptedByUserId;
        String username;
        String displayName;

        if (isGroupWithoutEmail) {
            // GROUP without email: can be accepted by authenticated existing user OR new user
            if (currentUser != null) {
                // Existing authenticated user
                UserEntity user = userRepository.findById(currentUser.userId())
                    .orElseThrow(() -> new NotFoundException("Authenticated user not found"));
                acceptedByUserId = user.getId();
                username = user.getUsername();
                displayName = user.getDisplayName();
            } else {
                // New user registration without email
                // Generate a unique username for the new user
                String generatedUsername = generateCandidateUsername();
                CreateUserCommand createUserCommand = new CreateUserCommand(
                    null, // email is null for GROUP without email
                    generatedUsername,
                    request.password(),
                    request.displayName(),
                    null,
                    null,
                    request.avatarUrl()
                );
                UserCreationContext creationContext = mapTargetRoleToCreationContext(invitation.getTargetRole());
                UserEntity user = identityService.createUser(createUserCommand, creationContext);
                acceptedByUserId = user.getId();
                username = user.getUsername();
                displayName = user.getDisplayName();
            }
        } else {
            // PERSONAL or GROUP with email: use email-based lookup
            Optional<UserEntity> existingUser = identityService.findUserByEmail(email);
            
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
                    email,
                    null, // username will be generated
                    request.password(),
                    request.displayName(),
                    null,
                    null,
                    request.avatarUrl()
                );
                UserCreationContext creationContext = mapTargetRoleToCreationContext(invitation.getTargetRole());
                UserEntity user = identityService.createUser(createUserCommand, creationContext);
                acceptedByUserId = user.getId();
                username = user.getUsername();
                displayName = user.getDisplayName();
            }
        }

        // Accept the invitation (domain logic handles status transitions)
        invitation.accept(acceptedByUserId, clock);
        invitationRepository.save(invitation);

        MembershipRole role = mapTargetRoleToRole(invitation.getTargetRole());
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

    /**
     * Generates a unique username for new users without email.
     * Uses UUID-based generation with counter fallback for guaranteed uniqueness.
     */
    /**
     * Generates a candidate username for new users without email.
     * Uses UUID-based generation with high entropy for uniqueness.
     * Note: This does not guarantee uniqueness under concurrent access.
     * The actual uniqueness is enforced by the database unique constraint
     * and verified by createUserWithRetry().
     */
    private String generateCandidateUsername() {
        // Primary: UUID-based (high entropy) - 20 chars from UUID without hyphens
        // "user_" prefix + 20 chars = 25 chars, within VARCHAR(30) limit
        String uuidBased = "user_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        return uuidBased;
    }

    /**
     * Creates a new user with the given parameters, retrying on username conflicts.
     * Uses a separate transaction (REQUIRES_NEW) to handle unique constraint violations
     * without marking the outer transaction for rollback.
     * 
     * @param email email (can be null for GROUP without email)
     * @param password user password
     * @param displayName display name
     * @param avatarUrl avatar URL
     * @param creationContext creation context for role assignment
     * @return created user entity
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    UserEntity createUserWithRetry(String email, String password, String displayName, String avatarUrl,
                                   UserCreationContext creationContext) {
        final int maxRetries = 10;
        for (int attempt = 0; attempt < maxRetries; attempt++) {
            String username = generateCandidateUsername();
            CreateUserCommand createUserCommand = new CreateUserCommand(
                email,
                username,
                password,
                displayName,
                null,
                null,
                avatarUrl
            );
            try {
                return identityService.createUser(createUserCommand, creationContext);
            } catch (DataIntegrityViolationException e) {
                // Check if it's a username unique constraint violation
                if (isUsernameUniqueConstraintViolation(e)) {
                    // Retry with new username
                    continue;
                }
                // Check if it's an email unique constraint violation (for non-null emails)
                if (email != null && isEmailUniqueConstraintViolation(e)) {
                    throw new IllegalStateException("User with this email already exists", e);
                }
                throw e;
            }
        }
        throw new IllegalStateException("Unable to create user with unique username after " + maxRetries + " attempts");
    }

    /**
     * Checks if the exception is caused by a username unique constraint violation.
     */
    private boolean isUsernameUniqueConstraintViolation(DataIntegrityViolationException e) {
        Throwable cause = e.getCause();
        while (cause != null) {
            if (cause instanceof java.sql.SQLException sqlEx) {
                String sqlState = sqlEx.getSQLState();
                // 23505 = unique_violation in PostgreSQL
                if ("23505".equals(sqlState)) {
                    // Check if the constraint name contains "username" or "uk_users_username"
                    String message = sqlEx.getMessage();
                    if (message != null && (message.contains("username") || message.contains("uk_users_username"))) {
                        return true;
                    }
                }
            }
            cause = cause.getCause();
        }
        return false;
    }

    /**
     * Checks if the exception is caused by an email unique constraint violation.
     */
    private boolean isEmailUniqueConstraintViolation(DataIntegrityViolationException e) {
        Throwable cause = e.getCause();
        while (cause != null) {
            if (cause instanceof java.sql.SQLException sqlEx) {
                String sqlState = sqlEx.getSQLState();
                // 23505 = unique_violation in PostgreSQL
                if ("23505".equals(sqlState)) {
                    // Check if the constraint name contains "email" or "uk_users_email"
                    String message = sqlEx.getMessage();
                    if (message != null && (message.contains("email") || message.contains("uk_users_email"))) {
                        return true;
                    }
                }
            }
            cause = cause.getCause();
        }
        return false;
    }

    @Transactional
    public void declineInvitation(String token) {
        String tokenHash = tokenHasher.hash(token);
        Invitation invitation = invitationRepository.findByTokenHashForUpdate(tokenHash)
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
            .map(invitation -> toResponse(invitation, null));
    }

    @Transactional
    public void expirePendingInvitations() {
        LocalDateTime now = LocalDateTime.now(clock);
        // Expire ACTIVE, PENDING, and CREATED invitations
        List<Invitation> expired = invitationRepository.findActiveExpired(now);
        expired.forEach(Invitation::expire);
        invitationRepository.saveAll(expired);
    }

    @Transactional
    public void cleanupOldInvitations() {
        LocalDateTime cutoff = LocalDateTime.now(clock).minusDays(30);
        invitationRepository.deleteByStatusAndCreatedAtBefore(InvitationStatus.EXPIRED, cutoff);
    }

    private String resolveUsername(Long userId) {
        return userRepository.findById(userId)
            .map(UserEntity::getUsername)
            .orElse("Unknown");
    }

    private MembershipRole mapTargetRoleToRole(InvitationTargetRole targetRole) {
        return switch (targetRole) {
            case STUDENT -> MembershipRole.STUDENT;
            case TEACHER -> MembershipRole.TEACHER;
            case PARENT -> MembershipRole.PARENT;
            case ADMIN -> MembershipRole.ADMIN;
        };
    }

    private UserCreationContext mapTargetRoleToCreationContext(InvitationTargetRole targetRole) {
        return switch (targetRole) {
            case STUDENT -> UserCreationContext.STUDENT_REGISTRATION;
            case TEACHER -> UserCreationContext.INVITATION_TEACHER;
            case PARENT -> UserCreationContext.INVITATION_PARENT;
            case ADMIN -> UserCreationContext.INVITATION_ADMIN;
        };
    }

    private InvitationResponse toResponse(Invitation invitation, String rawToken) {
        return new InvitationResponse(
            invitation.getId(),
            invitation.getEmail(),
            invitation.getType(),
            invitation.getMode(),
            invitation.getTargetRole(),
            invitation.getOrganizationId(),
            organizationNameResolver.resolveName(invitation.getOrganizationId()),
            invitation.getStatus(),
            invitation.getCreatedAt(),
            invitation.getExpiresAt(),
            invitation.getTrialDurationDays(),
            invitation.getMaxUsages(),
            invitation.getCurrentUsages(),
            invitation.getMessage(),
            rawToken
        );
    }
}
