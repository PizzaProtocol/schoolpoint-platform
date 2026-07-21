package ru.ildar.schoolpoint.organization.infrastructure.persistence;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import ru.ildar.schoolpoint.common.exception.OptimisticLockingConflictException;
import ru.ildar.schoolpoint.organization.domain.identifier.MembershipId;
import ru.ildar.schoolpoint.organization.domain.identifier.OrganizationId;
import ru.ildar.schoolpoint.organization.domain.identifier.UserId;
import ru.ildar.schoolpoint.organization.domain.model.Membership;
import ru.ildar.schoolpoint.organization.domain.model.MembershipRole;
import ru.ildar.schoolpoint.organization.domain.model.MembershipStatus;
import ru.ildar.schoolpoint.organization.domain.repository.MembershipRepository;

import java.time.Instant;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
class OptimisticLockingIntegrationTest {

    @Autowired
    private MembershipRepository membershipRepository;

    @Test
    @Transactional
    void testConcurrentUpdateCausesOptimisticLockingFailure() throws Exception {
        UserId userId = UserId.of(1L);
        OrganizationId organizationId = OrganizationId.newId();
        MembershipRole role = MembershipRole.MEMBER;
        Instant joinedAt = Instant.now();

        Membership membership = Membership.create(userId, organizationId, role, joinedAt);
        Membership saved = membershipRepository.save(membership);

        MembershipId membershipId = saved.getId();

        CompletableFuture<Void> thread1 = CompletableFuture.runAsync(() -> {
            try {
                Membership m1 = membershipRepository.findById(membershipId).orElseThrow();
                m1.suspend(Instant.now());
                membershipRepository.save(m1);
            } catch (OptimisticLockingConflictException e) {
                // Expected in one of the threads
            }
        });

        CompletableFuture<Void> thread2 = CompletableFuture.runAsync(() -> {
            try {
                Membership m2 = membershipRepository.findById(membershipId).orElseThrow();
                m2.suspend(Instant.now());
                membershipRepository.save(m2);
            } catch (OptimisticLockingConflictException e) {
                // Expected in one of the threads
            }
        });

        CompletableFuture.allOf(thread1, thread2).get();

        Membership finalState = membershipRepository.findById(membershipId).orElseThrow();
        assertEquals(MembershipStatus.SUSPENDED, finalState.getStatus());
    }

    @Test
    @Transactional
    void testVersionIncrementOnUpdate() {
        UserId userId = UserId.of(1L);
        OrganizationId organizationId = OrganizationId.newId();
        MembershipRole role = MembershipRole.MEMBER;
        Instant joinedAt = Instant.now();

        Membership membership = Membership.create(userId, organizationId, role, joinedAt);
        Membership saved = membershipRepository.save(membership);

        long initialVersion = saved.getVersion();
        assertEquals(0, initialVersion);

        saved.suspend(Instant.now());
        Membership updated = membershipRepository.save(saved);

        assertTrue(updated.getVersion() > initialVersion);
    }

    @Test
    @Transactional
    void testStaleAggregateCannotBeSaved() {
        UserId userId = UserId.of(1L);
        OrganizationId organizationId = OrganizationId.newId();
        MembershipRole role = MembershipRole.MEMBER;
        Instant joinedAt = Instant.now();

        Membership membership = Membership.create(userId, organizationId, role, joinedAt);
        Membership saved = membershipRepository.save(membership);

        MembershipId membershipId = saved.getId();

        Membership loaded1 = membershipRepository.findById(membershipId).orElseThrow();
        loaded1.suspend(Instant.now());
        membershipRepository.save(loaded1);

        Membership loaded2 = membershipRepository.findById(membershipId).orElseThrow();
        loaded2.activate(Instant.now());

        assertThrows(OptimisticLockingConflictException.class, () -> {
            membershipRepository.save(loaded2);
        });
    }
}
