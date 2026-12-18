-- Founder Admin = real logins only (Oliver, Dec 18: "Admin will use the real one").
-- Removes the DEMO test-phone admin (555-010-0009) from platform_admins.
-- Lotus Demo Nails and its staff test logins (0001-0008) are NOT touched:
-- the demo salon stays on live for good.
-- On the test project no row matches ("Test Admin" is kept for e2e + previews).
delete from public.platform_admins
where note like 'Demo admin%';
