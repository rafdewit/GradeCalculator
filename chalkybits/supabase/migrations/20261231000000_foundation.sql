-- Functions and tables that the API must never expose live in "private".
create schema private;
revoke all on schema private from public;

-- Start from no access: every migration grants exactly what it needs.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
