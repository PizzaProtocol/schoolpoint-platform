package ru.ildar.schoolpoint.user.provisioning;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.user.dto.response.UserDetailsResponse;

@Tag(name = "User Provisioning", description = "Administrative user creation endpoints")
@RestController
@RequestMapping("/api/v1/admin/users")
public class UserProvisioningController {

    private final UserProvisioningService userProvisioningService;

    public UserProvisioningController(UserProvisioningService userProvisioningService) {
        this.userProvisioningService = userProvisioningService;
    }

    @Operation(summary = "Create a new user with a provisionable role",
               description = "Creates a user with the specified role. SYSTEM_ADMIN and ADMINISTRATOR " +
                   "cannot be created through this endpoint.")
    @PostMapping
    @PreAuthorize("hasAuthority(T(ru.ildar.schoolpoint.authorization.security.model.PermissionCode).USER_CREATE)")
    public ResponseEntity<UserDetailsResponse> createUser(
            CurrentUser currentUser,
            @Valid @RequestBody CreateUserByAdminRequest request) {
        UserDetailsResponse response = userProvisioningService.createUser(
            request, currentUser.userId(), currentUser.username());
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }
}
