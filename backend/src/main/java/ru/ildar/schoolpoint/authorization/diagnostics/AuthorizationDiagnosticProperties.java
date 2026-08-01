package ru.ildar.schoolpoint.authorization.diagnostics;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "schoolpoint.authorization.diagnostics")
public class AuthorizationDiagnosticProperties {

    private boolean enabled = true;

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }
}
