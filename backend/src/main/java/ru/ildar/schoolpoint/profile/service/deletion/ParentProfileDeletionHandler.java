package ru.ildar.schoolpoint.profile.service.deletion;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.ParentProfileRepository;
import ru.ildar.schoolpoint.user.service.deletion.UserDeletionHandler;

@Component
@Order(120)
public class ParentProfileDeletionHandler implements UserDeletionHandler {

    private final ParentProfileRepository repository;

    public ParentProfileDeletionHandler(ParentProfileRepository repository) {
        this.repository = repository;
    }

    @Override
    public String name() {
        return "ParentProfile";
    }

    @Override
    public int execute(UserEntity user, boolean dryRun) {
        var profile = repository.findByUser_Id(user.getId());
        if (profile.isEmpty()) {
            return 0;
        }
        if (!dryRun) {
            repository.delete(profile.get());
        }
        return 1;
    }
}
