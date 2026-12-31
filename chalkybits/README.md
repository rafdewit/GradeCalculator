# Chalkybits

Multi-school grade software on React and Supabase. The design and phases are in
[the plan](../docs/plans/multi-school-react-supabase.md). Phase 1 (project, login, CI) is in place:
you can create an account and sign in. There are no schools or classes yet.

## Run it locally

Needs Node 22.12 or newer, and Docker.

```sh
npm install
npm run db:start            # local Supabase, applies supabase/migrations
cp .env.example .env.local  # fill in the publishable key that `npx supabase status` prints
npm run dev                 # http://localhost:5173
```

New accounts must confirm their email address. Locally no mail is sent: open
http://127.0.0.1:54324 to read it.

## Checks

```sh
npm run lint
npm test
npm run build
npx supabase test db   # database tests, needs `npm run db:start`
```

## Google and Microsoft login

1. Create an OAuth client at Google or Microsoft Entra. Its redirect URI is
   `<supabase url>/auth/v1/callback`.
2. Hosted: enter the client ID and secret under Authentication in the Supabase dashboard.
   Local: export the variables named in `supabase/config.jsonc` and set `enabled` to `true`.
3. List the providers in `VITE_AUTH_PROVIDERS`, for example `google,azure`.

For Microsoft, also
[configure the `xms_edov` claim](https://supabase.com/docs/guides/auth/social-login/auth-azure)
so that unverified email addresses are recognised.

## Setting up a hosted project

`supabase/config.jsonc` only configures the local stack. In the dashboard of a hosted project, also
require email confirmation, set the minimum password length to 10, and add the app's URL to the
allowed redirect URLs.
