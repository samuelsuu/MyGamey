-- =============================================================================
-- Harvest of LC – Games Arena
-- Migration 4: Storage bucket for question images + scheduled maintenance.
-- Both blocks are guarded so the migration is a no-op where a feature is unavailable.
-- =============================================================================

-- Question images: public read (shown to players), staff-only write, 5 MB, images only.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('question-images', 'question-images', true, 5242880,
            array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
    on conflict (id) do nothing;

    execute $p$
      create policy "question images: public read" on storage.objects for select
        using (bucket_id = 'question-images')
    $p$;
    execute $p$
      create policy "question images: staff upload" on storage.objects for insert to authenticated
        with check (bucket_id = 'question-images' and public.is_staff())
    $p$;
    execute $p$
      create policy "question images: staff update" on storage.objects for update to authenticated
        using (bucket_id = 'question-images' and public.is_staff())
    $p$;
    execute $p$
      create policy "question images: staff delete" on storage.objects for delete to authenticated
        using (bucket_id = 'question-images' and public.is_staff())
    $p$;
  end if;
end;
$$;

-- Every 10 minutes: expire abandoned sessions and prune rate-limit/log tables.
-- If pg_cron is not enabled, schedule the `session-cleanup` Edge Function instead.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('harvest-session-cleanup', '*/10 * * * *', 'select public.cleanup_stale_sessions()');
  end if;
exception when others then
  raise notice 'pg_cron scheduling skipped: %', sqlerrm;
end;
$$;
