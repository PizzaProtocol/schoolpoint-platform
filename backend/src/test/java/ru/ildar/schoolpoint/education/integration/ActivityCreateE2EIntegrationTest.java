package ru.ildar.schoolpoint.education.integration;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.transaction.support.TransactionTemplate;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import ru.ildar.schoolpoint.authorization.security.model.RoleCode;
import ru.ildar.schoolpoint.dictionary.educationsystem.entity.EducationSystemEntity;
import ru.ildar.schoolpoint.dictionary.educationsystem.repository.EducationSystemRepository;
import ru.ildar.schoolpoint.dictionary.gradelevel.entity.GradeLevelEntity;
import ru.ildar.schoolpoint.dictionary.gradelevel.repository.GradeLevelRepository;
import ru.ildar.schoolpoint.dictionary.subjecttype.entity.SubjectTypeEntity;
import ru.ildar.schoolpoint.education.domain.model.*;
import ru.ildar.schoolpoint.education.infrastructure.repository.*;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeRepository;
import ru.ildar.schoolpoint.education.infrastructure.repository.ProgramGradeSubjectRepository;
import ru.ildar.schoolpoint.subject_dictionary.entity.SubjectEntity;
import ru.ildar.schoolpoint.subjects.repository.SubjectRepository;
import ru.ildar.schoolpoint.subjects.repository.SubjectTypeRepository;
import ru.ildar.schoolpoint.support.IdentityTestHelper;
import ru.ildar.schoolpoint.support.TestOutboxConfig;
import ru.ildar.schoolpoint.support.TestSupportConfig;
import ru.ildar.schoolpoint.support.TestUserFactory;
import ru.ildar.schoolpoint.user.repository.UserRepository;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = {
    "spring.main.allow-bean-definition-overriding=true",
    "spring.datasource.url=jdbc:h2:mem:e2eactdb;MODE=PostgreSQL;NON_KEYWORDS=VALUE",
    "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
    "app.mail.from-email=test@schoolpoint.local",
    "app.mail.from-name=Test",
    "spring.mail.host=localhost",
    "spring.mail.port=1025",
    "spring.mail.username=test",
    "spring.mail.password=test",
    "spring.mail.properties.mail.smtp.auth=false",
    "app.admin.password=test123",
    "logging.level.ru.ildar.schoolpoint=DEBUG",
    "logging.level.org.hibernate.SQL=DEBUG"
})
@Import({TestSupportConfig.class, TestOutboxConfig.class})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@DisplayName("E2E: POST /api/v1/lessons/{lessonId}/activities")
class ActivityCreateE2EIntegrationTest {

    private static final String CONTENT_EMAIL = "content-e2e@test.com";
    private static final String CONTENT_PASSWORD = "Test123!";

    private static int testCounter = 0;

    @Autowired private MockMvc mockMvc;
    @Autowired private com.fasterxml.jackson.databind.ObjectMapper objectMapper;
    @Autowired private TestUserFactory testUserFactory;
    @Autowired private IdentityTestHelper identityTestHelper;

    @Autowired private EducationSystemRepository educationSystemRepository;
    @Autowired private EducationProgramRepository programRepository;
    @Autowired private GradeLevelRepository gradeLevelRepository;
    @Autowired private SubjectTypeRepository subjectTypeRepository;
    @Autowired private SubjectRepository subjectRepository;
    @Autowired private ProgramGradeRepository programGradeRepository;
    @Autowired private ProgramGradeSubjectRepository programGradeSubjectRepository;
    @Autowired private EducationTopicRepository topicRepository;
    @Autowired private EducationLessonRepository lessonRepository;
    @Autowired private EducationActivityRepository activityRepository;
    @Autowired private UserRepository userRepository;
    @PersistenceContext private EntityManager entityManager;
    @Autowired private TransactionTemplate transactionTemplate;
    @Autowired private org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;

    private String contentToken;
    private Long lessonId;
    private Long contentUserId;

