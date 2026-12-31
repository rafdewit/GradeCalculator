-- Schools, classes, grades and who may access them.
-- Design: docs/plans/multi-school-react-supabase.md

create extension if not exists pgcrypto with schema extensions;

-- Tables ---------------------------------------------------------------------

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> '')
);

create table public.school_members (
  school_id uuid not null references public.schools on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('admin', 'teacher', 'staff')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  primary key (school_id, user_id)
);
create index on public.school_members (user_id);

create table public.school_invites (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  email text not null check (email = lower(btrim(email)) and email <> ''),
  role text not null check (role in ('admin', 'teacher', 'staff')),
  token_hash bytea not null unique,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index on public.school_invites (school_id, email) where accepted_at is null;

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  name text not null check (btrim(name) <> ''),
  archived_at timestamptz,
  unique (school_id, id)
);

-- school_id is repeated so the foreign keys guarantee that the class and the
-- member are in the same school, and that leaving a school removes class roles.
create table public.class_members (
  school_id uuid not null,
  class_id uuid not null,
  user_id uuid not null,
  role text not null check (role in ('owner', 'editor', 'grader', 'viewer')),
  primary key (class_id, user_id),
  foreign key (school_id, class_id) references public.classes (school_id, id) on delete cascade,
  foreign key (school_id, user_id) references public.school_members (school_id, user_id) on delete cascade
);
create index on public.class_members (school_id, user_id);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes on delete cascade,
  name text not null check (btrim(name) <> ''),
  unique (class_id, id)
);

-- The upper bounds also reject NaN, which Postgres sorts above Infinity.
create table public.grade_items (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes on delete cascade,
  parent_id uuid,
  kind text not null check (kind in ('period', 'group', 'test')),
  name text not null check (btrim(name) <> ''),
  weight numeric not null default 1 check (weight >= 0 and weight < 'Infinity'),
  total_score numeric check (total_score > 0 and total_score < 'Infinity'),
  position int not null default 0,
  unique (class_id, id),
  foreign key (class_id, parent_id) references public.grade_items (class_id, id) on delete cascade,
  check ((kind = 'period') = (parent_id is null)),
  check ((kind = 'test') = (total_score is not null))
);
create index on public.grade_items (class_id, parent_id);

create table public.grades (
  class_id uuid not null,
  student_id uuid not null,
  grade_item_id uuid not null,
  score numeric check (score >= 0 and score < 'Infinity'),
  primary key (student_id, grade_item_id),
  foreign key (class_id, student_id) references public.students (class_id, id) on delete cascade,
  foreign key (class_id, grade_item_id) references public.grade_items (class_id, id) on delete cascade
);
create index on public.grades (class_id, grade_item_id);

-- No foreign keys: entries must be writable while their subject is being deleted.
create table public.audit_log (
  id bigint generated always as identity primary key,
  school_id uuid not null,
  actor_id uuid,
  action text not null,
  details jsonb not null,
  at timestamptz not null default now()
);
create index on public.audit_log (school_id, at);

-- Permissions ----------------------------------------------------------------

create table private.role_permissions (
  scope text not null check (scope in ('school', 'class')),
  role text not null,
  permission text not null,
  primary key (scope, role, permission)
);
insert into private.role_permissions (scope, role, permission) values
  ('school', 'admin',  'class.read'),
  ('school', 'admin',  'class.manage'),
  ('school', 'admin',  'class_members.manage'),
  ('class',  'owner',  'class.read'),
  ('class',  'owner',  'class.manage'),
  ('class',  'owner',  'class_members.manage'),
  ('class',  'owner',  'structure.write'),
  ('class',  'owner',  'students.write'),
  ('class',  'owner',  'grades.write'),
  ('class',  'editor', 'class.read'),
  ('class',  'editor', 'structure.write'),
  ('class',  'editor', 'students.write'),
  ('class',  'editor', 'grades.write'),
  ('class',  'grader', 'class.read'),
  ('class',  'grader', 'grades.write'),
  ('class',  'viewer', 'class.read');

