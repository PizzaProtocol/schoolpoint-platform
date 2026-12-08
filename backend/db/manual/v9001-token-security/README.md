# V9001 token-security artifacts (manual only)

These scripts are intentionally kept **outside** `src/main/resources/db/migration`.

`V9001__constrain_token_hash.sql` targets `app_data.invitations` and assumes that:

- schema `app_data` exists;
- table `app_data.invitations` exists;
- columns `token_hash` and `hash_key_id` already exist.

None of those prerequisites are created by this repository's migrations or used by the
current JPA model (`public.invitations` stores plaintext `token`). Running V9001 as part
of normal Flyway startup therefore fails with `schema "app_data" does not exist` and
blocks application startup.

Do not place these files back into the Flyway migration path until the application
schema/model has been migrated to the hashed-token design they expect. See
`docs/ai/V9001_RUNBOOK_Token_Security.md` for the intended manual procedure.