    @BeforeEach
    void setUp() throws Exception {
        testCounter++;
        String suffix = String.valueOf(testCounter);

        jdbcTemplate.execute("CREATE SEQUENCE IF NOT EXISTS activity_code_seq START WITH 1 INCREMENT BY 1");

        try {
            var existing = userRepository.findNonDeletedByUsername("content-e2e");
            if (existing.isEmpty()) {
                transactionTemplate.executeWithoutResult(status -> {
                    testUserFactory.createUserWithEmailAndUsername(
                            CONTENT_EMAIL, "content-e2e", CONTENT_PASSWORD, "Content Manager", RoleCode.CONTENT_MANAGER);
                });
            }
        } catch (Exception ignored) {
        }
        contentUserId = userRepository.findNonDeletedByUsername("content-e2e").orElseThrow().getId();
        contentToken = identityTestHelper.loginAndGetToken(CONTENT_EMAIL, CONTENT_PASSWORD);

        transactionTemplate.executeWithoutResult(status -> {
            EducationSystemEntity eduSystem = educationSystemRepository.save(
                    new EducationSystemEntity("E2E-" + suffix, "E2E System", "E2E test system", contentUserId));

            Program program = programRepository.save(
                    new Program(eduSystem, "E2E Program", "E2E-PRG-" + suffix, "Desc", "Goals", contentUserId));

            GradeLevelEntity gradeLevel = gradeLevelRepository.save(
                    new GradeLevelEntity("GL-" + suffix, "Grade E2E", "desc", eduSystem, 1, contentUserId));

            SubjectTypeEntity subjectType = new SubjectTypeEntity(
                    "ST-" + suffix, "Subject Type E2E", "key.st." + suffix, 1, contentUserId);
            subjectType.assignEducationSystem(eduSystem);
            SubjectTypeEntity managedSubjectType = subjectTypeRepository.save(subjectType);
            entityManager.flush();

            SubjectEntity subject = subjectRepository.save(
                    SubjectEntity.create("Subject E2E", managedSubjectType, 1));

            ProgramGrade pg = programGradeRepository.save(
                    new ProgramGrade(program, gradeLevel, 1, contentUserId));

            ProgramGradeSubject pgs = programGradeSubjectRepository.save(
                    new ProgramGradeSubject(pg, subject, 1, contentUserId));

            Topic topic = topicRepository.save(
                    new Topic(pgs, "TOP-" + suffix, "Topic E2E", "Desc", 1, null, null,
                            ru.ildar.schoolpoint.cmf.domain.enums.VisibilityScope.PRIVATE, contentUserId));

            Lesson lesson = lessonRepository.save(
                    new Lesson(topic, "LES-" + suffix, 1, contentUserId));

            lessonId = lesson.getId();
        });
    }

    @AfterEach
    void cleanUp() {
        transactionTemplate.executeWithoutResult(status -> {
            activityRepository.deleteAll();
            lessonRepository.deleteAll();
            topicRepository.deleteAll();
            programGradeSubjectRepository.deleteAll();
            programGradeRepository.deleteAll();
            subjectRepository.deleteAll();
            subjectTypeRepository.deleteAll();
            gradeLevelRepository.deleteAll();
            programRepository.deleteAll();
            educationSystemRepository.deleteAll();
        });
    }

