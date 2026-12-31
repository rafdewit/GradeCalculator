#!/usr/bin/env bash
# Two admins step down at the same moment: exactly one of them may succeed.
# pgTAP uses a single connection, so this needs its own script.
set -euo pipefail
db=${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}
run() { psql "$db" -v ON_ERROR_STOP=1 -qtAX "$@"; }
school=$(run -c "select gen_random_uuid()")
first=$(run -c "select gen_random_uuid()")
second=$(run -c "select gen_random_uuid()")
cleanup() {
  run -c "delete from public.schools where id = '$school'" \
      -c "delete from public.audit_log where school_id = '$school'" \
      -c "delete from auth.users where id in ('$first', '$second')"
}
trap cleanup EXIT

run -c "insert into auth.users (id) values ('$first'), ('$second')" \
    -c "insert into public.schools values ('$school', 'Concurrency test')" \
    -c "insert into public.school_members values ('$school', '$first', 'admin'), ('$school', '$second', 'admin')"

step_down() {
  run <<SQL
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"$1"}', true);
select public.set_member('$school', '$1', 'teacher', 'active');
select pg_sleep(2);
commit;
SQL
}

step_down "$first" >/dev/null 2>&1 & a=$!
step_down "$second" >/dev/null 2>&1 & b=$!
ok=0
wait $a && ok=$((ok + 1))
wait $b && ok=$((ok + 1))
admins=$(run -c "select count(*) from public.school_members where school_id = '$school' and role = 'admin'")
echo "succeeded: $ok, admins left: $admins"
[[ $ok == 1 && $admins == 1 ]]
