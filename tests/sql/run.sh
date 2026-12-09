set -e
cd "$(dirname "$0")/../.."
su postgres -c "dropdb --if-exists lux_test && createdb lux_test"
P="su postgres -c"
$P "psql -q -v ON_ERROR_STOP=1 -d lux_test -f tests/sql/supabase_stub.sql"
echo "== up"; $P "psql -q -v ON_ERROR_STOP=1 -d lux_test -f supabase/migrations/20261209120000_manager_v2_up.sql"
echo "== up again (idempotent)"; $P "psql -q -v ON_ERROR_STOP=1 -d lux_test -f supabase/migrations/20261209120000_manager_v2_up.sql"
$P "psql -tA -d lux_test -c \"select count(*) || ' tables mgr_, rls=' || bool_and(relrowsecurity) from pg_class where relname like 'mgr\_%' and relkind='r'\""
echo "== rls"; $P "psql -tA -v ON_ERROR_STOP=1 -d lux_test -f tests/sql/rls_checks.sql" 2>&1
echo "== existing data intact"; $P "psql -tA -d lux_test -c \"select (select count(*) from stores)||' stores, '||(select count(*) from products)||' products, policies='||(select count(*) from pg_policies where tablename in ('stores','products'))\""
echo "== down"; $P "psql -q -v ON_ERROR_STOP=1 -d lux_test -f supabase/migrations/20261209120000_manager_v2_down.sql"
$P "psql -tA -d lux_test -c \"select 'mgr left=' || count(*) from pg_class where relname like 'mgr\_%' and relkind='r'; select (select count(*) from stores)||' stores, '||(select count(*) from products)||' products after down'\""
