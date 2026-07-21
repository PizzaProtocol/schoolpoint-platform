package ru.ildar.schoolpoint.common.dev;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.service.CurrentUserService;
import ru.ildar.schoolpoint.user.service.deletion.HardDeleteReport;
import ru.ildar.schoolpoint.developer.annotation.DevelopmentComponent;
import ru.ildar.schoolpoint.user.service.deletion.UserHardDeleteService;

@DevelopmentComponent
@RestController
@RequestMapping("/api/dev/users")
@RequiredArgsConstructor
public class DevelopmentUserHardDeleteController {

    private final UserHardDeleteService userHardDeleteService;
    private final CurrentUserService currentUserService;

    @PostMapping("/{id}/hard-delete")
    public ResponseEntity<HardDeleteReport> hardDelete(
            @PathVariable Long id,
            @RequestParam(defaultValue = "false") boolean dryRun) {
        Long adminUserId = currentUserService.getCurrentUserId();
        if (adminUserId == null) {
            return ResponseEntity.status(401).build();
        }

        HardDeleteReport report = dryRun
            ? userHardDeleteService.dryRun(id, adminUserId)
            : userHardDeleteService.hardDelete(id, adminUserId);

        return ResponseEntity.ok(report);
    }
}
