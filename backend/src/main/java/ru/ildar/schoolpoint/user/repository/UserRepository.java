package ru.ildar.schoolpoint.user.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.user.entity.UserEntity;
import ru.ildar.schoolpoint.user.entity.UserStatus;
import ru.ildar.schoolpoint.user.infrastructure.projection.UsernameProjection;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;

public interface UserRepository extends JpaRepository<UserEntity, Long> {

    @Query("SELECT u FROM UserEntity u WHERE u.id = :id AND u.deletedAt IS NULL")
    Optional<UserEntity> findNonDeletedById(@Param("id") Long id);

    @Query("SELECT u FROM UserEntity u WHERE u.id = :id AND u.status = :status AND u.deletedAt IS NULL")
    Optional<UserEntity> findActiveByIdWithStatus(@Param("id") Long id, @Param("status") UserStatus status);

    default Optional<UserEntity> findActiveById(Long id) {
        return findActiveByIdWithStatus(id, UserStatus.ACTIVE);
    }

    @Query("SELECT u FROM UserEntity u LEFT JOIN FETCH u.role WHERE u.id = :id")
    Optional<UserEntity> findByIdWithRole(@Param("id") Long id);

    @Query("SELECT u FROM UserEntity u WHERE u.passwordResetToken = :token AND u.deletedAt IS NULL")
    Optional<UserEntity> findByPasswordResetToken(@Param("token") String token);

    @Query("SELECT u FROM UserEntity u WHERE u.emailVerificationToken = :token AND u.deletedAt IS NULL")
    Optional<UserEntity> findByEmailVerificationToken(@Param("token") String token);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByUsernameIgnoreCase(String username);

    boolean existsByEmailIgnoreCaseAndIdNot(String email, Long id);

    @Query("SELECT u FROM UserEntity u WHERE u.deletedAt IS NULL AND u.status IN :statuses ORDER BY u.displayName")
    Page<UserEntity> findAllAssignableUsers(@Param("statuses") Set<UserStatus> statuses, Pageable pageable);

    default Page<UserEntity> findAllAssignableUsers(Pageable pageable) {
        return findAllAssignableUsers(Set.of(UserStatus.ACTIVE), pageable);
    }

    @Query("SELECT u FROM UserEntity u WHERE u.id = :id AND u.deletedAt IS NULL AND u.status = 'ACTIVE'")
    Page<UserEntity> searchForRoleAssignmentById(@Param("id") Long id, Pageable pageable);

    @Query("SELECT u FROM UserEntity u WHERE u.deletedAt IS NULL AND u.status = 'ACTIVE' " +
           "AND (LOWER(u.displayName) LIKE :search OR LOWER(u.email) LIKE :search OR LOWER(u.username) LIKE :search)")
    Page<UserEntity> searchForRoleAssignmentByText(@Param("search") String search, Pageable pageable);

    @Modifying
    @Query("UPDATE UserEntity u SET u.tokenVersion = COALESCE(u.tokenVersion, 0) + 1 WHERE u.id = :id")
    int incrementTokenVersion(@Param("id") Long id);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE UserEntity u SET u.defaultLessonsPerTopic = :value WHERE u.id = :userId AND u.deletedAt IS NULL")
    int updateDefaultLessonsPerTopic(@Param("userId") Long userId, @Param("value") Integer value);

    @Query("SELECT u.role.code FROM UserEntity u WHERE u.id = :id")
    Set<RoleCode> findRoleCodesByUserId(@Param("id") Long id);

    long countByStatusNot(UserStatus status);

    long countByStatus(UserStatus status);

    @Query("SELECT COUNT(u) FROM UserEntity u WHERE u.role.code IN :codes AND u.status <> :excludeStatus")
    long countUsersByRoleCodes(@Param("codes") Collection<RoleCode> codes, @Param("excludeStatus") UserStatus excludeStatus);

    @Query("SELECT COUNT(u) FROM UserEntity u WHERE u.role.code IN :codes")
    long countUsersByRoleCodesIncludingDeleted(@Param("codes") Collection<RoleCode> codes);

