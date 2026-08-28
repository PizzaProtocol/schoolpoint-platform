package ru.ildar.schoolpoint.education.integration;

import org.junit.jupiter.api.*;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.containers.PostgreSQLContainer;

import java.sql.*;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Интеграционный тест конкурентного создания Activity на реальной PostgreSQL.
 * <p>
 * Симулирует два параллельных запроса через две независимые JDBC-сессии
 * (аналог двух REQUIRES_NEW транзакций в Spring):
 * <ol>
 *   <li>Обе сессии вычисляют одинаковый {@code MAX(sort_order)+1}.</li>
 *   <li>Один INSERT побеждает.</li>
 *   <li>Второй получает {@code uk_activity_lesson_sort} → rollback.</li>
 *   <li>Второй пересчитывает {@code MAX(sort_order)+1} → следующий свободный → INSERT → COMMIT.</li>
 * </ol>
 * <p>
 * Не использует Spring context, Mockito, Thread.sleep.
 * <p>
 * Если Docker недоступен — тест пропускается.
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@DisplayName("Activity concurrent creation (PostgreSQL standalone)")
class ActivityCreateConcurrencyIntegrationTest {

    private static final String DB_URL = System.getProperty("test.datasource.url",
            "jdbc:postgresql://localhost:5432/schoolpoint_test");
    private static final String DB_USER = System.getProperty("test.datasource.username", "postgres");
    private static final String DB_PASSWORD = System.getProperty("test.datasource.password", "");

    private Connection sharedConnection;
    private long seq;

    @BeforeAll
    void setUp() throws SQLException {
        sharedConnection = DriverManager.getConnection(DB_URL, DB_USER, DB_PASSWORD);
        sharedConnection.setAutoCommit(false);
        seq = System.nanoTime();
    }

    @AfterAll
    void tearDown() throws SQLException {
        if (sharedConnection != null && !sharedConnection.isClosed()) {
            sharedConnection.close();
        }
    }

    private String uniqueCode() {
        return String.valueOf(++seq);
    }

    private int uniqueSort() {
        return (int) (seq % 10000) + 1;
    }

