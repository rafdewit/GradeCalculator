begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

create table public.probe (id int);
create function public.probe_fn() returns int language sql as 'select 1';

select ok(not has_table_privilege('anon', 'public.probe', 'select'),
  'a new table is closed to signed-out users');
select ok(not has_table_privilege('authenticated', 'public.probe', 'select'),
  'a new table is closed to signed-in users');
select ok(not has_function_privilege('anon', 'public.probe_fn()', 'execute'),
  'a new function is closed to signed-out users');
select ok(not has_function_privilege('authenticated', 'public.probe_fn()', 'execute'),
  'a new function is closed to signed-in users');
select ok(not has_schema_privilege('anon', 'private', 'usage'),
  'the private schema is closed to signed-out users');

select * from finish();
rollback;