-- "security definer" lets the function read the membership tables without
-- triggering their own policies, which would otherwise recurse.
create function private.my_class_ids(wanted text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.id
  from public.school_members sm
  join public.classes c on c.school_id = sm.school_id
  left join public.class_members cm on cm.class_id = c.id and cm.user_id = sm.user_id
  where sm.user_id = (select auth.uid())
    and sm.status = 'active'
    and exists (
      select 1 from private.role_permissions rp
      where rp.permission = wanted
        and ((rp.scope = 'school' and rp.role = sm.role)
          or (rp.scope = 'class' and rp.role = cm.role))
    )
$$;

create function private.my_school_ids(wanted_roles text[]) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select school_id from public.school_members
  where user_id = (select auth.uid()) and status = 'active' and role = any (wanted_roles)
$$;

-- Locks the school first, so that admin actions in one school run one at a time
-- and the caller cannot lose the admin role between the check and the change.
create function private.require_admin(p_school_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.schools where id = p_school_id for no key update;
  if p_school_id is null
     or p_school_id not in (select private.my_school_ids(array['admin'])) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $$;

-- Rules that hold however a row is changed ------------------------------------

create function private.keep_one_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and old.status = 'active'
     and (tg_op = 'DELETE' or new.role <> 'admin' or new.status <> 'active') then
    perform 1 from public.schools where id = old.school_id for no key update;
    -- Not found means the whole school is being deleted.
    if found and not exists (
      select 1 from public.school_members
      where school_id = old.school_id and user_id <> old.user_id
        and role = 'admin' and status = 'active'
    ) then
      raise exception 'a school must keep at least one active admin' using errcode = '23514';
    end if;
  end if;
  return case tg_op when 'DELETE' then old else new end;
end $$;
create trigger keep_one_admin before update or delete on public.school_members
  for each row execute function private.keep_one_admin();

create function private.check_grade_tree() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- One structure change per class at a time, or two moves could form a loop.
  perform 1 from public.classes where id = new.class_id for no key update;

  if new.parent_id is not null then
    if exists (select 1 from public.grade_items where id = new.parent_id and kind = 'test') then
      raise exception 'a test cannot contain other items' using errcode = '23514';
    end if;
    if exists (
      with recursive ancestors (id, parent_id) as (
        select id, parent_id from public.grade_items where id = new.parent_id
        union
        select g.id, g.parent_id from public.grade_items g
        join ancestors a on g.id = a.parent_id
      )
      select 1 from ancestors where id = new.id
    ) or new.parent_id = new.id then
      raise exception 'an item cannot be moved inside itself' using errcode = '23514';
    end if;
  end if;

  if new.kind = 'test' and exists (select 1 from public.grade_items where parent_id = new.id) then
    raise exception 'a test cannot contain other items' using errcode = '23514';
  end if;
  if new.kind <> 'test' and exists (select 1 from public.grades where grade_item_id = new.id) then
    raise exception 'only tests can have scores' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger check_grade_tree before insert or update of parent_id, kind, class_id on public.grade_items
  for each row execute function private.check_grade_tree();

create function private.check_grade_target() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.grade_items where id = new.grade_item_id and kind <> 'test') then
    raise exception 'only tests can have scores' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger check_grade_target before insert or update of grade_item_id on public.grades
  for each row execute function private.check_grade_target();

-- Records who changed memberships, invites and classes.
create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  before jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) - 'token_hash' end;
  after  jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) - 'token_hash' end;
begin
  insert into public.audit_log (school_id, actor_id, action, details)
  values (
    (coalesce(after, before) ->> 'school_id')::uuid,
    auth.uid(),
    tg_table_name || '.' || lower(tg_op),
    jsonb_strip_nulls(jsonb_build_object('before', before, 'after', after))
  );
  return null;
end $$;
create trigger audit after insert or update or delete on public.school_members
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.school_invites
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.classes
  for each row execute function private.audit();
create trigger audit after insert or update or delete on public.class_members
  for each row execute function private.audit();

-- Actions --------------------------------------------------------------------

