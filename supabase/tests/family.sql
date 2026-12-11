-- Family accounts: only the owner can list members or set their PINs, only
-- for members, and nobody can read the tables. Rolled back; prints "FAMILY OK".
begin;
do $$
declare b uuid := (select user_id from public.family_members order by sort_order limit 1);
o uuid := (select user_id from public.app_owner);
ok boolean;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if (select count(*) from public.family_list()) <> 0 then raise exception 'a member sees the family list'; end if;
  begin perform public.set_family_pin(b, repeat('a', 64)); raise exception 'a member could set a PIN';
  exception when insufficient_privilege then null; end;
  begin perform * from public.family_members; raise exception 'family_members is readable';
  exception when insufficient_privilege then null; end;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', o, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if (select count(*) from public.family_list()) = 0 then raise exception 'the owner cannot list members'; end if;
  begin perform public.set_family_pin(o, repeat('a', 64)); raise exception 'the owner changed a non-member';
  exception when insufficient_privilege then null; end;
  perform public.set_family_pin(b, repeat('a', 64));
  reset role;
  select encrypted_password = extensions.crypt(repeat('a', 64), encrypted_password) into ok from auth.users where id = b;
  if not ok then raise exception 'the PIN password was not set'; end if;
end $$;
select 'FAMILY OK' as result;
rollback;
