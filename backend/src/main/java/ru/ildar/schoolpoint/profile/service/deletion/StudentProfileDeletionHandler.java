package ru.ildar.schoolpoint.profile.service.deletion;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.repository.StudentProfileRepository;
import ru.ildar.schoolpoint.user.service.deletion.UserDeletionHandler;

@Component
@Order(100)
public class StudentProfileDeletionHandler implements UserDeletionHandler {

    private final StudentProfileRepository repository;

    public StudentProfileDeletionHandler(StudentProfileRepository repository) {
        this.repository = repository;
    }

    @Override
    public String name() {
        return "StudentProfile";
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
