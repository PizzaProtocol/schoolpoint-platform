package ru.ildar.schoolpoint.setup.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.audit.dsl.Audit;
import ru.ildar.schoolpoint.audit.model.AuditEventType;
import ru.ildar.schoolpoint.audit.model.SecurityDetails;
import ru.ildar.schoolpoint.authorization.security.service.RoleAssignmentService;
import ru.ildar.schoolpoint.preference.service.UserPreferenceService;
import ru.ildar.schoolpoint.setup.dto.InitialAdminRequest;
import ru.ildar.schoolpoint.setup.dto.SetupStatusResponse;
import ru.ildar.schoolpoint.setup.exception.SetupAlreadyCompletedException;
import ru.ildar.schoolpoint.user.entity.UserCreationPolicy;
import ru.ildar.schoolpoint.user.entity.UserCreationSpec;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserFactory;
import ru.ildar.schoolpoint.user.service.AdministratorIntegrityService;

@Service
public class SetupService {

    private static final Logger log = LoggerFactory.getLogger(SetupService.class);

    private final AdministratorIntegrityService administratorIntegrityService;
    private final PasswordEncoder passwordEncoder;
    private final UserFactory userFactory;
    private final BootstrapPersistenceService bootstrapPersistenceService;
    private final RoleAssignmentService roleAssignmentService;
    private final UserPreferenceService userPreferenceService;
    private final Audit audit;

    public SetupService(
            AdministratorIntegrityService administratorIntegrityService,
            PasswordEncoder passwordEncoder,
            UserFactory userFactory,
            BootstrapPersistenceService bootstrapPersistenceService,
            RoleAssignmentService roleAssignmentService,
            UserPreferenceService userPreferenceService,
            Audit audit) {
        this.administratorIntegrityService = administratorIntegrityService;
        this.passwordEncoder = passwordEncoder;
        this.userFactory = userFactory;
        this.bootstrapPersistenceService = bootstrapPersistenceService;
        this.roleAssignmentService = roleAssignmentService;
        this.userPreferenceService = userPreferenceService;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public SetupStatusResponse getSetupStatus() {
        boolean initialized = administratorIntegrityService.systemAdminExists();
        return new SetupStatusResponse(initialized);
    }

    @Transactional
    public void createInitialSystemAdmin(InitialAdminRequest request) {
        if (administratorIntegrityService.systemAdminExists()) {
            throw new SetupAlreadyCompletedException("System admin already exists");
        }

        String encodedPassword = passwordEncoder.encode(request.password());

        UserCreationSpec spec = new UserCreationSpec(
                request.username(),
                request.email(),
                encodedPassword,
                request.name(),
                null,
                null
        );

        UserEntity user = userFactory.create(spec, UserCreationPolicy.bootstrapAdmin());

        roleAssignmentService.assignSystemAdmin(user);
        user.requirePasswordChange();

        bootstrapPersistenceService.saveInitialAdmin(user);

        userPreferenceService.createDefaultPreferences(user);

        audit.record()
            .custom(AuditEventType.SYSTEM_BOOTSTRAP_COMPLETED, "USER", user.getId().toString(), user.getUsername(),
                    SecurityDetails.bootstrapCompleted())
            .commit();

        log.info("Initial system admin created: username={}", user.getUsername());
    }
}
