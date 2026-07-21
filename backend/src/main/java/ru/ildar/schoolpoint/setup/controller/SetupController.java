package ru.ildar.schoolpoint.setup.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.setup.dto.InitialAdminRequest;
import ru.ildar.schoolpoint.setup.dto.SetupStatusResponse;
import ru.ildar.schoolpoint.setup.service.SetupService;

@RestController
@RequestMapping("/api/v1/setup")
public class SetupController {

    private final SetupService setupService;

    public SetupController(SetupService setupService) {
        this.setupService = setupService;
    }

    @GetMapping("/status")
    public ResponseEntity<SetupStatusResponse> getStatus() {
        SetupStatusResponse response = setupService.getSetupStatus();
        return ResponseEntity.ok(response);
    }

    @PostMapping("/initial-admin")
    public ResponseEntity<Void> createInitialSystemAdmin(@Valid @RequestBody InitialAdminRequest request) {
        setupService.createInitialSystemAdmin(request);
        return ResponseEntity.status(HttpStatus.CREATED).build();
    }
}
