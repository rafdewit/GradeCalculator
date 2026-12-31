# Plan: Chalkybits, multi-school software on React + Supabase

Status: **phases 1 (foundation), 2 (permissions) and 3 (schools and people) are built** in `chalkybits/`; later phases are still a proposal. The SQL sketch below is superseded by `chalkybits/supabase/migrations/`

## Goal

Replace the Electron/Angular Grade Calculator with **Chalkybits**, a React web app that several schools can use. A person can belong to more than one school, with a different role in each, and gets access to individual classes within a school.

"Class" keeps its current meaning: one group of students in **one course**. Math 1A and History 1A are two classes, so per-class permissions are also per-course permissions.

## Permission model

There are two levels, and no more: **school** and **class**.

```
User ── school role ──> School            admin | teacher | staff
  └──── class role ───> Class             owner | editor | grader | viewer
                          └─ students, periods, groups, tests, grades
                             (always inherit from the class)
```

Rules:

1. **No school membership, no access.** A class role only counts while the person is an active member of that class's school.
2. **Roles add up.** A person can do anything that either their school role or their class role allows. There are no "deny" rules.
3. **Nothing below the class has its own permissions.** Periods, tests and students follow the class. This keeps "who can see this grade?" answerable in one step.
4. **Roles are fixed.** Schools can't define their own. Code checks *permissions* (`grades.write`), never role names, so custom roles can be added later without a rewrite.

### School roles

| Permission | admin | teacher | staff |
|---|:-:|:-:|:-:|
| Change school settings, invite and remove members, set school roles | ✅ | | |
| Create a class (and become its owner) | ✅ | ✅ | |
| Open **every** class in the school, including grades | ✅ | | |
| Rename, archive or delete any class; manage who has access to it | ✅ | | |
| Open a class they were given a class role in | ✅ | ✅ | ✅ |

`staff` is for assistants and substitutes: no access until someone adds them to a class.

### Class roles

| Permission | owner | editor | grader | viewer |
|---|:-:|:-:|:-:|:-:|
| `class.read`: see students, structure and grades | ✅ | ✅ | ✅ | ✅ |
| `grades.write`: enter and change scores | ✅ | ✅ | ✅ | |
| `students.write`: add, rename, remove students | ✅ | ✅ | | |
| `structure.write`: periods, groups, tests, weights | ✅ | ✅ | | |
| `class.manage`: rename, archive, delete the class | ✅ | | | |
| `class_members.manage`: give others access | ✅ | | | |

An admin can see grades but not change them. They can give themselves a class role if they need to, and that is recorded in the audit log.

### Examples

| Person | Roles | Result |
|---|---|---|
| Kim | teacher at School A, admin at School B | Only their own classes at A; everything at B |
| Sam | staff at A, grader in Math 1A | Can enter scores in Math 1A and sees nothing else |
| Alex | teacher at A, viewer in Math 1A | Reads Math 1A, and can still create their own classes |
| Robin | removed from A | Loses every class at A immediately |

## Data model

```
schools ─┬─ school_members (user, role, status)
         ├─ school_invites (email, role, token hash, expiry)
         └─ classes ─┬─ class_members (user, role)
                     ├─ students
                     ├─ grade_items (tree: period > group > test)
                     └─ grades (student × test)
audit_log (school, who, what, when)
```

- **Tables, not one JSON document per class.** With several teachers in one class, saving a whole document would let one person silently overwrite another's scores. Separate rows also let the database allow score changes while refusing structure changes.
- **`grade_items` is one tree table.** It replaces `GradePeriod`, `MultiGradeConfiguration` and `SingleGradeConfiguration`. Moving an item means changing its `parent_id` and position.
- **Students belong to one class**, as today. A school-wide student list is a possible later step.

## How access is enforced

React talks to Supabase directly, so the **database** enforces access with row-level security (RLS). Hiding a button in React is only for convenience.

- One function, `private.my_class_ids(permission)`, returns the classes where the current user has that permission. Every class-level policy uses it.
- Roles are looked up in tables on each request, **not** stored in the login token. A token can be out of date until it refreshes, which would leave a removed member with access.
- Sensitive actions go through database functions that check permissions themselves: create a class, accept an invite, change a school role, remove a member, move a grade item.
- The browser only ever gets the publishable key. The secret key is never in the React app or in this repo.

<details>
<summary>Core SQL sketch</summary>

Tried out in a throwaway Postgres (PGlite) with a stand-in for Supabase's `auth.uid()`. It is a starting point, not the final migration.

