package ru.ildar.schoolpoint.tenant;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

/**
 * Repository for {@link TenantEntity}.
 *
 * <p>Uniqueness of {@code code} is enforced at the database level by:
 * <ul>
 *   <li>A {@code UNIQUE} constraint on the column.</li>
 *   <li>A {@code CHECK (code = UPPER(code))} constraint — codes are
 *       always stored in uppercase ({@link Locale#ROOT}).</li>
 * </ul>
 */
@Repository
public interface TenantRepository extends JpaRepository<TenantEntity, Long> {

    /**
     * Check whether a tenant with the given code exists.
     * <p>Performs an {@code EXISTS} query — no entity is loaded.
     *
     * @param code the tenant code (case-sensitive, stored uppercase)
     * @return {@code true} if a tenant with this code exists
     */
    boolean existsByCode(String code);

    /**
     * Look up a tenant by its exact uppercase code.
     * <p>Intended for <b>internal / admin</b> use where the caller
     * guarantees the code is already in the correct case.
     * For user-facing lookups prefer {@link #findByCodeIgnoreCase(String)}.
     *
     * @param code the exact uppercase code
     * @return the tenant, if found
     */
    Optional<TenantEntity> findByCode(String code);

    /**
     * Look up a tenant by code ignoring case.
     * <p>Safe for user-facing input where the case cannot be guaranteed.
     *
     * @param code the tenant code (case-insensitive lookup)
     * @return the tenant, if found
     */
    Optional<TenantEntity> findByCodeIgnoreCase(String code);

    /**
     * Look up an active tenant by its exact uppercase code.
     * <p>Primary business method — returns only tenants in the
     * expected operational state.
     *
     * @param code   the exact uppercase code
     * @param status the expected tenant status
     * @return the tenant, if found and matching the status
     */
    Optional<TenantEntity> findByCodeAndStatus(String code, TenantStatus status);
}
