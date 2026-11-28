-- The Data API's pre-request hook refuses every request, for every role.
set role authenticated;
do $$
begin
  perform public.refuse_data_api();
  raise exception 'refuse_data_api() let a request through';
exception when insufficient_privilege then
  null;
end;
$$;
reset role;
