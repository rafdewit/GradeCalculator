import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';

const db = process.env.DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const mail = 'http://127.0.0.1:54324/api/v1';
const sql = (query: string) => execFileSync('psql', [db, '-v', 'ON_ERROR_STOP=1', '-qtAc', query]).toString().trim();

const run = Date.now();
const password = 'correct horse battery';
const kim = `kim${run}@example.com`;
const sam = `sam${run}@example.com`;
const school = `School ${run}`;

/** The link in the newest mail to this address. */
async function mailedLink(to: string, subject: RegExp) {
  let id = '';
  await expect
    .poll(async () => {
      const { messages } = await (await fetch(`${mail}/messages`)).json();
      id = messages.find((m: { To: { Address: string }[]; Subject: string }) =>
        m.To[0].Address === to && subject.test(m.Subject))?.ID ?? '';
      return id;
    })
    .not.toBe('');
  const { Text } = await (await fetch(`${mail}/message/${id}`)).json();
  return Text.match(/https?:\/\/[^\s)]+verify[^\s)]+/)![0] as string;
}

async function signUp(page: Page, email: string) {
  await page.getByRole('button', { name: /create an account/i }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(/check your email/i)).toBeVisible();
  await page.goto(await mailedLink(email, /confirm/i));
}

const pick = async (page: Page, label: string | RegExp, option: string) => {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option }).click();
};

test.afterAll(() => {
  sql(`delete from public.audit_log where school_id in (select id from public.schools where name = '${school}');
       delete from public.schools where name = '${school}';
       delete from auth.users where email in ('${kim}', '${sam}');`);
});

test('an admin invites a colleague and gives them a class', async ({ browser }) => {
  const admin = await (await browser.newContext()).newPage();
  const staff = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  for (const page of [admin, staff]) page.on('pageerror', (error) => errors.push(error.message));

  await admin.goto('/');
  await signUp(admin, kim);
  await expect(admin.getByText('No schools yet')).toBeVisible();

  // Schools are created by hand.
  sql(`with s as (insert into public.schools (name) values ('${school}') returning id)
       insert into public.school_members (school_id, user_id, role)
       select s.id, u.id, 'admin' from s, auth.users u where u.email = '${kim}'`);
  await admin.reload();
  await admin.getByLabel('New class name').fill('Math 1A');
  await admin.getByRole('button', { name: 'Create class' }).click();
  await expect(admin.getByText('Math 1A')).toBeVisible();

  await admin.getByRole('link', { name: 'members' }).click();
  await admin.getByLabel('Email to invite').fill(sam);
  await pick(admin, 'Invite as', 'staff');
  await admin.getByRole('button', { name: 'Create invite link' }).click();
  const link = await admin.getByLabel('Invite link').inputValue();

  // The colleague has no account yet.
  await staff.goto(link);
  await staff.getByRole('link', { name: 'Continue' }).click();
  await signUp(staff, sam);
  await staff.getByRole('button', { name: 'Join school' }).click();
  await expect(staff.getByText('No classes yet.')).toBeVisible();

  await admin.getByRole('link', { name: 'classes' }).click();
  await admin.getByRole('button', { name: 'Access' }).click();
  await pick(admin, 'Add person', sam);
  await pick(admin, 'New role', 'grader');
  await admin.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(admin.getByRole('combobox', { name: `Role of ${sam}` })).toBeVisible();
  await admin.getByRole('button', { name: 'Close' }).click();
  await staff.reload();
  await expect(staff.getByText('grader')).toBeVisible();

  await admin.getByRole('button', { name: 'Archive' }).click();
  await expect(admin.getByText(/archived, read-only/)).toBeVisible();

  // The only admin cannot step down.
  await admin.getByRole('link', { name: 'members' }).click();
  await pick(admin, `Role of ${kim}`, 'teacher');
  await expect(admin.getByText('a school must keep at least one active admin')).toBeVisible();

  // Removing takes effect on the colleague's next request.
  await admin.getByRole('listitem').filter({ hasText: sam }).getByRole('button', { name: 'Remove' }).click();
  await admin.getByRole('button', { name: 'Remove from school' }).click();
  await expect(admin.getByRole('listitem').filter({ hasText: sam })).toHaveCount(0);
  await staff.reload();
  await expect(staff.getByText(/do not have access/i)).toBeVisible();

  await staff.getByRole('button', { name: 'Sign out' }).click();
  await staff.getByLabel('Email').fill(sam);
  await staff.getByRole('button', { name: /forgot your password/i }).click();
  await expect(staff.getByText(/we sent it a link/i)).toBeVisible();
  await staff.goto(await mailedLink(sam, /reset/i));
  await staff.getByLabel('New password').fill('a brand new passphrase');
  await staff.getByRole('button', { name: 'Save password' }).click();
  await expect(staff.getByText('Your password has been changed.')).toBeVisible();

  expect(errors).toEqual([]);
});
