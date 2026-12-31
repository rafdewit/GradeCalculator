// Every call to the database. What a person may do is enforced there, not here.
import { supabase } from './supabase';

export type SchoolRole = 'admin' | 'teacher' | 'staff';
export type ClassRole = 'owner' | 'editor' | 'grader' | 'viewer';
export type MemberStatus = 'active' | 'suspended';

export const schoolRoles: SchoolRole[] = ['admin', 'teacher', 'staff'];
export const classRoles: ClassRole[] = ['owner', 'editor', 'grader', 'viewer'];

function unwrap<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
}

/** Writes that row-level security filters out succeed without touching anything. */
function expectChange(result: { data: unknown[] | null; error: { message: string } | null }) {
  if (unwrap(result).length === 0) throw new Error('You are not allowed to do that.');
}

export async function mySchools(userId: string) {
  const rows = unwrap(
    await supabase.from('school_members').select('role, schools(id, name)').eq('user_id', userId),
  );
  return rows
    .map((row) => ({ ...row.schools, role: row.role as SchoolRole }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function listClasses(schoolId: string, userId: string) {
  const rows = unwrap(
    await supabase
      .from('classes')
      .select('id, name, archived_at, class_members(user_id, role)')
      .eq('school_id', schoolId)
      .order('name'),
  );
  return rows.map(({ class_members, ...row }) => ({
    ...row,
    myRole: class_members.find((m) => m.user_id === userId)?.role as ClassRole | undefined,
  }));
}

export async function createClass(schoolId: string, name: string) {
  unwrap(await supabase.rpc('create_class', { p_school_id: schoolId, p_name: name }));
}

export async function updateClass(id: string, change: { name?: string; archived_at?: string | null }) {
  expectChange(await supabase.from('classes').update(change).eq('id', id).select('id'));
}

export async function deleteClass(id: string) {
  expectChange(await supabase.from('classes').delete().eq('id', id).select('id'));
}

export async function listClassMembers(classId: string) {
  const rows = unwrap(
    await supabase.from('class_members').select('user_id, role').eq('class_id', classId),
  );
  return rows.map((row) => ({ userId: row.user_id, role: row.role as ClassRole }));
}

export async function addClassMember(schoolId: string, classId: string, userId: string, role: ClassRole) {
  unwrap(
    await supabase
      .from('class_members')
      .insert({ school_id: schoolId, class_id: classId, user_id: userId, role }),
  );
}

export async function setClassRole(classId: string, userId: string, role: ClassRole) {
  expectChange(
    await supabase
      .from('class_members')
      .update({ role })
      .eq('class_id', classId)
      .eq('user_id', userId)
      .select('user_id'),
  );
}

export async function removeClassMember(classId: string, userId: string) {
  expectChange(
    await supabase
      .from('class_members')
      .delete()
      .eq('class_id', classId)
      .eq('user_id', userId)
      .select('user_id'),
  );
}

export async function listMembers(schoolId: string) {
  const rows = unwrap(await supabase.rpc('list_members', { p_school_id: schoolId }));
  return rows.map((row) => ({
    userId: row.user_id,
    email: row.email,
    role: row.role as SchoolRole,
    status: row.status as MemberStatus,
  }));
}

export async function setMember(schoolId: string, userId: string, role: SchoolRole, status: MemberStatus) {
  unwrap(
    await supabase.rpc('set_member', {
      p_school_id: schoolId,
      p_user_id: userId,
      p_role: role,
      p_status: status,
    }),
  );
}

export async function removeMember(schoolId: string, userId: string) {
  unwrap(await supabase.rpc('remove_member', { p_school_id: schoolId, p_user_id: userId }));
}

export async function listInvites(schoolId: string) {
  return unwrap(
    await supabase
      .from('school_invites')
      .select('id, email, role, expires_at')
      .eq('school_id', schoolId)
      .is('accepted_at', null)
      .order('email'),
  );
}

export async function createInvite(schoolId: string, email: string, role: SchoolRole) {
  return unwrap(
    await supabase.rpc('create_invite', { p_school_id: schoolId, p_email: email, p_role: role }),
  );
}

export async function revokeInvite(id: string) {
  unwrap(await supabase.rpc('revoke_invite', { p_invite_id: id }));
}

export async function acceptInvite(token: string) {
  return unwrap(await supabase.rpc('accept_invite', { p_token: token }));
}
