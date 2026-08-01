package ru.ildar.schoolpoint.softdelete;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProgramGradeSubjectSoftDeleteIntegrationTest extends AbstractSoftDeleteIntegrationTest {

    private record Context(Long programId, Long gradeLevelId, Long programGradeId, Long subjectId) {
    }

    private Context createContext() {
        Long programId = insertProgram();
        Long gradeLevelId = insertGradeLevel("Grade " + uniqueCode());
        insertSubjectType(uniqueCode(), "Type " + uniqueCode(), uniqueSort());
        Long subjectTypeId = ((Number) em.createNativeQuery(
                "SELECT id FROM subject_type WHERE education_system_id = 1 ORDER BY id DESC LIMIT 1")
                .getSingleResult()).longValue();
        Long subjectId = insertSubject(subjectTypeId, "Subject " + uniqueCode());
        Long programGradeId = insertProgramGrade(programId, gradeLevelId);
        return new Context(programId, gradeLevelId, programGradeId, subjectId);
    }

    private Long insertProgramGradeSubject(Context ctx) {
        return insertProgramGradeSubject(ctx.programGradeId(), ctx.subjectId());
    }

    private void softDeleteProgramGradeSubject(Context ctx) {
        em.createNativeQuery("""
            UPDATE program_grade_subject SET is_deleted = true, deleted_at = NOW()
            WHERE program_grade_id = :pgId AND subject_id = :subjectId
            """)
            .setParameter("pgId", ctx.programGradeId())
            .setParameter("subjectId", ctx.subjectId())
            .executeUpdate();
    }

    private void softDeleteProgramGrade(Context ctx) {
        em.createNativeQuery("""
            UPDATE program_grade SET is_deleted = true, deleted_at = NOW()
            WHERE program_id = :programId AND grade_level_id = :gradeLevelId
            """)
            .setParameter("programId", ctx.programId())
            .setParameter("gradeLevelId", ctx.gradeLevelId())
            .executeUpdate();
    }

    @Test
    void programGradeSubject_softDeleteThenRecreate_shouldSucceed() {
        Context ctx = createContext();
        insertProgramGradeSubject(ctx);
        softDeleteProgramGradeSubject(ctx);
        assertThatCode(() -> insertProgramGradeSubject(ctx)).doesNotThrowAnyException();
    }

    @Test
    void programGradeSubject_createDuplicate_shouldThrow() {
        Context ctx = createContext();
        insertProgramGradeSubject(ctx);
        assertThatThrownBy(() -> insertProgramGradeSubject(ctx))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }

    @Test
    void programGradeSubject_softDeleteRecreateThenDuplicate_shouldThrow() {
        Context ctx = createContext();
        insertProgramGradeSubject(ctx);
        softDeleteProgramGradeSubject(ctx);

        assertThatCode(() -> insertProgramGradeSubject(ctx)).doesNotThrowAnyException();

        assertThatThrownBy(() -> insertProgramGradeSubject(ctx))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }

    @Test
    void programGrade_softDeleteThenRecreate_shouldSucceed() {
        Context ctx = createContext();
        softDeleteProgramGrade(ctx);
        assertThatCode(() -> insertProgramGrade(ctx.programId(), ctx.gradeLevelId()))
            .doesNotThrowAnyException();
    }

    @Test
    void programGrade_createDuplicate_shouldThrow() {
        Context ctx = createContext();
        assertThatThrownBy(() -> insertProgramGrade(ctx.programId(), ctx.gradeLevelId()))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }

    @Test
    void programGrade_softDeleteRecreateThenDuplicate_shouldThrow() {
        Context ctx = createContext();
        softDeleteProgramGrade(ctx);

        assertThatCode(() -> insertProgramGrade(ctx.programId(), ctx.gradeLevelId()))
            .doesNotThrowAnyException();

        assertThatThrownBy(() -> insertProgramGrade(ctx.programId(), ctx.gradeLevelId()))
            .isInstanceOf(org.hibernate.exception.ConstraintViolationException.class);
    }
}
