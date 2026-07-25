package ru.ildar.schoolpoint.context.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.authorization.provider.CurrentUserProvider;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.context.dto.UserContextResponse;

@Service
@RequiredArgsConstructor
@Slf4j
public class ContextService {

    private final SchoolContext schoolContext;
    private final CurrentUserProvider currentUserProvider;

    public UserContextResponse getContext() {
        SchoolContextData school = schoolContext.getCurrent().orElse(null);

        String schoolInfo = school != null ? school.name() : "not selected";

        String userInfo;
        if (currentUserProvider.isAuthenticated()) {
            var user = currentUserProvider.getCurrentUser();
            userInfo = String.format("id=%d, username=%s", user.userId(), user.username());
        } else {
            userInfo = "not available";
        }

        log.debug("Context: school={}, user={}", schoolInfo, userInfo);

        return new UserContextResponse(school);
    }
}
