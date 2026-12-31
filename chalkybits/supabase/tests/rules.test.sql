begin;
create extension if not exists pgtap with schema extensions;

-- Behaviour that a single allowed/refused check does not cover.
create function pg_temp.uid(who text) returns uuid language sql immutable as
$$ select md5(who)::uuid $$;

insert into auth.users (id, email, email_confirmed_at)
select pg_temp.uid(who), who || '@example.com', case when who <> 'unverified' then now() end
from unnest(array['admin','teacher','staff','owner','editor','grader','viewer','suspended',
                  'outsider','newcomer','unverified']) who;

insert into public.schools values (pg_temp.uid('A'), 'School A'), (pg_temp.uid('B'), 'School B');
insert into public.school_members (school_id, user_id, role, status)
select pg_temp.uid('A'), pg_temp.uid(who), role, status from (values
  ('admin','admin','active'), ('teacher','teacher','active'), ('staff','staff','active'),
  ('owner','staff','active'), ('editor','staff','active'), ('grader','staff','active'),
  ('viewer','staff','active'), ('suspended','admin','suspended')) v(who, role, status);
insert into public.school_members values (pg_temp.uid('B'), pg_temp.uid('outsider'), 'admin');

-- A1 is in use, A2 is archived, B1 belongs to the other school.
insert into public.classes (id, school_id, name, archived_at) values
  (pg_temp.uid('A1'), pg_temp.uid('A'), 'Math', null),
  (pg_temp.uid('A2'), pg_temp.uid('A'), 'Old math', now()),
  (pg_temp.uid('B1'), pg_temp.uid('B'), 'History', null);
insert into public.class_members
select pg_temp.uid('A'), pg_temp.uid(c), pg_temp.uid(who), who
from unnest(array['A1','A2']) c, unnest(array['owner','editor','grader','viewer']) who;
insert into public.class_members values (pg_temp.uid('A'), pg_temp.uid('A1'), pg_temp.uid('suspended'), 'owner');

insert into public.students (id, class_id, name) values
  (pg_temp.uid('s1'), pg_temp.uid('A1'), 'Ann'), (pg_temp.uid('s2'), pg_temp.uid('A1'), 'Ben'),
  (pg_temp.uid('sB'), pg_temp.uid('B1'), 'Cas');
insert into public.grade_items (id, class_id, parent_id, kind, name, total_score, position) values
  (pg_temp.uid('p1'), pg_temp.uid('A1'), null, 'period', 'Term 1', null, 0),
  (pg_temp.uid('g1'), pg_temp.uid('A1'), pg_temp.uid('p1'), 'group', 'Daily work', null, 0),
  (pg_temp.uid('t1'), pg_temp.uid('A1'), pg_temp.uid('g1'), 'test', 'Test 1', 10, 0),
  (pg_temp.uid('t2'), pg_temp.uid('A1'), pg_temp.uid('g1'), 'test', 'Test 2', 10, 1),
  (pg_temp.uid('pB'), pg_temp.uid('B1'), null, 'period', 'Term 1', null, 0),
  (pg_temp.uid('tB'), pg_temp.uid('B1'), pg_temp.uid('pB'), 'test', 'Test', 10, 0);
insert into public.grades values
  (pg_temp.uid('A1'), pg_temp.uid('s1'), pg_temp.uid('t1'), 7),
  (pg_temp.uid('B1'), pg_temp.uid('sB'), pg_temp.uid('tB'), 8);
insert into public.school_invites (id, school_id, email, role, token_hash, expires_at) values
  (pg_temp.uid('i1'), pg_temp.uid('A'), 'newcomer@example.com', 'teacher', sha256('good'), now() + interval '1 day'),
  (pg_temp.uid('iB'), pg_temp.uid('B'), 'someone@example.com', 'staff', sha256('other'), now() + interval '1 day');

-- Runs a statement as one person, undoes it, and returns the number of rows it
-- reached: 0 when row-level security hides them, -1 when refused outright.
create function pg_temp.attempt(who text, statement text) returns int language plpgsql as $$
declare
  n int;
  claims text := case who when 'anon' then '{}' else json_build_object('sub', pg_temp.uid(who))::text end;
begin
  begin
    perform set_config('role', case who when 'anon' then 'anon' else 'authenticated' end, true);
    perform set_config('request.jwt.claims', claims, true);
    execute statement;
    get diagnostics n = row_count;
    raise exception using errcode = 'ZZ000', message = n::text;
  exception
    when sqlstate 'ZZ000' then return sqlerrm::int;
    when insufficient_privilege then return -1;
  end;
end $$;

-- The same, but keeps the change and lets errors through.
create function pg_temp.act(who text, statement text) returns void language plpgsql as $$
declare claims text := json_build_object('sub', pg_temp.uid(who))::text;
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', claims, true);
  execute statement;
  perform set_config('role', 'postgres', true);
