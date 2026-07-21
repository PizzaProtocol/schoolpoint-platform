package ru.ildar.schoolpoint.common.security;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserRepository;

@Component
@RequiredArgsConstructor
public class FakeCurrentUserProvider implements CurrentUserProvider {

    private final UserRepository userRepository;

    @Override
    public UserEntity getCurrentUser() {
        return userRepository.findById(1L)
                .orElseThrow(() -> new RuntimeException("UserEntity not found"));
    }
}