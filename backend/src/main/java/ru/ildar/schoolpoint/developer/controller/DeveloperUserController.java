package ru.ildar.schoolpoint.developer.controller;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.developer.annotation.DevelopmentComponent;
import ru.ildar.schoolpoint.user.dto.response.UserListItemResponse;
import ru.ildar.schoolpoint.user.dto.response.UserStatisticsResponse;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.service.UserManagementService;

import java.util.Locale;

@DevelopmentComponent
@RestController
@RequestMapping("/api/dev/users")
public class DeveloperUserController {

    private final UserManagementService userManagementService;

    public DeveloperUserController(UserManagementService userManagementService) {
        this.userManagementService = userManagementService;
    }

    @GetMapping("/statistics")
    public ResponseEntity<UserStatisticsResponse> getStatistics() {
        return ResponseEntity.ok(userManagementService.getDeveloperStatistics());
    }

    @GetMapping
    public ResponseEntity<Page<UserListItemResponse>> getUsers(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) RoleCode role,
            @RequestParam(required = false) String status,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        UserStatus statusFilter = status != null && !status.isBlank()
            ? UserStatus.valueOf(status.trim().toUpperCase(Locale.ROOT))
            : null;
        return ResponseEntity.ok(
            userManagementService.getAllUsers(pageable, search, role, statusFilter));
    }

    @GetMapping("/deleted")
    public ResponseEntity<Page<UserListItemResponse>> getDeletedUsers(
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20, sort = "deletedAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return ResponseEntity.ok(
            userManagementService.getDeletedUsers(search, pageable));
    }
}
