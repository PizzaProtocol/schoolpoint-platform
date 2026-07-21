package ru.ildar.schoolpoint.auth.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.auth.dto.SetPasswordRequest;
import ru.ildar.schoolpoint.auth.service.ActivationService;

@Tag(name = "Account Activation")
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class ActivationController {

    private final ActivationService activationService;

    @Operation(summary = "Set password using activation token",
               description = "Accepts an activation token from the invitation email and sets a new password.")
    @PostMapping("/set-password")
    public ResponseEntity<Void> setPassword(@Valid @RequestBody SetPasswordRequest request) {
        activationService.activateWithToken(request.token(), request.password());
        return ResponseEntity.ok().build();
    }
}