```sql
create schema private;

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null
);

create table public.school_members (
  school_id uuid not null references public.schools on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('admin', 'teacher', 'staff')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  primary key (school_id, user_id)
);
create index on public.school_members (user_id);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools on delete cascade,
  name text not null,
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
  name text not null,
  unique (class_id, id)
);

create table public.grade_items (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes on delete cascade,
  parent_id uuid,
  kind text not null check (kind in ('period', 'group', 'test')),
  name text not null,
  weight numeric not null default 1 check (weight >= 0),
  total_score numeric check (total_score > 0),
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
  score numeric,
  primary key (student_id, grade_item_id),
  foreign key (class_id, student_id) references public.students (class_id, id) on delete cascade,
  foreign key (class_id, grade_item_id) references public.grade_items (class_id, id) on delete cascade
);
create index on public.grades (class_id, grade_item_id);

-- Which role grants which class permission.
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

-- Creating a class also makes the creator its owner, in one transaction.
create function public.create_class(p_school_id uuid, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if p_school_id is null or p_school_id not in (select private.my_school_ids(array['admin', 'teacher'])) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.classes (school_id, name) values (p_school_id, p_name) returning id into new_id;
  insert into public.class_members (school_id, class_id, user_id, role)
    values (p_school_id, new_id, auth.uid(), 'owner');
  return new_id;
end $$;

alter table public.schools enable row level security;
alter table public.school_members enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.students enable row level security;
alter table public.grade_items enable row level security;
alter table public.grades enable row level security;

create policy read on public.schools for select to authenticated
  using (id in (select private.my_school_ids(array['admin', 'teacher', 'staff'])));

-- School membership is read-only here; changes go through checked functions.
create policy read on public.school_members for select to authenticated
  using (school_id in (select private.my_school_ids(array['admin', 'teacher', 'staff'])));

create policy read on public.classes for select to authenticated
  using (id in (select private.my_class_ids('class.read')));
create policy edit on public.classes for update to authenticated
  using (id in (select private.my_class_ids('class.manage')));
create policy remove on public.classes for delete to authenticated
  using (id in (select private.my_class_ids('class.manage')));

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

-- Start from no access, then grant only what is needed.
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all functions in schema public, private from public, anon, authenticated;
grant usage on schema public, private to authenticated;
grant select on all tables in schema public to authenticated;
grant update (name, archived_at), delete on public.classes to authenticated;  -- never school_id
grant insert, update, delete on public.class_members, public.students,
  public.grade_items, public.grades to authenticated;
grant execute on function public.create_class(uuid, text) to authenticated;
grant execute on function private.my_class_ids(text), private.my_school_ids(text[]) to authenticated;
```

Still to add in the real migration: invites, member-management and move functions, the audit log, and triggers for the remaining tree rules (only tests can have scores, tests can't have children, no loops).

</details>

### Cases to get right

- **Last admin:** a school must always keep one active admin, even if two admins step down at the same moment.
- **Owner leaves:** the class stays, and a school admin assigns a new owner.
- **Raising your own role:** class owners can only add people who are already in the school. Only admins change school roles.
- **Invites:** single use, expire, and only work for the invited, verified email address. Only a hash of the token is stored.
- **Deleting:** archive first. Permanent deletion is a separate, confirmed step.

## Architecture

| Part | Choice |
|---|---|
| Interface | React, TypeScript, Vite, MUI |
| Routing and data | React Router, TanStack Query |
| Login, database | Supabase, in a region that suits the schools (EU for EU schools) |
| Hosting | Cloudflare, static files |
| Checks | Vitest for calculations, pgTAP for permissions, Playwright for main flows |

Routes include the school, for example `/s/:schoolId/classes/:classId`, with a school switcher in the header. A bookmarked link therefore always opens the right school.

The grade calculations in `src/services/stores/grade.converter.ts` move over almost unchanged, with tests added first.

## Phases

Each phase is its own PR.

1. **Foundation:** React project in a new folder, Supabase migrations, login, CI.
2. **Permissions:** the schema and policies above, plus tests for every role against every table, using two schools. No real data goes in before these pass.
3. **Schools and people:** school switcher, members page, invites, class access dialog.
4. **Grading:** students, periods/groups/tests, score table, copy and move, score scaling and
   rounding, and class folders (each teacher arranges their own). Creating, renaming and archiving
   classes already came with phase 3.
5. **Import and export:** read the existing JSON files (`Class-*.json` and backups). IDs are regenerated so a file can be imported twice. The import buttons in the current app only log the file, so this is new work.
6. **Launch:** audit log screen, backups, extra login security for admins, privacy checks.
7. **Clean-up:** remove the Electron/Angular and .NET apps once the new one covers everything.

Not included: logins for students or parents, custom roles, permissions per period or per test, a school-wide student list, billing.

## Before real schools use it

- **Plan:** the free Supabase plan [pauses inactive projects and has no automatic backups](https://supabase.com/pricing). It is fine for building this, but real schools need a paid plan.
- **Privacy:** names with grades of (mostly) minors are personal data. Each school will likely need a data processing agreement, plus agreed rules for how long data is kept and how it is deleted.
- **Email:** invites and password resets need an email provider. For the first version, admins can copy an invite link and send it themselves.
- **Live updates:** left out of the first version; data refreshes when a window regains focus. If added later, note that Supabase [can't apply RLS to delete events](https://supabase.com/docs/guides/realtime/postgres-changes).

## Decided since

- Archived classes are read-only.
- The audit log records score changes, not only access changes.

## Decisions needed

| # | Question | Proposed default |
|---|---|---|
| 1 | Can school admins see all grades? | Yes, read-only |
| 2 | Can every teacher create classes? | Yes |
| 3 | Who creates a new school? | Only us, by hand, to start with |
| 4 | How do people log in? | Google and Microsoft accounts, plus email |
| 5 | Can everyone in a school see its member list? | Yes, so owners can pick colleagues |
| 6 | Is a layer between school and class needed (department, year)? | No; add later if schools ask |

Questions 1 and 6 affect the schema most, so they should be settled before phase 2.

## References

- [Supabase: row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase: role-based access control](https://supabase.com/docs/guides/api/custom-claims-and-role-based-access-control-rbac)
