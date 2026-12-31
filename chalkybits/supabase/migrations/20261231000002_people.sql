-- Archived classes are read-only. They can still be renamed, restored, deleted
-- and have their access changed.
create or replace function private.my_class_ids(wanted text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.id
  from public.school_members sm
  join public.classes c on c.school_id = sm.school_id
  left join public.class_members cm on cm.class_id = c.id and cm.user_id = sm.user_id
  where sm.user_id = (select auth.uid())
    and sm.status = 'active'
    and (c.archived_at is null
         or wanted not in ('structure.write', 'students.write', 'grades.write'))
    and exists (
      select 1 from private.role_permissions rp
      where rp.permission = wanted
        and ((rp.scope = 'school' and rp.role = sm.role)
          or (rp.scope = 'class' and rp.role = cm.role))
    )
$$;

-- Records score changes, so that a disputed grade can be traced.
create function private.audit_grade() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  row_data public.grades := case tg_op when 'DELETE' then old else new end;
  school uuid;
begin
  if tg_op = 'UPDATE' and new is not distinct from old then
    return null;
  end if;
  select school_id into school from public.classes where id = row_data.class_id;
  -- No class means it is being deleted as a whole, which is recorded itself.
  if school is not null then
    insert into public.audit_log (school_id, actor_id, action, details)
    values (school, auth.uid(), 'grades.' || lower(tg_op), jsonb_strip_nulls(jsonb_build_object(
      'before', case when tg_op <> 'INSERT' then to_jsonb(old) end,
      'after',  case when tg_op <> 'DELETE' then to_jsonb(new) end)));
  end if;
  return null;
end $$;
create trigger audit after insert or update or delete on public.grades
  for each row execute function private.audit_grade();

-- Names the members of a school. auth.users itself stays closed.
create function public.list_members(p_school_id uuid)
returns table (user_id uuid, email text, role text, status text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, u.email::text, m.role, m.status
  from public.school_members m join auth.users u on u.id = m.user_id
  where m.school_id = p_school_id
    and p_school_id in (select private.my_school_ids(array['admin', 'teacher', 'staff']))
  order by u.email
$$;
grant execute on function public.list_members(uuid) to authenticated;
