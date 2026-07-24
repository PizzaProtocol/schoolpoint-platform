package ru.ildar.schoolpoint.context.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import ru.ildar.schoolpoint.authorization.provider.CurrentUserProvider;
import ru.ildar.schoolpoint.context.SchoolContext;
import ru.ildar.schoolpoint.context.SchoolContextData;
import ru.ildar.schoolpoint.context.TenantContext;
import ru.ildar.schoolpoint.context.TenantContextData;
import ru.ildar.schoolpoint.context.dto.UserContextResponse;
import ru.ildar.schoolpoint.context.mapper.ContextMapper;

@Service
@RequiredArgsConstructor
@Slf4j
public class ContextService {

    private final TenantContext tenantContext;
    private final SchoolContext schoolContext;
    private final ContextMapper contextMapper;
    private final CurrentUserProvider currentUserProvider;

    public UserContextResponse getContext() {
        TenantContextData tenant = tenantContext.getCurrent().orElse(null);
        SchoolContextData school = schoolContext.getCurrent().orElse(null);

        String tenantInfo = tenant != null ? tenant.code() : "not selected";
        String schoolInfo = school != null ? school.name() : "not selected";

        String userInfo;
        if (currentUserProvider.isAuthenticated()) {
            var user = currentUserProvider.getCurrentUser();
            userInfo = String.format("id=%d, username=%s", user.userId(), user.username());
        } else {
            userInfo = "not available";
        }

        log.debug("Context: tenant={}, school={}, user={}", tenantInfo, schoolInfo, userInfo);

        return contextMapper.toResponse(tenant, school);
    }
}
