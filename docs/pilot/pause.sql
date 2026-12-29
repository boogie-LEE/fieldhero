-- Pause the new features without deleting audit data. Restore the previous pilot web build too.
revoke execute on function public.pilot_desk(jsonb,text) from public,anon,authenticated;
revoke execute on function fh_ops.run(jsonb,text) from public,anon,authenticated;
