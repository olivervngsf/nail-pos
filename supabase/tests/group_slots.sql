-- Group booking: one different tech per guest. A time where only one tech is free never fits two guests; a guest who
-- asked for Kim gets Kim even when "Me: anyone" comes first; the longest "anyone" visit picks first; anon can call
-- book_slots_group, nobody can call _group_pick directly. Rolls back.
begin;
do $$
declare a uuid := '11111111-1111-1111-1111-111111111111'; b uuid := '22222222-2222-2222-2222-222222222222'; r uuid[];
begin
  if public._group_pick(jsonb_build_array(jsonb_build_object('600', jsonb_build_array(a)), jsonb_build_object('600', jsonb_build_array(a))),
       array[null, null]::uuid[], array[45, 45], 600) is not null then raise exception 'one tech fitted two guests'; end if;
  r := public._group_pick(jsonb_build_array(jsonb_build_object('600', jsonb_build_array(a, b)), jsonb_build_object('600', jsonb_build_array(a))),
       array[null, a]::uuid[], array[45, 45], 600);
  if r is distinct from array[b, a] then raise exception 'named tech not kept: %', r; end if;
  r := public._group_pick(jsonb_build_array(jsonb_build_object('600', jsonb_build_array(a, b)), jsonb_build_object('600', jsonb_build_array(b))),
       array[null, null]::uuid[], array[45, 90], 600);
  if r is distinct from array[a, b] then raise exception 'longest visit not first: %', r; end if;
  if public._group_pick(jsonb_build_array(jsonb_build_object('600', jsonb_build_array(a))), array[null]::uuid[], array[45], 615) is not null then
    raise exception 'a time nobody is free at fitted'; end if;
  if not has_function_privilege('anon', 'public.book_slots_group(text, date, jsonb)', 'execute') then raise exception 'anon cannot read group times'; end if;
  if has_function_privilege('anon', 'public._group_pick(jsonb, uuid[], int[], int)', 'execute') then raise exception 'anon can call _group_pick'; end if;
  if public.book_slots_group('no-such-salon', current_date, '[{"minutes":45}]') <> '[]'::jsonb then raise exception 'unknown salon gave times'; end if;
  raise notice 'OK group_slots';
end $$;
rollback;
