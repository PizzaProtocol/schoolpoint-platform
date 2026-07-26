package ru.ildar.schoolpoint.performance;

import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import jakarta.persistence.PersistenceContext;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.education.application.dto.GradeSubjectResponse;
import ru.ildar.schoolpoint.education.application.mapper.GradeSubjectMapper;
import ru.ildar.schoolpoint.education.domain.model.GradeSubject;
import ru.ildar.schoolpoint.education.infrastructure.repository.EducationGradeSubjectRepository;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("default")
@Transactional
@TestPropertySource(properties = {
    "app.mail.from-email=test@schoolpoint.local",
    "app.mail.from-name=Test",
    "spring.mail.host=localhost",
    "spring.mail.port=1025",
    "spring.mail.username=test",
    "spring.mail.password=test",
    "app.admin.password=test123",
    "spring.mail.properties.mail.smtp.auth=false",
    "spring.jpa.properties.hibernate.generate_statistics=true",
    "logging.level.org.hibernate.stat=DEBUG"
})
class GradeSubjectPerformanceMeasurementTest {

    @PersistenceContext
    private EntityManager em;

    @Autowired
    private EntityManagerFactory emf;

    @Autowired
    private EducationGradeSubjectRepository gradeSubjectRepository;

    @Autowired
    private GradeSubjectMapper gradeSubjectMapper;

    private long testUserId;
    private long seq;
    private int levelCounter = 100;

    private String uniqueCode() {
        return "p" + (++seq) + "n" + (System.nanoTime() % 100000);
    }

    private int uniqueSort() {
        return (int) ((++seq) + System.nanoTime() & 0x7fffffff);
    }

    @BeforeEach
    void setUp() {
        seq = 0;
        levelCounter = 100;
        testUserId = ((Number) em.createNativeQuery("""
            INSERT INTO users (username, password_hash, role_id, created_at)
            VALUES (:username, '$2a$10$dummyhash', 1, NOW())
            RETURNING id
            """)
            .setParameter("username", "perf-gs-" + System.nanoTime())
            .getSingleResult()).longValue();
    }

