package ru.ildar.schoolpoint.authorization.permission.service.deletion;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import ru.ildar.schoolpoint.authorization.permission.repository.UserPermissionAssignmentRepository;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.service.deletion.UserDeletionHandler;

@Component
@Order(300)
public class PermissionAssignmentDeletionHandler implements UserDeletionHandler {

    private final UserPermissionAssignmentRepository repository;

    public PermissionAssignmentDeletionHandler(UserPermissionAssignmentRepository repository) {
        this.repository = repository;
    }

    @Override
    public String name() {
        return "PermissionAssignment";
    }

    @Override
    public int execute(UserEntity user, boolean dryRun) {
        var assignments = repository.findByUserId(user.getId());
        if (assignments.isEmpty()) {
            return 0;
        }
        if (!dryRun) {
            repository.deleteAll(assignments);
        }
        return assignments.size();
    }
}