    @Query("SELECT COUNT(u) FROM UserEntity u WHERE u.role.code = :code AND u.status <> :excludeStatus")
    long countByRoleCodeAndStatusNot(@Param("code") RoleCode code, @Param("excludeStatus") UserStatus excludeStatus);

    @Query("SELECT COUNT(u) FROM UserEntity u WHERE u.role.code = :code")
    long countByRoleCode(@Param("code") RoleCode code);

    @Query("SELECT u FROM UserEntity u WHERE " +
           "(:search IS NULL OR LOWER(u.displayName) LIKE :search OR LOWER(u.email) LIKE :search OR LOWER(u.username) LIKE :search) " +
           "AND (:role IS NULL OR u.role.code = :role) " +
           "AND (:status IS NULL OR u.status = :status) " +
           "AND u.deletedAt IS NULL " +
           "ORDER BY u.displayName")
    Page<UserEntity> findUsers(@Param("search") String search, @Param("role") RoleCode role,
                               @Param("status") UserStatus status, Pageable pageable);

    @Query("SELECT u FROM UserEntity u WHERE " +
           "(:search IS NULL OR LOWER(u.displayName) LIKE :search OR LOWER(u.email) LIKE :search OR LOWER(u.username) LIKE :search) " +
           "AND (:role IS NULL OR u.role.code = :role) " +
           "AND (:status IS NULL OR u.status = :status) " +
           "ORDER BY u.displayName")
    Page<UserEntity> findAllUsers(@Param("search") String search, @Param("role") RoleCode role,
                                  @Param("status") UserStatus status, Pageable pageable);

    @Query("SELECT u FROM UserEntity u WHERE u.deletedAt IS NULL AND LOWER(u.username) = :username")
    Optional<UserEntity> findNonDeletedByUsername(@Param("username") String username);

    @Query("SELECT u FROM UserEntity u WHERE u.deletedAt IS NULL AND LOWER(u.email) = :email")
    Optional<UserEntity> findNonDeletedByEmail(@Param("email") String email);

    @Query("SELECT u FROM UserEntity u WHERE u.role.code IN :roles " +
           "AND (:search IS NULL OR LOWER(u.displayName) LIKE :search OR LOWER(u.email) LIKE :search OR LOWER(u.username) LIKE :search) " +
           "AND (:status IS NULL OR u.status = :status) " +
           "AND u.deletedAt IS NULL")
    Page<UserEntity> findUsersByRoles(@Param("roles") List<RoleCode> roles, @Param("search") String search,
                                      @Param("status") UserStatus status, Pageable pageable);

    long countByRoleCodeAndStatus(RoleCode code, UserStatus status);

    @Query("SELECT COUNT(u) FROM UserEntity u WHERE u.role.code IN :roles AND u.createdAt >= :since AND u.deletedAt IS NULL")
    long countCreatedSinceByRoles(@Param("roles") List<RoleCode> roles, @Param("since") Instant since);

    @Query("SELECT COUNT(u) FROM UserEntity u WHERE u.role.code IN :roles AND u.mustChangePassword = true AND u.deletedAt IS NULL")
    long countPasswordResetRequired(@Param("roles") List<RoleCode> roles);

    long countByRoleId(Long roleId);

    @Modifying
    @Query("UPDATE UserEntity u SET u.tokenVersion = COALESCE(u.tokenVersion, 0) + 1 WHERE u.role.id = :roleId")
    int invalidateTokensByRoleId(@Param("roleId") Long roleId);

    @Query("SELECT u.id, u.displayName FROM UserEntity u WHERE u.id IN :ids")
    List<Object[]> findDisplayNamesByIds(@Param("ids") Set<Long> ids);

    /**
     * Single-query batch lookup of usernames used by the cross-module
     * {@code UserQueryPort} adapter (avoids N+1).
     */
    @Query("SELECT u.id AS id, u.username AS username FROM UserEntity u WHERE u.id IN :ids")
    List<UsernameProjection> findUsernamesByIds(@Param("ids") Collection<Long> ids);
}
