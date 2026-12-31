begin;
create extension if not exists pgtap with schema extensions;

-- Every role against every table and action, with two schools.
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

-- Ids inside the statements are spelled pg_temp.uid(...), evaluated here so that
-- signed-out users need no access to the helper.
create function pg_temp.fill(statement text) returns text language plpgsql as $$
declare key text;
begin
  for key in select distinct m[1] from regexp_matches(statement, '\{(\w+)\}', 'g') m loop
    statement := replace(statement, '{' || key || '}', quote_literal(pg_temp.uid(key)));
  end loop;
  return statement;
end $$;

create temp table people as
select * from unnest(array['admin','teacher','staff','owner','editor','grader','viewer',
                           'suspended','outsider','anon']) with ordinality as p(who, n);

create temp table cases (n serial, label text, statement text, allowed text);
insert into cases (label, statement, allowed) values
 -- schools
 ('read school',        'select from public.schools where id = {A}', 'admin teacher staff owner editor grader viewer'),
 ('create school',      'insert into public.schools (name) values (''X'')', ''),
 ('rename school',      'update public.schools set name = ''X'' where id = {A}', ''),
 ('delete school',      'delete from public.schools where id = {A}', ''),
 -- members
 ('read members',       'select from public.school_members where school_id = {A}', 'admin teacher staff owner editor grader viewer'),
 ('add member directly',    'insert into public.school_members values ({A}, {newcomer}, ''admin'')', ''),
 ('change member directly', 'update public.school_members set role = ''admin'' where school_id = {A}', ''),
 ('delete member directly', 'delete from public.school_members where school_id = {A}', ''),
 ('change member role', 'select public.set_member({A}, {staff}, ''admin'', ''active'')', 'admin'),
 ('remove member',      'select public.remove_member({A}, {staff})', 'admin'),
 -- invites
 ('read invites',       'select id, email from public.school_invites where school_id = {A}', 'admin'),
 ('read invite hashes', 'select token_hash from public.school_invites where school_id = {A}', ''),
 ('add invite directly', 'insert into public.school_invites (school_id, email, role, token_hash) values ({A}, ''x@example.com'', ''admin'', ''\x00'')', ''),
 ('change invite directly', 'update public.school_invites set role = ''admin'' where school_id = {A}', ''),
 ('delete invite directly', 'delete from public.school_invites where school_id = {A}', ''),
 ('create invite',      'select public.create_invite({A}, ''x@example.com'', ''teacher'')', 'admin'),
 ('revoke invite',      'select public.revoke_invite({i1})', 'admin'),
 -- audit log and internals
 ('read audit log',     'select from public.audit_log where school_id = {A}', 'admin'),
 ('write audit log',    'insert into public.audit_log (school_id, action, details) values ({A}, ''x'', ''{}'')', ''),
 ('change audit log',   'update public.audit_log set action = ''x''', ''),
 ('delete audit log',   'delete from public.audit_log', ''),
 ('read role table',    'select from private.role_permissions', ''),
 ('grant a permission', 'insert into private.role_permissions values (''class'', ''viewer'', ''grades.write'')', ''),
 -- classes
 ('read class',         'select from public.classes where id = {A1}', 'admin owner editor grader viewer'),
 ('create class',       'select public.create_class({A}, ''New'')', 'admin teacher'),
 ('add class directly', 'insert into public.classes (school_id, name) values ({A}, ''X'')', ''),
 ('rename class',       'update public.classes set name = ''X'' where id = {A1}', 'admin owner'),
 ('archive class',      'update public.classes set archived_at = now() where id = {A1}', 'admin owner'),
 ('move class to school', 'update public.classes set school_id = {B} where id = {A1}', ''),
 ('delete active class',   'delete from public.classes where id = {A1}', ''),
 ('delete archived class', 'delete from public.classes where id = {A2}', 'admin owner'),
 -- class access
 ('read class members',  'select from public.class_members where class_id = {A1}', 'admin owner editor grader viewer'),
 ('add class member',    'insert into public.class_members values ({A}, {A1}, {teacher}, ''viewer'')', 'admin owner'),
 ('change class role',   'update public.class_members set role = ''owner'' where class_id = {A1} and user_id = {viewer}', 'admin owner'),
 ('remove class member', 'delete from public.class_members where class_id = {A1} and user_id = {viewer}', 'admin owner'),
 -- students
 ('read students',   'select from public.students where class_id = {A1}', 'admin owner editor grader viewer'),
 ('add student',     'insert into public.students (class_id, name) values ({A1}, ''Dee'')', 'owner editor'),
 ('rename student',  'update public.students set name = ''X'' where id = {s1}', 'owner editor'),
 ('remove student',  'delete from public.students where id = {s1}', 'owner editor'),
 -- structure
 ('read structure',  'select from public.grade_items where class_id = {A1}', 'admin owner editor grader viewer'),
 ('add item',        'insert into public.grade_items (class_id, parent_id, kind, name) values ({A1}, {p1}, ''group'', ''Exams'')', 'owner editor'),
 ('change item',     'update public.grade_items set weight = 5 where id = {t1}', 'owner editor'),
 ('move item',       'select public.move_grade_item({t1}, {p1}, 0)', 'owner editor'),
 ('delete item',     'delete from public.grade_items where id = {t2}', 'owner editor'),
 -- grades
 ('read grades',     'select from public.grades where class_id = {A1}', 'admin owner editor grader viewer'),
 ('add score',       'insert into public.grades values ({A1}, {s2}, {t1}, 5)', 'owner editor grader'),
 ('change score',    'update public.grades set score = 9 where student_id = {s1}', 'owner editor grader'),
 ('upsert score',    'insert into public.grades values ({A1}, {s1}, {t1}, 9) on conflict (student_id, grade_item_id) do update set class_id = excluded.class_id, student_id = excluded.student_id, grade_item_id = excluded.grade_item_id, score = excluded.score', 'owner editor grader'),
 ('delete score',    'delete from public.grades where student_id = {s1}', 'owner editor grader');

-- Nobody in school A may see anything of school B.
insert into cases (label, statement, allowed)
select 'read other school: ' || t, format('select %s from public.%I where %I = {%s}', col, t, key, id), 'outsider'
from (values ('schools','id','B','id'), ('school_members','school_id','B','user_id'),
  ('school_invites','school_id','B','id'), ('audit_log','school_id','B','id'),
  ('classes','id','B1','id'), ('students','class_id','B1','id'),
  ('grade_items','class_id','B1','id'), ('grades','class_id','B1','score')) v(t, key, id, col);

update cases set statement = pg_temp.fill(statement);

select plan((select count(*)::int from cases, people));

select is(pg_temp.attempt(p.who, c.statement) > 0,
          p.who = any (string_to_array(c.allowed, ' ')),
          p.who || ': ' || c.label)
from cases c, people p
order by c.n, p.n;

select * from finish();
rollback;
