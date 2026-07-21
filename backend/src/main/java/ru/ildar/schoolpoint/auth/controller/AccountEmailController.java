package ru.ildar.schoolpoint.auth.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import ru.ildar.schoolpoint.auth.dto.EmailChangeRequestDto;
import ru.ildar.schoolpoint.auth.dto.EmailChangeResponseDto;
import ru.ildar.schoolpoint.auth.dto.EmailChangeStatusResponseDto;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.auth.service.EmailChangeService;

@RestController
@RequestMapping("/api/v1/account/email")
@RequiredArgsConstructor
public class AccountEmailController {

    private final EmailChangeService emailChangeService;

    @PostMapping("/change-request")
    public ResponseEntity<EmailChangeStatusResponseDto> requestEmailChange(
            @Valid @RequestBody EmailChangeRequestDto requestDto,
            @AuthenticationPrincipal CurrentUser currentUser,
            HttpServletRequest request
    ) {
        String ip = request.getRemoteAddr();

        emailChangeService.createRequest(currentUser.id(), requestDto, ip);

        return ResponseEntity.ok(new EmailChangeStatusResponseDto("PENDING"));
    }

    @GetMapping("/confirm")
    public ResponseEntity<EmailChangeStatusResponseDto> confirmEmailChange(@RequestParam("token") String token) {
        String status = emailChangeService.confirmEmailChange(token);
        return ResponseEntity.ok(new EmailChangeStatusResponseDto(status));
    }

    @DeleteMapping("/change-request")
    public ResponseEntity<Void> cancelEmailChange(@AuthenticationPrincipal CurrentUser currentUser) {
        emailChangeService.cancelRequest(currentUser.id());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/change-request/resend")
    public ResponseEntity<Void> resendConfirmationEmail(@AuthenticationPrincipal CurrentUser currentUser) {
        emailChangeService.resendConfirmationEmail(currentUser.id());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/change-request")
    public ResponseEntity<EmailChangeResponseDto> getRequestStatus(@AuthenticationPrincipal CurrentUser currentUser) {
        EmailChangeResponseDto response = emailChangeService.getActiveRequestStatus(currentUser.id())
                .orElse(EmailChangeResponseDto.empty());
        return ResponseEntity.ok(response);
    }
}