    private long ensureEducationSystem() {
        List<?> result = em.createNativeQuery(
            "SELECT id FROM education_system LIMIT 1"
        ).getResultList();
        if (!result.isEmpty()) {
            return ((Number) result.get(0)).longValue();
        }
        return ((Number) em.createNativeQuery("""
            INSERT INTO education_system (code, name, created_by, updated_by, created_at, updated_at)
            VALUES (:code, :name, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", uniqueCode())
            .setParameter("name", "Test System")
            .setParameter("userId", testUserId)
            .getSingleResult()).longValue();
    }

    private long ensureSubjectType(long eduSysId) {
        List<?> result = em.createNativeQuery(
            "SELECT id FROM subject_type LIMIT 1"
        ).getResultList();
        if (!result.isEmpty()) {
            return ((Number) result.get(0)).longValue();
        }
        return ((Number) em.createNativeQuery("""
            INSERT INTO subject_type (code, name, name_key, sort_order, education_system_id, created_by, updated_by, created_at, updated_at)
            VALUES (:code, :name, :nameKey, :sort, :eduSysId, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", uniqueCode())
            .setParameter("name", "Test Type")
            .setParameter("nameKey", "key." + uniqueCode())
            .setParameter("sort", 1)
            .setParameter("eduSysId", eduSysId)
            .setParameter("userId", testUserId)
            .getSingleResult()).longValue();
    }

    private long createSubject(long eduSysId, long typeId, String name) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO subject_dictionary (name, name_key, subject_type_id, sort_order, created_at, updated_at)
            VALUES (:name, :nameKey, :typeId, :sort, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("name", name)
            .setParameter("nameKey", "key." + name)
            .setParameter("typeId", typeId)
            .setParameter("sort", 1)
            .getSingleResult()).longValue();
    }

    private long createGradeLevel(String name) {
        int level = levelCounter++;
        return ((Number) em.createNativeQuery("""
            INSERT INTO grade_level (code, name, name_key, level, created_at, updated_at)
            VALUES (:code, :name, :nameKey, :level, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", uniqueCode())
            .setParameter("name", name)
            .setParameter("nameKey", "key." + name)
            .setParameter("level", level)
            .getSingleResult()).longValue();
    }

    private long ensureProgram(long eduSysId) {
        List<?> result = em.createNativeQuery(
            "SELECT id FROM program WHERE is_deleted = false LIMIT 1"
        ).getResultList();
        if (!result.isEmpty()) {
            return ((Number) result.get(0)).longValue();
        }
        return ((Number) em.createNativeQuery("""
            INSERT INTO program (education_system_id, title, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:eduSysId, :title, 0, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("eduSysId", eduSysId)
            .setParameter("title", "Test Program")
            .setParameter("userId", testUserId)
            .getSingleResult()).longValue();
    }

    private long insertGradeSubject(String code, long programId, long subjectId, long gradeId) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO grade_subject (program_id, subject_id, grade_id, code, title, sort_order, current_version, created_by, updated_by, created_at, updated_at)
            VALUES (:programId, :subjectId, :gradeId, :code, :title, :sort, 0, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("code", code)
            .setParameter("title", "GS " + code)
            .setParameter("programId", programId)
            .setParameter("subjectId", subjectId)
            .setParameter("gradeId", gradeId)
            .setParameter("sort", uniqueSort())
            .setParameter("userId", testUserId)
            .getSingleResult()).longValue();
    }

    private long insertCurriculum(long gradeSubjectId, String gradeLevel) {
        return ((Number) em.createNativeQuery("""
            INSERT INTO curriculum (grade_subject_id, grade_level, title, sort_order, status, is_active, created_by, updated_by, created_at, updated_at)
            VALUES (:gsId, :gradeLevel, :title, :sort, 'DRAFT', true, :userId, :userId, NOW(), NOW())
            RETURNING id
            """)
            .setParameter("gsId", gradeSubjectId)
            .setParameter("gradeLevel", gradeLevel)
            .setParameter("title", "CR " + gradeLevel)
            .setParameter("sort", uniqueSort())
            .setParameter("userId", testUserId)
            .getSingleResult()).longValue();
    }

    // =========================================================================
    // Test 1: List endpoint (findByProgram, returns List) — curricula NOT in EntityGraph
    // =========================================================================

    @Test
    void measureHibernateStatisticsForGradeSubjectList() {
        Statistics stats = emf.unwrap(org.hibernate.SessionFactory.class).getStatistics();
        stats.clear();

        long eduSysId = ensureEducationSystem();
        long typeId = ensureSubjectType(eduSysId);
        long programId = ensureProgram(eduSysId);

        int gradeSubjectCount = 10;
        long[] gsIds = new long[gradeSubjectCount];
        for (int i = 0; i < gradeSubjectCount; i++) {
            long subjectId = createSubject(eduSysId, typeId, "GS Subject " + i + "-" + uniqueCode());
            long gradeId = createGradeLevel("GS Grade " + i + "-" + uniqueCode());
            long gsId = insertGradeSubject(uniqueCode(), programId, subjectId, gradeId);
            gsIds[i] = gsId;
        }

        for (int i = 0; i < gradeSubjectCount; i++) {
            insertCurriculum(gsIds[i], "grade-" + uniqueCode());
            insertCurriculum(gsIds[i], "grade-" + uniqueCode());
        }

        em.flush();
        em.clear();
        stats.clear();

        // --- MEASUREMENT ---
        long startTime = System.currentTimeMillis();

        List<GradeSubject> gradeSubjects = gradeSubjectRepository
            .findByProgramIdAndIsDeletedFalseOrderBySortOrderAsc(programId);

        long queryTime1 = System.currentTimeMillis() - startTime;
        long queryCount1 = stats.getQueryExecutionCount();
        long prepareCount1 = stats.getPrepareStatementCount();
        long collFetch1 = stats.getCollectionFetchCount();
        long entityLoad1 = stats.getEntityLoadCount();

        startTime = System.currentTimeMillis();

        List<GradeSubjectResponse> responses = gradeSubjects.stream()
            .map(gradeSubjectMapper::toResponse)
            .toList();

        long mappingTime = System.currentTimeMillis() - startTime;
        long queryCount2 = stats.getQueryExecutionCount();
        long prepareCount2 = stats.getPrepareStatementCount();
        long collFetch2 = stats.getCollectionFetchCount();
        long entityLoad2 = stats.getEntityLoadCount();

        long extraQueries = queryCount2 - queryCount1;
        long extraPrepares = prepareCount2 - prepareCount1;
        long extraCollFetch = collFetch2 - collFetch1;
        long extraEntityLoad = entityLoad2 - entityLoad1;

        System.out.println("============================================");
        System.out.println("TEST 1: LIST ENDPOINT (findByProgramOrdered)");
        System.out.println("============================================");
        System.out.println("GradeSubjects:        " + gradeSubjects.size() + " (each with 2 curricula)");
        System.out.println("--- SQL Metrics ---");
        System.out.println("Query executions:     " + queryCount1 + " -> " + queryCount2 + "  (delta: " + extraQueries + ")");
        System.out.println("Prepare statements:   " + prepareCount1 + " -> " + prepareCount2 + "  (delta: " + extraPrepares + ")");
        System.out.println("Collection fetches:   " + collFetch1 + " -> " + collFetch2 + "  (delta: " + extraCollFetch + ")");
        System.out.println("Entity loads:         " + entityLoad1 + " -> " + entityLoad2 + "  (delta: " + extraEntityLoad + ")");
        System.out.println("--- Time ---");
        System.out.println("Query:                " + queryTime1 + " ms");
        System.out.println("Mapping:              " + mappingTime + " ms");
        System.out.println("--- Verdict ---");
        if (extraQueries <= 1 && extraCollFetch <= 1) {
            System.out.println("NO N+1 — batch_fetch_size=32 loads curricula in 1 batch");
        } else {
            System.out.println("N+1 DETECTED — extra=" + extraQueries + " collFetch=" + extraCollFetch);
        }
        System.out.println("============================================");

        assertThat(responses).hasSize(gradeSubjectCount);
    }

    // =========================================================================
    // Test 2: Detail endpoint (findById) — curricula IN EntityGraph
    // =========================================================================

    @Test
    void measureHibernateStatisticsForGradeSubjectDetail() {
        Statistics stats = emf.unwrap(org.hibernate.SessionFactory.class).getStatistics();
        stats.clear();

        long eduSysId = ensureEducationSystem();
        long typeId = ensureSubjectType(eduSysId);
        long programId = ensureProgram(eduSysId);
        long subjectId = createSubject(eduSysId, typeId, "Detail Subject " + uniqueCode());
        long gradeId = createGradeLevel("Detail Grade " + uniqueCode());

        long gsId = insertGradeSubject(uniqueCode(), programId, subjectId, gradeId);
        insertCurriculum(gsId, "grade-" + uniqueCode());
        insertCurriculum(gsId, "grade-" + uniqueCode());

        em.flush();
        em.clear();
        stats.clear();

        long startTime = System.currentTimeMillis();

        GradeSubject gradeSubject = gradeSubjectRepository
            .findByIdAndIsDeletedFalse(gsId)
            .orElseThrow();

        long queryTime1 = System.currentTimeMillis() - startTime;

        startTime = System.currentTimeMillis();
        GradeSubjectResponse response = gradeSubjectMapper.toResponse(gradeSubject);
        long mappingTime = System.currentTimeMillis() - startTime;

        long totalQueries = stats.getQueryExecutionCount();
        long collectionFetchCount = stats.getCollectionFetchCount();
        long prepareCount = stats.getPrepareStatementCount();

        System.out.println("============================================");
        System.out.println("TEST 2: DETAIL ENDPOINT (findById)");
        System.out.println("============================================");
        System.out.println("--- SQL Metrics ---");
        System.out.println("Query executions:     " + totalQueries);
        System.out.println("Prepare statements:   " + prepareCount);
        System.out.println("Collection fetches:   " + collectionFetchCount);
        System.out.println("--- Time ---");
        System.out.println("Query:                " + queryTime1 + " ms");
        System.out.println("Mapping:              " + mappingTime + " ms");
        System.out.println("--- Verdict ---");
        if (totalQueries <= 1 && collectionFetchCount == 0) {
            System.out.println("NO N+1 — EntityGraph eagerly loads curricula");
        } else {
            System.out.println("N+1 — queries=" + totalQueries + " collFetch=" + collectionFetchCount);
        }
        System.out.println("============================================");

        assertThat(response).isNotNull();
    }

    // =========================================================================
    // Test 3: Paged search (search/findByProgram with pagination) — curricula NOT in EntityGraph
    // =========================================================================

    @Test
    void searchWithCurriculaInEntityGraph_wouldFixNPlusOne() {
        Statistics stats = emf.unwrap(org.hibernate.SessionFactory.class).getStatistics();
        stats.clear();

        long eduSysId = ensureEducationSystem();
        long typeId = ensureSubjectType(eduSysId);
        long programId = ensureProgram(eduSysId);

        for (int i = 0; i < 10; i++) {
            long subjectId = createSubject(eduSysId, typeId, "Search Subject " + i + "-" + uniqueCode());
            long gradeId = createGradeLevel("Search Grade " + i + "-" + uniqueCode());
            long gsId = insertGradeSubject(uniqueCode(), programId, subjectId, gradeId);
            insertCurriculum(gsId, "grade-" + uniqueCode());
            insertCurriculum(gsId, "grade-" + uniqueCode());
        }

        em.flush();
        em.clear();
        stats.clear();

        long startTime = System.currentTimeMillis();

        Page<GradeSubject> gradeSubjects = gradeSubjectRepository
            .findByProgramIdAndIsDeletedFalse(programId, PageRequest.of(0, 20));

        long queryTime1 = System.currentTimeMillis() - startTime;
        long queryCount1 = stats.getQueryExecutionCount();

        startTime = System.currentTimeMillis();
        List<GradeSubjectResponse> responses = gradeSubjects.stream()
            .map(gradeSubjectMapper::toResponse)
            .toList();
        long mappingTime = System.currentTimeMillis() - startTime;

        long queryCount2 = stats.getQueryExecutionCount();
        long extraQueries = queryCount2 - queryCount1;
        long collectionFetchCount = stats.getCollectionFetchCount();
        long prepareCount = stats.getPrepareStatementCount();

        System.out.println("============================================");
        System.out.println("TEST 3: PAGED SEARCH (page 0/20)");
        System.out.println("============================================");
        System.out.println("Returned:             " + gradeSubjects.getNumberOfElements());
        System.out.println("--- SQL Metrics ---");
        System.out.println("Query executions:     " + queryCount1 + " -> " + queryCount2);
        System.out.println("Extra (curricula):    " + extraQueries);
        System.out.println("Prepare statements:   " + prepareCount);
        System.out.println("Collection fetches:   " + collectionFetchCount);
        System.out.println("--- Time ---");
        System.out.println("Query:                " + queryTime1 + " ms");
        System.out.println("Mapping:              " + mappingTime + " ms");
        System.out.println("--- Verdict ---");
        if (extraQueries <= 1 && collectionFetchCount <= 1) {
            System.out.println("NO N+1 — batch_fetch_size=32 loads curricula in 1 batch");
        } else {
            System.out.println("N+1 PRESENT — extra=" + extraQueries + " collFetch=" + collectionFetchCount);
        }
        System.out.println("============================================");

        assertThat(responses).hasSize(10);
    }
}
