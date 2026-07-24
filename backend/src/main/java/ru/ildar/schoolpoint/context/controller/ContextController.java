package ru.ildar.schoolpoint.context.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.context.dto.UserContextResponse;
import ru.ildar.schoolpoint.context.service.ContextService;

@RestController
@RequestMapping("/api/v1/context")
@RequiredArgsConstructor
public class ContextController {

    private final ContextService contextService;

    @GetMapping
    public ResponseEntity<UserContextResponse> getContext() {
        return ResponseEntity.ok(contextService.getContext());
    }
}
