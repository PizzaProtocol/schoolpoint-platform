package ru.ildar.schoolpoint.education.infrastructure.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import ru.ildar.schoolpoint.education.domain.model.Program;

import java.util.List;
import java.util.Optional;

@Repository
public interface EducationProgramRepository extends JpaRepository<Program, Long> {

    @EntityGraph(attributePaths = {"educationSystem"})
    Optional<Program> findByIdAndIsDeletedFalse(Long id);

    /**
     * Блокирующее чтение программы: сериализует конкурирующие модификации
     * агрегата (например, вычисление следующего sortOrder при добавлении классов).
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Program p WHERE p.id = :id")
    Optional<Program> findByIdForUpdate(@Param("id") Long id);

    /**
     * Программы, доступные рабочему контексту Content Studio: не удалённые и не архивные.
     * Архивные программы непригодны для редактирования контента (PROGRAM_STRUCTURE_READ_ONLY),
     * поэтому выборка исключает их на уровне БД.
     */
    @EntityGraph(attributePaths = {"educationSystem"})
    @Query("SELECT p FROM Program p WHERE p.isDeleted = false AND p.isArchived = false")
    List<Program> findByIsDeletedFalseAndIsArchivedFalse();

    @EntityGraph(attributePaths = {"educationSystem"})
    Page<Program> findByIsDeletedFalse(Pageable pageable);

    @EntityGraph(attributePaths = {"educationSystem"})
    Page<Program> findByEducationSystemIdAndIsDeletedFalse(Long educationSystemId, Pageable pageable);

    @EntityGraph(attributePaths = {"educationSystem"})
    @Query("SELECT p FROM Program p WHERE p.isDeleted = false AND " +
           "(:search IS NULL OR LOWER(p.title) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<Program> search(@Param("search") String search, Pageable pageable);

    boolean existsByEducationSystemIdAndIsDeletedFalse(Long educationSystemId);

    /**
     * Обнуляет {@code copied_from_program_id} у всех программ, ссылающихся на удаляемую
     * (ADR-014 lineage). Выполняется перед физическим удалением программы, иначе
     * внешний ключ {@code fk_program_copied_from} не позволит удалить строку.
     */
    @Modifying
    @Query("UPDATE Program p SET p.copiedFromProgramId = null WHERE p.copiedFromProgramId = :programId")
    void clearCopiedFromReferences(@Param("programId") Long programId);

    /**
     * Физическое удаление программы bulk-запросом. В отличие от {@code em.remove()}
     * не помечает экземпляр как удалённый в persistence context, поэтому дочерние
     * сущности, загруженные в контекст на этапе каскадного удаления, не вызывают
     * {@code TransientObjectException} при flush.
     */
    @Modifying
    @Query("DELETE FROM Program p WHERE p.id = :id")
    void hardDeleteById(@Param("id") Long id);

    /**
     * Поиск активного черновика (Draft) для опубликованной программы
     * с пессимистической блокировкой (ADR-014 Copy-on-Write).
     * <p>
     * Гарантирует, что два конкурентных потока не создадут
     * два черновика для одной программы: первый поток блокирует
     * строку, второй ждёт завершения транзакции и читает
     * уже созданный черновик.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Program p WHERE p.copiedFromProgramId = :sourceId " +
           "AND p.publishedVersion IS NULL AND p.isDeleted = false AND p.isArchived = false")
    Optional<Program> findActiveDraftForUpdate(@Param("sourceId") Long sourceId);

    /**
     * Поиск активного черновика (Draft) для опубликованной программы
     * без блокировки (read-only проверка перед созданием нового черновика).
     */
    @Query("SELECT p FROM Program p WHERE p.copiedFromProgramId = :sourceId " +
           "AND p.publishedVersion IS NULL AND p.isDeleted = false AND p.isArchived = false")
    Optional<Program> findActiveDraftForRead(@Param("sourceId") Long sourceId);
}
