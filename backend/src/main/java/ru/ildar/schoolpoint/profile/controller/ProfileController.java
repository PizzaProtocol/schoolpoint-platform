package ru.ildar.schoolpoint.profile.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import ru.ildar.schoolpoint.common.exception.NotFoundException;
import ru.ildar.schoolpoint.common.security.CurrentUserProvider;
import ru.ildar.schoolpoint.profile.entity.StudentProfileEntity;
import ru.ildar.schoolpoint.profile.dto.ProfileResponse;
import ru.ildar.schoolpoint.user.entity.StudentProfile;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;
import ru.ildar.schoolpoint.user.repository.UserRepository;

@RestController
@RequestMapping("/api/v1/profile")
@RequiredArgsConstructor
public class ProfileController {

    private final CurrentUserProvider currentUserProvider;
    private final UserRepository userRepository;
    private final StudentProfileRepository studentProfileRepository;

    @GetMapping("/me")
    public ResponseEntity<ProfileResponse> getMyProfile() {
        UserEntity currentUser = currentUserProvider.getCurrentUser();

        ProfileResponse response = new ProfileResponse(
                currentUser.getDisplayName(),
                0,
                0,
                0
        );

        if (currentUser.getRole() != null && currentUser.getRole().getCode().name().equals("STUDENT")) {
            StudentProfileEntity studentProfile = studentProfileRepository.findByUser_Id(currentUser.getId())
                    .orElseThrow(() -> new NotFoundException("Student profile not found"));
            response = new ProfileResponse(
                    currentUser.getDisplayName(),
                    studentProfile.getLevel(),
                    studentProfile.getTotalXp(),
                    studentProfile.getCurrentStreak()
            );
        }

        return ResponseEntity.ok(response);
    }
}
