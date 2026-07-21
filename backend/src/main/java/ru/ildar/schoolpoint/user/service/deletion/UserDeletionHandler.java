package ru.ildar.schoolpoint.user.service.deletion;

import ru.ildar.schoolpoint.user.entity.UserEntity;

public interface UserDeletionHandler {

    String name();

    int execute(UserEntity user, boolean dryRun);
}
