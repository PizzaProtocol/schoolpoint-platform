# Testing

## Current Implementation

### Backend

- **Framework:** JUnit 5 + Mockito + Spring Security Test
- **Databases:** H2 (unit), PostgreSQL via Testcontainers (integration)
- **Architecture:** ArchUnit 1.4.2
- **Total test files:** 267 (230 unit, 24 integration, 13 support)

**Test categories:**
- Controller tests (@WebMvcTest): ~23
- Service tests (pure unit): ~75
- Repository tests (@DataJpaTest): ~9
- Security/authorization tests: ~45
- Integration tests (@SpringBootTest): ~131
- Domain/policy tests: ~23
- ArchUnit tests: 1 (4 rules, bootstrap only)

**Security test quality:** STRONG multi-user coverage. DictionarySecurityIntegrationTest creates 4 role users (STUDENT, TEACHER, PARENT, ADMINISTRATOR). RBAC chain ITs test full auth pipeline.

**Test commands:**
- `mvn test` — runs *Test.java (surefire defaults)
- `*IT.java` files NOT automatically run by `mvn test` (require `mvn verify`)

### Frontend

- **Unit:** Vitest 4.1.8, 92 test files
- **E2E:** Playwright 1.62.1, 25 spec files (13 substantive, 12 debug)
- **Component testing:** @testing-library/react + jest-dom + user-event

**Test categories:**
- Lesson Editor: 33 files (model, components, hooks, blocks)
- Developer feature: 11 files
- Shared/navigation/auth: 18 files
- Content Studio: 9 files
- Task Editor: 3 files
- Other: ~18 files

**E2E tests:** Heavily focused on lesson editor (10+ of 13 substantive). No E2E tests for auth flows, user management, program management, settings, or RBAC in UI.

**Architecture tests:** Deletion-verification only (verify old code removed, not boundary enforcement).

### Test Gaps

**Backend:**
- No maven-failsafe-plugin configured (IT files may not run in CI)
- ArchUnit scope too narrow (bootstrap only)
- No security regression tests for education module, media, audit, settings
- No systematic unauthenticated access testing
- Repository tests thin (9 files for many entities)

**Frontend:**
- 92 test files for 856+ source files (~10.7% coverage)
- E2E tests focused on lesson editor
- 12 of 25 E2E files are debug/temporary (zz-* prefix)
- Playwright runs only Chromium
- No API contract tests
- No visual regression tests

**Cross-cutting:**
- No end-to-end test spanning frontend + backend
- No performance/load tests
- No mutation testing