end $$;

create function pg_temp.fails(who text, statement text, code text, label text) returns text
language plpgsql as $$
begin
  begin
    perform pg_temp.act(who, statement);
  exception when others then
    perform set_config('role', 'postgres', true);
    return extensions.is(sqlstate::text, code, label);
  end;
  return extensions.ok(false, label || ' (succeeded)');
end $$;

select plan(40);

-- Last admin
select pg_temp.fails('admin', format('select public.set_member(%L, %L, ''teacher'', ''active'')', pg_temp.uid('A'), pg_temp.uid('admin')),
  '23514', 'the last admin cannot step down');
select pg_temp.fails('admin', format('select public.set_member(%L, %L, ''admin'', ''suspended'')', pg_temp.uid('A'), pg_temp.uid('admin')),
  '23514', 'the last admin cannot be suspended');
select pg_temp.fails('admin', format('select public.remove_member(%L, %L)', pg_temp.uid('A'), pg_temp.uid('admin')),
  '23514', 'the last admin cannot be removed');
select throws_ok(format('delete from auth.users where id = %L', pg_temp.uid('admin')),
  '23514', null, 'the account of a last admin cannot be deleted');

-- Invites
select pg_temp.fails('teacher', 'select public.accept_invite(''good'')', '42501', 'an invite only works for its email address');
update auth.users set email = 'newcomer@example.com.invalid' where id = pg_temp.uid('unverified');
update auth.users set email_confirmed_at = null where id = pg_temp.uid('newcomer');
select pg_temp.fails('newcomer', 'select public.accept_invite(''good'')', '42501', 'the address must be verified');
update auth.users set email_confirmed_at = now() where id = pg_temp.uid('newcomer');
update public.school_invites set expires_at = now() where id = pg_temp.uid('i1');
select pg_temp.fails('newcomer', 'select public.accept_invite(''good'')', '42501', 'an invite expires');
update public.school_invites set expires_at = now() + interval '1 day' where id = pg_temp.uid('i1');
select pg_temp.act('newcomer', 'select public.accept_invite(''good'')');
select is((select role from public.school_members where user_id = pg_temp.uid('newcomer')), 'teacher',
  'accepting gives the invited role');
select pg_temp.fails('newcomer', 'select public.accept_invite(''good'')', '42501', 'an invite works once');
select pg_temp.fails('admin', format('select public.create_invite(%L, '' Newcomer@Example.com '', ''admin'')', pg_temp.uid('A')),
  '23505', 'members cannot be invited again');

create temp table token (value text);
grant insert, select on token to authenticated;
select pg_temp.act('admin', format('insert into token select public.create_invite(%L, ''Unverified@example.com'', ''staff'')', pg_temp.uid('A')));
select is((select token_hash from public.school_invites where email = 'unverified@example.com'),
  (select sha256(convert_to(value, 'UTF8')) from token), 'only the hash of the token is stored');
select is((select length(value) from token), 64, 'tokens are long');
select ok(not exists (select 1 from public.audit_log where details::text like '%token_hash%'),
  'token hashes stay out of the audit log');

-- Score history
select pg_temp.act('grader', format('update public.grades set score = 9 where student_id = %L', pg_temp.uid('s1')));
select pg_temp.act('grader', format('update public.grades set score = 9 where student_id = %L', pg_temp.uid('s1')));
select is((select array_agg(concat(details -> 'before' ->> 'score', '>', details -> 'after' ->> 'score'))
    from public.audit_log where action = 'grades.update' and actor_id = pg_temp.uid('grader')),
  array['7>9'], 'a changed score is recorded once, with its old value');

-- Archived classes
update public.classes set archived_at = now() where id = pg_temp.uid('A1');
select is(pg_temp.attempt('owner', 'select from public.students'), 2, 'an archived class can still be read');
select is(pg_temp.attempt('owner', 'update public.students set name = ''X'''), 0, 'its students are read-only');
select is(pg_temp.attempt('owner', 'update public.grades set score = 1'), 0, 'its scores are read-only');
select is(pg_temp.attempt('owner', 'update public.grade_items set weight = 2'), 0, 'its structure is read-only');
select pg_temp.fails('owner', format('select public.move_grade_item(%L, %L, 0)', pg_temp.uid('t1'), pg_temp.uid('p1')),
  '42501', 'its items cannot be moved');
select ok(pg_temp.attempt('owner', 'update public.classes set archived_at = null where archived_at is not null') > 0,
  'the owner can restore it');
update public.classes set archived_at = null where id = pg_temp.uid('A1');

-- Member list
select is(pg_temp.attempt('staff', format('select * from public.list_members(%L)', pg_temp.uid('A'))), 9,
  'members see who is in their school');
