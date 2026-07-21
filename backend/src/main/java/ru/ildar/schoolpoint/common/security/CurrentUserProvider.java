package ru.ildar.schoolpoint.common.security;

import ru.ildar.schoolpoint.user.entity.UserEntity;


public interface CurrentUserProvider {

    UserEntity getCurrentUser();

}
