# ADR-ASSESSMENT-001: Current Version Optimization for Question Bank

## Status

Accepted (MVP)

## Context

The Question Bank module uses a versioned approach where each `QuestionEntity` has multiple `QuestionVersionEntity` children. The "current" (latest) version is determined at query time via a correlated subquery:

```sql
WHERE v.version_number = (
    SELECT MAX(v2.version_number)
    FROM question_version v2
    WHERE v2.question_id = q.id
)
```

This approach works correctly and is protected by a `UNIQUE(question_id, version_number)` constraint (V134) and indexes (V146).

However, the correlated subquery runs once per row in the result set. At the current scale (MVP phase), this is not a bottleneck. But as SchoolPoint grows, this pattern will become the primary performance bottleneck for question search.

## Decision

**Phase 1 (current — MVP)**:
- Use `MAX(version_number)` correlated subquery
- Index `(question_id, version_number DESC)` for fast lookup (V146)

**Phase 2 (future — scale)**:
- Add `current_version_id UUID` column to the `question` table
- Populate it on every version creation/publishing in the domain service
- Replace the subquery with a direct JOIN: `question JOIN question_version ON current_version_id = id`
- This eliminates the subquery entirely at the cost of one extra column update per transaction

## Consequences

**Pros**:
- Eliminates correlated subquery from all search queries
- Single index lookup instead of aggregate subquery
- Linear scalability with question count

**Cons**:
- Requires additional column + index on `question` table
- Requires Flyway migration to add and backfill the column
- Requires domain service changes to maintain `current_version_id` on version transitions
- Slightly higher write cost (one extra column update per version creation)

## When to Execute Phase 2

Trigger conditions (whichever comes first):
1. Question count exceeds 100,000
2. Search query latency (p95) exceeds 50ms for the `withFilter` endpoint
3. PostgreSQL `EXPLAIN ANALYZE` shows the correlated subquery as the most expensive node in the query plan

## Related Migrations

- V134: Table creation with `UNIQUE(question_id, version_number)`
- V146: Performance indexes for MVP phase (covers Phase 1)

## Related Code

- `QuestionSpecifications.withFilter()` — the correlated subquery lives here
- `QuestionEntity.addNewVersion()` — would need to update `current_version_id`
- `QuestionEntity.publishVersion()` — would need to update `current_version_id`
