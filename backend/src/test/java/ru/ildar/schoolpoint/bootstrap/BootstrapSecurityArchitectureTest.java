package ru.ildar.schoolpoint.bootstrap;

import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import ru.ildar.schoolpoint.auth.model.PasswordChangeActor;
import ru.ildar.schoolpoint.auth.model.PasswordChangeReason;
import ru.ildar.schoolpoint.auth.service.PasswordService;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import java.time.Instant;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

/**
 * This test protects the bootstrap password contract.
 * If it fails, somebody changed the bootstrap security model.
 * Bootstrap must never modify credentials of an existing administrator.
 *
 * <p>Rule semantics:
 * <ul>
 *   <li>AdminBootstrapService MAY call {@code PasswordService.createPasswordHash(...)}
 *       (used only when creating a NEW admin).</li>
 *   <li>AdminBootstrapService MUST NOT call any password mutation method on
 *       {@code PasswordService} or {@code UserEntity}, and MUST NOT depend on
 *       {@code PasswordWorkflowService} or password-history/expiration classes.</li>
 * </ul>
 *
 * <p>Violations fail the build.
 */
@AnalyzeClasses(packages = "ru.ildar.schoolpoint.bootstrap")
class BootstrapSecurityArchitectureTest {

    private static final String BOOTSTRAP = "AdminBootstrapService";

    @ArchTest
    static final ArchRule ADMIN_BOOTSTRAP_MUST_NOT_DEPEND_ON_PASSWORD_WORKFLOW =
            noClasses().that().haveSimpleName(BOOTSTRAP)
                    .should().dependOnClassesThat().haveSimpleName("PasswordWorkflowService")
                    .as("AdminBootstrapService must never depend on PasswordWorkflowService: "
                            + "password lifecycle is owned exclusively by it, bootstrap may only create the initial admin");

    @ArchTest
    static final ArchRule ADMIN_BOOTSTRAP_MUST_NOT_CALL_PASSWORD_SERVICE_MUTATIONS =
            noClasses().that().haveSimpleName(BOOTSTRAP)
                    .should().callMethod(PasswordService.class, "changePasswordByUser",
                            UserEntity.class, String.class, PasswordChangeReason.class, PasswordChangeActor.class)
                    .orShould().callMethod(PasswordService.class, "adminResetPassword",
                            UserEntity.class, String.class, PasswordChangeReason.class, boolean.class, PasswordChangeActor.class)
                    .orShould().callMethod(PasswordService.class, "requirePasswordChange",
                            UserEntity.class, PasswordChangeReason.class, PasswordChangeActor.class)
                    .orShould().callMethod(PasswordService.class, "activatePassword",
                            UserEntity.class, String.class, PasswordChangeActor.class)
                    .orShould().callMethod(PasswordService.class, "markPasswordExpired",
                            UserEntity.class, PasswordChangeActor.class)
                    .as("AdminBootstrapService may call PasswordService only for createPasswordHash(): "
                            + "changePasswordByUser/adminResetPassword/requirePasswordChange/"
                            + "activatePassword/markPasswordExpired are forbidden");

    @ArchTest
    static final ArchRule ADMIN_BOOTSTRAP_MUST_NOT_CALL_USER_ENTITY_PASSWORD_MUTATIONS =
            noClasses().that().haveSimpleName(BOOTSTRAP)
                    .should().callMethod(UserEntity.class, "updatePassword", String.class, Instant.class)
                    .orShould().callMethod(UserEntity.class, "adminResetPassword", String.class, Instant.class)
                    .orShould().callMethod(UserEntity.class, "requirePasswordChange")
                    .as("AdminBootstrapService must never mutate UserEntity password state directly");

    @ArchTest
    static final ArchRule ADMIN_BOOTSTRAP_MUST_NOT_DEPEND_ON_PASSWORD_HISTORY_OR_EXPIRATION =
            noClasses().that().haveSimpleName(BOOTSTRAP)
                    .should().dependOnClassesThat().haveSimpleNameContaining("PasswordHistory")
                    .orShould().dependOnClassesThat().haveSimpleName("PasswordAuditService")
                    .orShould().dependOnClassesThat().haveSimpleName("PasswordExpirationPolicy")
                    .as("AdminBootstrapService must never interact with password history, "
                            + "password audit, or password expiration");
}
