-- Check-in alerts arrive at once (Dec 17, Oliver: "after a client checked in, the tech waited a few seconds").
-- Before: phones asked my_alerts() every 15 s. Now the salon's live bell (20270217000001_live_ping) also rings when a
-- staff_alerts row is made (check-in) or marked seen (Got it), so the tech's phone pulls its alert right away and the
-- desk's "Kim was told · seen" updates right away. The bell still carries only the table name.
drop trigger if exists live_ping on public.staff_alerts;
create trigger live_ping after insert or update on public.staff_alerts for each row execute function public._live_ping();