create function public.create_class(p_school_id uuid, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if p_school_id is null
     or p_school_id not in (select private.my_school_ids(array['admin', 'teacher'])) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.classes (school_id, name) values (p_school_id, p_name) returning id into new_id;
  insert into public.class_members (school_id, class_id, user_id, role)
    values (p_school_id, new_id, auth.uid(), 'owner');
  return new_id;
end $$;

-- Returns the token for the invite link. Only its hash is stored.
create function public.create_invite(p_school_id uuid, p_email text, p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  token text := encode(extensions.gen_random_bytes(32), 'hex');
  address text := lower(btrim(p_email));
begin
  perform private.require_admin(p_school_id);
  if exists (
    select 1 from public.school_members m join auth.users u on u.id = m.user_id
    where m.school_id = p_school_id and lower(u.email) = address
  ) then
    raise exception 'already a member' using errcode = '23505';
  end if;
  delete from public.school_invites
    where school_id = p_school_id and email = address and accepted_at is null;
  insert into public.school_invites (school_id, email, role, token_hash)
    values (p_school_id, address, p_role, sha256(convert_to(token, 'UTF8')));
  return token;
end $$;

create function public.revoke_invite(p_invite_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin(
    (select school_id from public.school_invites where id = p_invite_id));
  delete from public.school_invites where id = p_invite_id and accepted_at is null;
end $$;

create function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare invite public.school_invites;
begin
  select * into invite from public.school_invites
    where token_hash = sha256(convert_to(p_token, 'UTF8'))
    for update;
  -- One message for every failure, so a token reveals nothing to the wrong person.
  if invite.id is null or invite.accepted_at is not null or invite.expires_at <= now()
     or not exists (
       select 1 from auth.users
       where id = auth.uid() and email_confirmed_at is not null and lower(email) = invite.email
     ) then
    raise exception 'this invite is not valid' using errcode = '42501';
  end if;
  -- An existing member keeps their role and status.
  insert into public.school_members (school_id, user_id, role)
    values (invite.school_id, auth.uid(), invite.role)
    on conflict do nothing;
  if not found then
    raise exception 'already a member' using errcode = '23505';
  end if;
  update public.school_invites set accepted_at = now() where id = invite.id;
  return invite.school_id;
end $$;

create function public.set_member(p_school_id uuid, p_user_id uuid, p_role text, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin(p_school_id);
  update public.school_members set role = p_role, status = p_status
    where school_id = p_school_id and user_id = p_user_id;
  if not found then
    raise exception 'not a member' using errcode = 'P0002';
  end if;
end $$;

create function public.remove_member(p_school_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin(p_school_id);
  delete from public.school_invites
    where school_id = p_school_id and accepted_at is null
      and email = (select lower(email) from auth.users where id = p_user_id);
  delete from public.school_members where school_id = p_school_id and user_id = p_user_id;
  if not found then
    raise exception 'not a member' using errcode = 'P0002';
  end if;
end $$;

-- Moves an item to a parent and a zero-based position, and renumbers its new siblings.
create function public.move_grade_item(p_item_id uuid, p_parent_id uuid, p_position int)
returns void language plpgsql security definer set search_path = '' as $$
declare item_class uuid;
begin
  select class_id into item_class from public.grade_items where id = p_item_id;
  if item_class is null
     or item_class not in (select private.my_class_ids('structure.write')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform 1 from public.classes where id = item_class for no key update;
  update public.grade_items set parent_id = p_parent_id where id = p_item_id;

  with others as (
    select id, row_number() over (order by position, name, id) - 1 as n
    from public.grade_items
    where class_id = item_class and parent_id is not distinct from p_parent_id and id <> p_item_id
  ), target as (
    select greatest(0, least(p_position, (select count(*) from others)))::int as n
  )
  update public.grade_items g
  set position = case when g.id = p_item_id then target.n
                      when others.n >= target.n then others.n + 1
                      else others.n end
  from target, public.grade_items s
  left join others on others.id = s.id
  where g.id = s.id and (s.id = p_item_id or others.id is not null);
end $$;

-- Row-level security ----------------------------------------------------------

alter table public.schools enable row level security;
alter table public.school_members enable row level security;
alter table public.school_invites enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.students enable row level security;
alter table public.grade_items enable row level security;
alter table public.grades enable row level security;
alter table public.audit_log enable row level security;

create policy read on public.schools for select to authenticated
  using (id in (select private.my_school_ids(array['admin', 'teacher', 'staff'])));
create policy read on public.school_members for select to authenticated
  using (school_id in (select private.my_school_ids(array['admin', 'teacher', 'staff'])));
create policy read on public.school_invites for select to authenticated
  using (school_id in (select private.my_school_ids(array['admin'])));
create policy read on public.audit_log for select to authenticated
  using (school_id in (select private.my_school_ids(array['admin'])));

create policy read on public.classes for select to authenticated
  using (id in (select private.my_class_ids('class.read')));
create policy edit on public.classes for update to authenticated
  using (id in (select private.my_class_ids('class.manage')));
-- Archive first; deleting for good is a second step.
create policy remove on public.classes for delete to authenticated
  using (archived_at is not null and id in (select private.my_class_ids('class.manage')));

create policy read on public.class_members for select to authenticated
  using (class_id in (select private.my_class_ids('class.read')));
create policy write on public.class_members for all to authenticated
  using (class_id in (select private.my_class_ids('class_members.manage')));

create policy read on public.students for select to authenticated
  using (class_id in (select private.my_class_ids('class.read')));
create policy write on public.students for all to authenticated
  using (class_id in (select private.my_class_ids('students.write')));

create policy read on public.grade_items for select to authenticated
  using (class_id in (select private.my_class_ids('class.read')));
create policy write on public.grade_items for all to authenticated
  using (class_id in (select private.my_class_ids('structure.write')));

create policy read on public.grades for select to authenticated
  using (class_id in (select private.my_class_ids('class.read')));
create policy write on public.grades for all to authenticated
  using (class_id in (select private.my_class_ids('grades.write')));

-- Grants. The foundation migration closes everything; open only what is needed.
grant usage on schema private to authenticated;
grant execute on function private.my_class_ids(text), private.my_school_ids(text[]) to authenticated;

grant select on public.schools, public.school_members, public.classes, public.class_members,
  public.students, public.grade_items, public.grades, public.audit_log to authenticated;
grant select (id, school_id, email, role, expires_at, accepted_at, created_at)
  on public.school_invites to authenticated;  -- never token_hash

grant update (name, archived_at), delete on public.classes to authenticated;  -- never school_id
grant insert, update (role), delete on public.class_members to authenticated;
grant insert, update (name), delete on public.students to authenticated;
-- parent_id changes through move_grade_item; kind never changes.
grant insert, update (name, weight, total_score, position), delete on public.grade_items to authenticated;
-- All columns, because an upsert updates every column it sends.
grant insert, update, delete on public.grades to authenticated;

grant execute on function
  public.create_class(uuid, text),
  public.create_invite(uuid, text, text),
  public.revoke_invite(uuid),
  public.accept_invite(text),
  public.set_member(uuid, uuid, text, text),
  public.remove_member(uuid, uuid),
  public.move_grade_item(uuid, uuid, int)
  to authenticated;
