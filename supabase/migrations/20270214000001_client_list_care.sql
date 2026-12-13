-- Clients table (design "Twenty CRM ideas" frame A, Dec 13): each client_list row also carries the care note text
-- ('care_note') so the table shows it and staff can change it right in the row (still saved through client_set_care).
-- Any staff member already sees the care note on the client profile, so nothing new is shown to anyone.
-- Rewritten from the current text so nothing else changes; fails loudly if the text moved.
do $mig$
declare d text; n text;
begin
  select pg_get_functiondef('public.client_list(uuid, text, text)'::regprocedure) into d;
  n := replace(d, $s$'care', care <> ''$s$, $s$'care', care <> '', 'care_note', care$s$);
  if n = d then raise exception 'client_list: care line not found'; end if;
  execute n;
end $mig$;
