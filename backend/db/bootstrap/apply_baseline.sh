#!/usr/bin/env bash
# =============================================================================
# Bootstrap: bring a clean database to baseline version 2024.12.3.1
#
# This script applies the pre-built schema dump `schema_baseline.sql` to an empty
# PostgreSQL database. The dump contains the complete schema (all tables, columns,
# constraints, indexes) plus the required system/reference data (roles, permissions,
# grade scales, etc.) of all historical Flyway migrations up to and including
# V2024_12_03_01__update_invitation_model.sql, concatenated in version order.
# The known V224/V2024_12_03_01 column references (mode, max_uses, used_count,
# dropped by V224) are fixed so the dump is applicable to a clean database.
#
# The dump contains NO user data and NO flyway_schema_history entries.
#
# Applying the dump is guaranteed to produce a working baseline state, unlike
# running the historical migrations one-by-one (which can fail on a clean DB,
# e.g. because V2024_12_03_01 references columns dropped by V224).
#
# The whole dump is applied inside a single transaction (BEGIN ... COMMIT) so
# the baseline is applied atomically: on any error everything is rolled back and
# the database remains untouched. In that case the (empty) target database must be
# recreated before re-running this script.
#
# After the baseline is applied, run 'flyway migrate' to apply the newer
# corrective migrations V2024_12_04_01 and V2024_12_04_02.
#
# Usage:
#   ./apply_baseline.sh <jdbc-url> <username> <password>
#
# Required env (or pass as args):
#   DB_URL, DB_USERNAME, DB_PASSWORD
# =============================================================================
set -euo pipefail

DB_URL="${1:-${DB_URL:-jdbc:postgresql://localhost:5432/schoolpoint}}"
DB_USER="${2:-${DB_USERNAME:-postgres}}"
DB_PASS="${3:-${DB_PASSWORD:-root}}"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
SCHEMA_DUMP="$SCRIPT_DIR/schema_baseline.sql"

if [[ ! -f "$SCHEMA_DUMP" ]]; then
    echo "ERROR: Schema dump not found: $SCHEMA_DUMP" >&2
    echo "       Add it to the repository or regenerate it (see README)." >&2
    exit 1
fi

echo "=== SchoolPoint Bootstrap: Clean DB to Baseline 2024.12.3.1 ==="
echo "Schema dump: $SCHEMA_DUMP"
echo ""

export PGPASSWORD="$DB_PASS"

DB_HOST="$(echo "$DB_URL" | sed -E 's/.*\/\/([^:]+):.*/\1/')"
DB_PORT="$(echo "$DB_URL" | sed -E 's/.*:([0-9]+)\/.*/\1/')"
DB_NAME="$(echo "$DB_URL" | sed -E 's/.*\/([^?]+).*/\1/')"

echo "Applying schema baseline (atomic, single transaction) to $DB_HOST:$DB_PORT/$DB_NAME ..."

# Wrap the dump in BEGIN ... COMMIT for atomic application. psql stops on the
# first error (ON_ERROR_STOP=1) and issues ROLLBACK, leaving the database untouched.
{
    echo "BEGIN;"
    cat "$SCHEMA_DUMP"
    echo "COMMIT;"
} | psql -v ON_ERROR_STOP=1 \
         -h "$DB_HOST" \
         -p "$DB_PORT" \
         -U "$DB_USER" \
         -d "$DB_NAME" || {
    rc=$?
    echo ""
    echo "ERROR: Failed to apply schema baseline (exit code $rc)." >&2
    echo "       The transaction was rolled back; the database is unchanged." >&2
    echo "       Recreate the empty target database and re-run this script." >&2
    exit $rc
}

echo ""
echo "=== Baseline applied successfully. Schema is at 2024.12.3.1 ==="
echo "Next: run 'flyway migrate' to apply V2024_12_04_01 and V2024_12_04_02."