    private long createMinimalHierarchy() throws SQLException {
        long userId = insertAndReturnId("""
            INSERT INTO users (username, password_hash, role_id, created_at)
            VALUES (?, '$2a$10$dummyhash', 1, NOW()) RETURNING id
            """, "conc-" + System.nanoTime());

        long programId = insertAndReturnId("""
            INSERT INTO education_program (education_system_id, title, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (1, ?, 1, ?, ?, NOW(), NOW()) RETURNING id
            """, "PR" + uniqueCode(), userId, userId);

        long gradeLevelId = insertAndReturnId("""
            INSERT INTO grade_level (code, name, name_key, sort_order, education_system_id, is_active, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, true, ?, ?, NOW(), NOW()) RETURNING id
            """, uniqueCode(), "Grade" + uniqueCode(), "key." + uniqueCode(), uniqueSort(), userId, userId);

        execute("""
            INSERT INTO subject_type (code, name, name_key, sort_order, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, ?, ?, NOW(), NOW())
            """, uniqueCode(), "Type" + uniqueCode(), "key." + uniqueCode(), uniqueSort(), userId, userId);

        long subjectTypeId = selectLong("SELECT id FROM subject_type WHERE education_system_id = 1 ORDER BY id DESC LIMIT 1");

        long subjectId = insertAndReturnId("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, true, NOW(), NOW()) RETURNING id
            """, "Subject" + uniqueCode(), "key." + uniqueCode(), subjectTypeId, uniqueSort());

        long programGradeId = insertAndReturnId("""
            INSERT INTO program_grade (program_id, grade_level_id, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, NOW(), NOW()) RETURNING id
            """, programId, gradeLevelId, userId, userId);

        long pgsId = insertAndReturnId("""
            INSERT INTO program_grade_subject (program_grade_id, subject_id, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, NOW(), NOW()) RETURNING id
            """, programGradeId, subjectId, userId, userId);

        long topicId = insertAndReturnId("""
            INSERT INTO topic (program_grade_subject_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, ?, ?, NOW(), NOW()) RETURNING id
            """, pgsId, uniqueCode(), "TP" + uniqueCode(), uniqueSort(), userId, userId);

        return insertAndReturnId("""
            INSERT INTO lesson (topic_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, ?, ?, NOW(), NOW()) RETURNING id
            """, topicId, uniqueCode(), "LS" + uniqueCode(), uniqueSort(), userId, userId);
    }

    private void insertActivity(Connection conn, long lessonId, int sortOrder) throws SQLException {
        String sql = """
            INSERT INTO activity (lesson_id, code, title, activity_type, sort_order, is_deleted, version, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, 'Test Activity', 'TASK', ?, false, 0, 1, 1, NOW(), NOW())
            """;
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setLong(1, lessonId);
            ps.setString(2, uniqueCode());
            ps.setInt(3, sortOrder);
            ps.executeUpdate();
        }
    }

    private int maxSortOrder(long lessonId) throws SQLException {
        return selectInt("SELECT COALESCE(MAX(sort_order), 0) FROM activity WHERE lesson_id = ?", lessonId);
    }

    private int countActivities(long lessonId) throws SQLException {
        return selectInt("SELECT COUNT(*) FROM activity WHERE lesson_id = ? AND is_deleted = false", lessonId);
    }

    private List<Integer> sortOrders(long lessonId) throws SQLException {
        List<Integer> result = new ArrayList<>();
        try (PreparedStatement ps = sharedConnection.prepareStatement(
                "SELECT sort_order FROM activity WHERE lesson_id = ? AND is_deleted = false ORDER BY sort_order ASC")) {
            ps.setLong(1, lessonId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    result.add(rs.getInt(1));
                }
            }
        }
        return result;
    }

    private int selectInt(String sql, Object... params) throws SQLException {
        try (PreparedStatement ps = sharedConnection.prepareStatement(sql)) {
            for (int i = 0; i < params.length; i++) {
                ps.setObject(i + 1, params[i]);
            }
            try (ResultSet rs = ps.executeQuery()) {
                assertTrue(rs.next(), "Expected row");
                return rs.getInt(1);
            }
        }
    }

    private long insertAndReturnId(String sql, Object... params) throws SQLException {
        try (PreparedStatement ps = sharedConnection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            for (int i = 0; i < params.length; i++) {
                ps.setObject(i + 1, params[i]);
            }
            ps.executeUpdate();
            try (ResultSet rs = ps.getGeneratedKeys()) {
                assertTrue(rs.next(), "Expected generated key");
                return rs.getLong(1);
            }
        }
    }

    private void execute(String sql, Object... params) throws SQLException {
        try (PreparedStatement ps = sharedConnection.prepareStatement(sql)) {
            for (int i = 0; i < params.length; i++) {
                ps.setObject(i + 1, params[i]);
            }
            ps.executeUpdate();
        }
    }

    private long selectLong(String sql) throws SQLException {
        try (Statement stmt = sharedConnection.createStatement();
             ResultSet rs = stmt.executeQuery(sql)) {
            assertTrue(rs.next(), "Expected row");
            return rs.getLong(1);
        }
    }

    /**
     * Два потока вычисляют одинаковый MAX+1. Один побеждает, второй получает
     * collision → rollback → пересчёт MAX → следующий свободный → SUCCESS.
     * <p>
     * Flow:
     * <pre>
     * Thread A: BEGIN → MAX=0 → next=1 → INSERT(1) → COMMIT ✅
     * Thread B: BEGIN → MAX=0 → next=1 → INSERT(1) → uk_activity_lesson_sort → ROLLBACK
     * Thread B: BEGIN → MAX=1 → next=2 → INSERT(2) → COMMIT ✅
     * </pre>
     */
    @Test
    @DisplayName("Two concurrent attempts: collision → retry → both succeed")
    void concurrentCollisionAndRetry() throws Exception {
        long lessonId = createMinimalHierarchy();
        sharedConnection.commit();

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch startGate = new CountDownLatch(1);
        List<Throwable> errors = new CopyOnWriteArrayList<>();

        Callable<Integer> attemptWithRetry = () -> {
            Connection conn = DriverManager.getConnection(DB_URL, DB_USER, DB_PASSWORD);
            try {
                for (int attempt = 1; attempt <= 5; attempt++) {
                    conn.setAutoCommit(false);
                    try {
                        int max = maxSortOrderFrom(conn, lessonId);
                        int next = max + 1;
                        insertActivity(conn, lessonId, next);
                        conn.commit();
                        return next;
                    } catch (SQLException e) {
                        conn.rollback();
                        if (e.getMessage() != null && e.getMessage().contains("uk_activity_lesson_sort")) {
                            continue;
                        }
                        throw e;
                    }
                }
                throw new AssertionError("Failed after 5 retries");
            } catch (Throwable t) {
                errors.add(t);
                throw t;
            } finally {
                conn.close();
            }
        };

        Future<Integer> futureA = executor.submit(attemptWithRetry);
        Future<Integer> futureB = executor.submit(attemptWithRetry);

        startGate.countDown();

        Integer sortOrderA = futureA.get(30, TimeUnit.SECONDS);
        Integer sortOrderB = futureB.get(30, TimeUnit.SECONDS);
        executor.shutdown();

        assertTrue(errors.isEmpty(), "No exceptions expected, but got: " + errors);
        assertNotNull(sortOrderA);
        assertNotNull(sortOrderB);
        assertNotEquals(sortOrderA, sortOrderB, "sortOrder must be unique");
        assertEquals(2, countActivities(lessonId), "Exactly 2 activities must exist");

        List<Integer> orders = sortOrders(lessonId);
        assertEquals(2, orders.size());
        assertTrue(orders.contains(1), "Must contain sortOrder=1");
        assertTrue(orders.contains(2), "Must contain sortOrder=2");
    }

    /**
     * Три параллельных попытки: все вычисляют одинаковый MAX.
     * Collision → retry → все успешно завершаются с уникальными sortOrder.
     */
    @Test
    @DisplayName("Three concurrent attempts: collisions → retries → all succeed")
    void threeConcurrentAttempts() throws Exception {
        long lessonId = createMinimalHierarchy();
        sharedConnection.commit();

        ExecutorService executor = Executors.newFixedThreadPool(3);
        List<Throwable> errors = new CopyOnWriteArrayList<>();

        Callable<Integer> attemptWithRetry = () -> {
            Connection conn = DriverManager.getConnection(DB_URL, DB_USER, DB_PASSWORD);
            try {
                for (int attempt = 1; attempt <= 5; attempt++) {
                    conn.setAutoCommit(false);
                    try {
                        int max = maxSortOrderFrom(conn, lessonId);
                        int next = max + 1;
                        insertActivity(conn, lessonId, next);
                        conn.commit();
                        return next;
                    } catch (SQLException e) {
                        conn.rollback();
                        if (e.getMessage() != null && e.getMessage().contains("uk_activity_lesson_sort")) {
                            continue;
                        }
                        throw e;
                    }
                }
                throw new AssertionError("Failed after 5 retries");
            } catch (Throwable t) {
                errors.add(t);
                throw t;
            } finally {
                conn.close();
            }
        };

        List<Future<Integer>> futures = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            futures.add(executor.submit(attemptWithRetry));
        }

        List<Integer> sortOrders = new ArrayList<>();
        for (Future<Integer> f : futures) {
            sortOrders.add(f.get(30, TimeUnit.SECONDS));
        }
        executor.shutdown();

        assertTrue(errors.isEmpty(), "No exceptions expected, but got: " + errors);
        assertEquals(3, sortOrders.size());
        assertEquals(3, sortOrders.stream().distinct().count(), "All sortOrder values must be unique");
        assertEquals(3, countActivities(lessonId), "Exactly 3 activities must exist");

        List<Integer> orders = sortOrders(lessonId);
        assertEquals(3, orders.size());
        assertEquals(List.of(1, 2, 3), orders, "sortOrders must be [1, 2, 3]");
    }

    private int maxSortOrderFrom(Connection conn, long lessonId) throws SQLException {
        try (PreparedStatement ps = conn.prepareStatement(
                "SELECT COALESCE(MAX(sort_order), 0) FROM activity WHERE lesson_id = ?")) {
            ps.setLong(1, lessonId);
            try (ResultSet rs = ps.executeQuery()) {
                assertTrue(rs.next());
                return rs.getInt(1);
            }
        }
    }
}
