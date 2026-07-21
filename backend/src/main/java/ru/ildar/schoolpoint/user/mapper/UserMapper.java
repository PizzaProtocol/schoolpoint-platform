package ru.ildar.schoolpoint.user.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import ru.ildar.schoolpoint.user.dto.response.UserDetailsResponse;
import ru.ildar.schoolpoint.user.dto.response.UserListItemResponse;
import ru.ildar.schoolpoint.user.entity.UserEntity;

@Mapper(componentModel = "spring")
public interface UserMapper {

    @Mapping(source = "role.code", target = "role")
    @Mapping(source = "mustChangePassword", target = "passwordChangeRequired")
    UserListItemResponse toListItem(UserEntity user);

    @Mapping(source = "role.code", target = "role")
    UserDetailsResponse toDetails(UserEntity user);
}