    @Test
    @Order(1)
    @DisplayName("201 CREATED with auto-computed sortOrder=1, all fields in response")
    void createActivity_returns201_withAutoSortOrder() throws Exception {
        String requestJson = objectMapper.writeValueAsString(Map.of(
                "title", "Решаем уравнение",
                "description", "Найди неизвестное число и реши уравнение",
                "activityType", "TASK",
                "difficulty", "EASY",
                "basePoints", 10
        ));

        MvcResult result = mockMvc.perform(post("/api/v1/lessons/{lessonId}/activities", lessonId)
                        .header("Authorization", identityTestHelper.bearer(contentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestJson))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.lessonId").value(lessonId))
                .andExpect(jsonPath("$.title").value("Решаем уравнение"))
                .andExpect(jsonPath("$.description").value("Найди неизвестное число и реши уравнение"))
                .andExpect(jsonPath("$.activityType").value("TASK"))
                .andExpect(jsonPath("$.difficulty").value("EASY"))
                .andExpect(jsonPath("$.basePoints").value(10))
                .andExpect(jsonPath("$.sortOrder").value(1))
                .andExpect(jsonPath("$.code").isNotEmpty())
                .andReturn();

        String responseBody = result.getResponse().getContentAsString();
        System.out.println("=== CREATE ACTIVITY RESPONSE ===");
        System.out.println(responseBody);

        Long activityId = objectMapper.readTree(responseBody).get("id").asLong();
        assertNotNull(activityId);

        var dbActivity = activityRepository.findByIdAndLessonIdAndIsDeletedFalse(activityId, lessonId);
        assertTrue(dbActivity.isPresent(), "Activity must exist in DB");
        Activity activity = dbActivity.get();
        assertEquals("Решаем уравнение", activity.getTitle());
        assertEquals(ActivityType.TASK, activity.getActivityType());
        assertEquals(ContentDifficulty.EASY, activity.getDifficulty());
        assertEquals(10, activity.getBasePoints());
        assertEquals(1, activity.getSortOrder());
        assertFalse(activity.isDeleted());

        System.out.println("=== DB ROW VERIFIED ===");
        System.out.printf("id=%d code=%s title=%s sortOrder=%d difficulty=%s basePoints=%d%n",
                activity.getId(), activity.getCode(), activity.getTitle(),
                activity.getSortOrder(), activity.getDifficulty(), activity.getBasePoints());
    }

    @Test
    @Order(2)
    @DisplayName("Second activity in same lesson → sortOrder=2")
    void createSecondActivity_returns201_withSortOrder2() throws Exception {
        mockMvc.perform(post("/api/v1/lessons/{lessonId}/activities", lessonId)
                        .header("Authorization", identityTestHelper.bearer(contentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "First",
                                "activityType", "TASK",
                                "difficulty", "EASY",
                                "basePoints", 5
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sortOrder").value(1));

        MvcResult result = mockMvc.perform(post("/api/v1/lessons/{lessonId}/activities", lessonId)
                        .header("Authorization", identityTestHelper.bearer(contentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Second",
                                "activityType", "QUIZ",
                                "difficulty", "MEDIUM",
                                "basePoints", 15
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sortOrder").value(2))
                .andExpect(jsonPath("$.title").value("Second"))
                .andExpect(jsonPath("$.activityType").value("QUIZ"))
                .andExpect(jsonPath("$.difficulty").value("MEDIUM"))
                .andExpect(jsonPath("$.basePoints").value(15))
                .andReturn();

        String responseBody = result.getResponse().getContentAsString();
        System.out.println("=== SECOND ACTIVITY RESPONSE ===");
        System.out.println(responseBody);

        var all = activityRepository.findByLessonIdAndIsDeletedFalse(lessonId,
                org.springframework.data.domain.PageRequest.of(0, 100));
        assertEquals(2, all.getTotalElements());

        var orders = all.getContent().stream()
                .map(Activity::getSortOrder).sorted().toList();
        assertEquals(java.util.List.of(1, 2), orders);
        System.out.println("=== SORT ORDERS VERIFIED: " + orders + " ===");
    }

    @Test
    @Order(3)
    @DisplayName("Frontend sortOrder is null → backend auto-computes (frontend never sends sortOrder)")
    void createActivity_ignoresFrontendSortOrder() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/lessons/{lessonId}/activities", lessonId)
                        .header("Authorization", identityTestHelper.bearer(contentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Frontend sends null sortOrder",
                                "activityType", "TASK",
                                "difficulty", "HARD",
                                "basePoints", 20
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sortOrder").value(1))
                .andReturn();

        String responseBody = result.getResponse().getContentAsString();
        System.out.println("=== FRONTEND SORT ORDER BEHAVIOR ===");
        System.out.println(responseBody);

        Long activityId = objectMapper.readTree(responseBody).get("id").asLong();
        var dbActivity = activityRepository.findByIdAndLessonIdAndIsDeletedFalse(activityId, lessonId);
        assertTrue(dbActivity.isPresent());
        assertEquals(1, dbActivity.get().getSortOrder(),
                "When frontend doesn't send sortOrder (null), backend auto-computes MAX+1");

        System.out.println("=== FRONTEND SORT ORDER NULL → sortOrder=1 (auto-computed) ===");
    }

    @Test
    @Order(4)
    @DisplayName("Missing title → 400 Bad Request")
    void createActivity_missingTitle_returns400() throws Exception {
        mockMvc.perform(post("/api/v1/lessons/{lessonId}/activities", lessonId)
                        .header("Authorization", identityTestHelper.bearer(contentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "activityType", "TASK",
                                "difficulty", "EASY",
                                "basePoints", 10
                        ))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @Order(5)
    @DisplayName("Negative basePoints → 400 Bad Request")
    void createActivity_negativeBasePoints_returns400() throws Exception {
        mockMvc.perform(post("/api/v1/lessons/{lessonId}/activities", lessonId)
                        .header("Authorization", identityTestHelper.bearer(contentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Test",
                                "activityType", "TASK",
                                "difficulty", "EASY",
                                "basePoints", -5
                        ))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @Order(6)
    @DisplayName("Unknown difficulty → 400 Bad Request")
    void createActivity_unknownDifficulty_returns400() throws Exception {
        mockMvc.perform(post("/api/v1/lessons/{lessonId}/activities", lessonId)
                        .header("Authorization", identityTestHelper.bearer(contentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Test",
                                "activityType", "TASK",
                                "difficulty", "IMPOSSIBLE",
                                "basePoints", 10
                        ))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @Order(7)
    @DisplayName("No HTTP 500 or internal errors on normal flow")
    void createActivity_noInternalErrors() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/lessons/{lessonId}/activities", lessonId)
                        .header("Authorization", identityTestHelper.bearer(contentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Решаем уравнение",
                                "description", "Найди неизвестное число",
                                "activityType", "TASK",
                                "difficulty", "EASY",
                                "basePoints", 10
                        ))))
                .andExpect(status().isCreated())
                .andReturn();

        String body = result.getResponse().getContentAsString();
        assertFalse(body.contains("Internal Server Error"));
        assertFalse(body.contains("UnexpectedRollbackException"));
        System.out.println("=== NO INTERNAL ERRORS VERIFIED ===");
    }

    @Test
    @Order(8)
    @DisplayName("POST without lessonId in body → 201; lessonId comes from URL")
    void createActivity_withoutLessonIdInBody_returns201() throws Exception {
        String requestJson = objectMapper.writeValueAsString(Map.of(
                "title", "Regression: no lessonId in body",
                "description", "lessonId comes from URL only",
                "activityType", "TASK",
                "difficulty", "EASY",
                "basePoints", 5
        ));

        MvcResult result = mockMvc.perform(post("/api/v1/lessons/{lessonId}/activities", lessonId)
                        .header("Authorization", identityTestHelper.bearer(contentToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(requestJson))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.lessonId").value(lessonId))
                .andExpect(jsonPath("$.title").value("Regression: no lessonId in body"))
                .andReturn();

        String responseBody = result.getResponse().getContentAsString();
        Long activityId = objectMapper.readTree(responseBody).get("id").asLong();
        assertNotNull(activityId);

        var dbActivity = activityRepository.findByIdAndLessonIdAndIsDeletedFalse(activityId, lessonId);
        assertTrue(dbActivity.isPresent(), "Activity must exist in DB with lessonId from URL");
        assertEquals("Regression: no lessonId in body", dbActivity.get().getTitle());
        assertEquals(lessonId, dbActivity.get().getLesson().getId());
        System.out.println("=== REGRESSION: lessonId from URL only, no lessonId in body → 201 ===");
    }
}