select is(pg_temp.attempt('outsider', format('select * from public.list_members(%L)', pg_temp.uid('A'))), 0,
  'other schools see nobody');
select is(pg_temp.attempt('suspended', format('select * from public.list_members(%L)', pg_temp.uid('A'))), 0,
  'suspended members see nobody');
select is(pg_temp.attempt('anon', format('select * from public.list_members(%L)', gen_random_uuid())), -1,
  'signed-out users cannot ask');

-- Losing access
select pg_temp.act('admin', format('select public.set_member(%L, %L, ''staff'', ''suspended'')', pg_temp.uid('A'), pg_temp.uid('editor')));
select is(pg_temp.attempt('editor', 'select from public.students'), 0, 'suspending takes effect at once');
select pg_temp.act('admin', format('select public.remove_member(%L, %L)', pg_temp.uid('A'), pg_temp.uid('owner')));
select is(pg_temp.attempt('owner', 'select from public.classes'), 0, 'removing takes effect at once');
select is((select count(*)::int from public.class_members where user_id = pg_temp.uid('owner')), 0,
  'leaving a school removes class roles');
select is((select count(*)::int from public.classes where school_id = pg_temp.uid('A')), 2,
  'classes stay when their owner leaves');

-- Class roles
select pg_temp.fails('admin', format('select public.move_grade_item(%L, %L, 0)', pg_temp.uid('g1'), pg_temp.uid('p1')),
  '42501', 'an admin without a class role cannot move items');
select pg_temp.fails('admin', format('insert into public.class_members values (%L, %L, %L, ''viewer'')',
  pg_temp.uid('A'), pg_temp.uid('A1'), pg_temp.uid('outsider')), '23503', 'only school members get class roles');
select pg_temp.act('admin', format('insert into public.class_members values (%L, %L, %L, ''owner'')',
  pg_temp.uid('A'), pg_temp.uid('A1'), pg_temp.uid('admin')));
select ok(exists (select 1 from public.audit_log
    where action = 'class_members.insert' and actor_id = pg_temp.uid('admin')
      and details -> 'after' ->> 'user_id' = pg_temp.uid('admin')::text),
  'an admin giving themselves a class role is recorded');
select pg_temp.act('teacher', format('select public.create_class(%L, ''Art'')', pg_temp.uid('A')));
select is((select m.role from public.class_members m join public.classes c on c.id = m.class_id
    where c.name = 'Art' and m.user_id = pg_temp.uid('teacher')), 'owner', 'the creator owns a new class');

-- Grade tree
select pg_temp.act('admin', format('update public.class_members set role = ''editor'' where class_id = %L and user_id = %L',
  pg_temp.uid('A1'), pg_temp.uid('admin')));
select pg_temp.fails('admin', format('insert into public.grade_items (class_id, parent_id, kind, name) values (%L, %L, ''group'', ''X'')',
  pg_temp.uid('A1'), pg_temp.uid('t1')), '23514', 'a test cannot have children');
select pg_temp.fails('admin', format('insert into public.grades values (%L, %L, %L, 1)',
  pg_temp.uid('A1'), pg_temp.uid('s1'), pg_temp.uid('g1')), '23514', 'only tests have scores');
select pg_temp.fails('admin', format('update public.grades set score = ''NaN'' where student_id = %L', pg_temp.uid('s1')),
  '23514', 'a score must be a number');
select pg_temp.fails('admin', format('select public.move_grade_item(%L, %L, 0)', pg_temp.uid('g1'), pg_temp.uid('g1')),
  '23514', 'an item cannot contain itself');
insert into public.grade_items (id, class_id, parent_id, kind, name)
  values (pg_temp.uid('g2'), pg_temp.uid('A1'), pg_temp.uid('g1'), 'group', 'Inner');
select pg_temp.fails('admin', format('select public.move_grade_item(%L, %L, 0)', pg_temp.uid('g1'), pg_temp.uid('g2')),
  '23514', 'no loops');
select pg_temp.fails('admin', format('select public.move_grade_item(%L, %L, 0)', pg_temp.uid('t1'), pg_temp.uid('pB')),
  '23503', 'an item cannot move to another class');
select pg_temp.act('admin', format('select public.move_grade_item(%L, %L, 1)', pg_temp.uid('g2'), pg_temp.uid('g1')));
select is((select string_agg(name, ', ' order by position) from public.grade_items where parent_id = pg_temp.uid('g1')),
  'Test 1, Inner, Test 2', 'moving renumbers the siblings');

-- Deleting a whole school is not blocked by the last-admin rule.
select lives_ok(format('delete from public.schools where id = %L', pg_temp.uid('A')), 'a school can be deleted');

select * from finish();
rollback;
