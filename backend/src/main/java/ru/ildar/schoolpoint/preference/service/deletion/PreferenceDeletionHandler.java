package ru.ildar.schoolpoint.preference.service.deletion;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.preference.repository.UserPreferenceRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.service.deletion.UserDeletionHandler;

@Component
@Order(210)
public class PreferenceDeletionHandler implements UserDeletionHandler {

    private final UserPreferenceRepository repository;

    public PreferenceDeletionHandler(UserPreferenceRepository repository) {
        this.repository = repository;
    }

    @Override
    public String name() {
        return "UserPreference";
    }

    @Override
    public int execute(UserEntity user, boolean dryRun) {
        var prefs = repository.findByUserId(user.getId());
        if (prefs.isEmpty()) {
            return 0;
        }
        if (!dryRun) {
            repository.delete(prefs.get());
        }
        return 1;
    }
}
