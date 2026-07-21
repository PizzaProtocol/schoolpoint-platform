package ru.ildar.schoolpoint.navigation.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;
import ru.ildar.schoolpoint.auth.model.CurrentUser;
import ru.ildar.schoolpoint.navigation.dto.NavigationResponse;
import ru.ildar.schoolpoint.navigation.dto.NavigationVersionResponse;
import ru.ildar.schoolpoint.navigation.service.NavigationService;

@RestController
@RequestMapping("/api/navigation")
public class NavigationController {

    private final NavigationService navigationService;

    public NavigationController(NavigationService navigationService) {
        this.navigationService = navigationService;
    }

    @GetMapping
    public ResponseEntity<NavigationResponse> getNavigation(
            @AuthenticationPrincipal CurrentUser currentUser,
            WebRequest webRequest) {

        long currentVersion = navigationService.getCurrentVersion();

        if (webRequest.checkNotModified(String.valueOf(currentVersion))) {
            return ResponseEntity.status(304).build();
        }

        NavigationResponse response = navigationService.getNavigationTree(currentUser.userId());

        return ResponseEntity.ok()
                .eTag(String.valueOf(response.version()))
                .body(response);
    }

    @GetMapping("/version")
    public ResponseEntity<NavigationVersionResponse> getVersion() {
        long version = navigationService.getCurrentVersion();
        return ResponseEntity.ok(new NavigationVersionResponse(version));
    }
}
