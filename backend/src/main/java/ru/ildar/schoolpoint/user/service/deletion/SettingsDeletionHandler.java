package ru.ildar.schoolpoint.user.service.deletion;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.UserSettingsRepository;

@Component
@Order(200)
public class SettingsDeletionHandler implements UserDeletionHandler {

    private final UserSettingsRepository userSettingsRepository;

    public SettingsDeletionHandler(UserSettingsRepository userSettingsRepository) {
        this.userSettingsRepository = userSettingsRepository;
    }

    @Override
    public String name() {
        return "UserSettings";
    }

    @Override
    public int execute(UserEntity user, boolean dryRun) {
        var settings = userSettingsRepository.findByUserId(user.getId());
        if (settings.isEmpty()) {
            return 0;
        }
        if (!dryRun) {
            userSettingsRepository.delete(settings.get());
        }
        return 1;
    }
}
