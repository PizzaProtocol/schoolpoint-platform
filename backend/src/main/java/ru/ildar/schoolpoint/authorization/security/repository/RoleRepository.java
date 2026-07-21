package ru.ildar.schoolpoint.authorization.security.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.authorization.security.entity.RoleEntity;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface RoleRepository extends JpaRepository<RoleEntity, Long> {

    Optional<RoleEntity> findByCode(RoleCode code);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM RoleEntity r WHERE r.code = :code")
    Optional<RoleEntity> findByCodeForUpdate(@Param("code") RoleCode code);

    @Query("SELECT r FROM RoleEntity r WHERE r.code IN :codes")
    List<RoleEntity> findByCodeIn(@Param("codes") Collection<RoleCode> codes);

    @Query("SELECT r FROM RoleEntity r ORDER BY r.priority DESC")
    List<RoleEntity> findAllByOrderByPriorityDesc();
}
