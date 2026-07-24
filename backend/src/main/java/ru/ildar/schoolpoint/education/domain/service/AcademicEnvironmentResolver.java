package ru.ildar.schoolpoint.education.domain.service;

import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.education.domain.model.AcademicContext;
import ru.ildar.schoolpoint.education.domain.model.AcademicEnvironment;

import java.util.Objects;

@Component
public class AcademicEnvironmentResolver {

    public AcademicEnvironment resolve(AcademicContext context) {
        Objects.requireNonNull(context, "context must not be null");

        var local = context.getLocalEducationSystem();
        if (local.isPresent()) {
            return new AcademicEnvironment(local.get());
        }

        var orgSystem = context.getAcademicOrganization().getDefaultEducationSystem();
        if (orgSystem != null) {
            return new AcademicEnvironment(orgSystem);
        }

        throw new EducationSystemNotResolvedException(context);
    }
}
