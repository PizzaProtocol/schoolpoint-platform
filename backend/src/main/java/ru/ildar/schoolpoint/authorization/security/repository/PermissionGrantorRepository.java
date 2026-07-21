package ru.ildar.schoolpoint.authorization.security.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionGrantorEntity;
import ru.ildar.schoolpoint.authorization.security.entity.PermissionGrantorId;

import java.util.List;

public interface PermissionGrantorRepository extends JpaRepository<PermissionGrantorEntity, PermissionGrantorId> {

    List<PermissionGrantorEntity> findByRole_Id(Long roleId);
}
