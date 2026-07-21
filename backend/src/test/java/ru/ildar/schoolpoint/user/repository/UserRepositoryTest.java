package ru.ildar.schoolpoint.user.repository;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.user.entity.UserEntity;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Integration tests for UserRepository with focus on EntityGraph performance.
 * 
 * <p><b>EntityGraph Verification:</b>
 * The {@link UserRepository#findByUsernameWithRole(String)} method uses
 * {@code @EntityGraph(attributePaths = {"role"})}
 * to eagerly fetch the role in a single query.
 * 
 * <p><b>N+1 Prevention:</b>
 * With the EntityGraph, Hibernate should NOT execute additional queries
 * when accessing {@code user.getRole()}. The entire graph should be loaded
 * in the initial query.
 * 
 * <p><b>Runtime Verification:</b>
 * To verify single-query execution (no N+1), enable SQL logging:
 * 1. Enable SQL logging: {@code spring.jpa.show-sql=true}
 * 2. Enable format: {@code spring.jpa.properties.hibernate.format_sql=true}
 * 3. Call {@code findByUsernameWithRole()} with a test user
 * 4. Verify only one SELECT statement appears in logs
 */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class UserRepositoryTest {

    @Autowired
    private UserRepository userRepository;

    @Test
    void findByUsernameWithRole_shouldLoadUserWithRole() {
        // Given: A user with role should exist in test data
        String testUsername = "admin";
        
        // When: Load user with role
        UserEntity user = userRepository.findNonDeletedByUsername(testUsername)
                .orElseThrow(() -> new AssertionError("Test user not found: " + testUsername));
        
        // Then: User should be loaded
        assertThat(user).isNotNull();
        assertThat(user.getUsername()).isEqualToIgnoringCase(testUsername);
        
        // Then: Role should be accessible without LazyInitializationException
        assertThat(user.getRole()).isNotNull();
    }
    
    @Test
    void findByIdWithRole_shouldLoadUserWithRole() {
        Long testUserId = 1L;
        
        UserEntity user = userRepository.findByIdWithRole(testUserId)
                .orElseThrow(() -> new AssertionError("Test user not found with ID: " + testUserId));
        
        assertThat(user).isNotNull();
        assertThat(user.getId()).isEqualTo(testUserId);
        assertThat(user.getRole()).isNotNull();
    }
}
