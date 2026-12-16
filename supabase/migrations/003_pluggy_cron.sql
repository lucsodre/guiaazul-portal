-- ================================================================
-- Pluggy Sync — agendamento via pg_cron (2x/dia) + pg_net
--
-- Substitui o cron do GitHub Actions, que o GitHub desabilita
-- automaticamente após 60 dias sem atividade no repositório.
--
-- PRÉ-REQUISITOS (rodar UMA vez no SQL Editor, ANTES desta migration).
-- Os valores NÃO ficam versionados no repositório:
--
--   select vault.create_secret(
--     '<SERVICE_ROLE_KEY>',
--     'pluggy_service_role_key',
--     'Gateway da Edge Function sync-pluggy'
--   );
--
--   select vault.create_secret(
--     '<CRON_SECRET>',
--     'pluggy_cron_secret',
--     'Header X-Cron-Secret exigido pela function sync-pluggy'
--   );
--
-- Conferir:
--   select name from vault.secrets where name like 'pluggy_%';
--
-- Grade (pg_cron roda em UTC):
--   10:00 UTC = 07:00 BRT  (manhã)
--   22:00 UTC = 19:00 BRT  (noite)
-- ================================================================

create extension if not exists pg_net;
create extension if not exists pg_cron;

create schema if not exists private;
revoke all on schema private from public;

-- ----------------------------------------------------------------
-- Dispara a Edge Function lendo as credenciais do Vault.
-- Sem segredo no Vault a função levanta exceção: o job falha de
-- forma visível em cron.job_run_details em vez de sincronizar em
-- silêncio com header vazio.
-- ----------------------------------------------------------------
create or replace function private.trigger_pluggy_sync()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url  text := 'https://psxilfmcklrsweuqxnrk.supabase.co/functions/v1/sync-pluggy';
  v_key  text;
  v_cron text;
  v_req  bigint;
begin
  select decrypted_secret into v_key
    from vault.decrypted_secrets
   where name = 'pluggy_service_role_key';

  select decrypted_secret into v_cron
    from vault.decrypted_secrets
   where name = 'pluggy_cron_secret';

  if v_key is null or v_cron is null then
    raise exception 'Segredos ausentes no Vault: pluggy_service_role_key / pluggy_cron_secret';
  end if;

  select net.http_post(
    url     := v_url,
    headers := jsonb_build_object(
                 'Content-Type',  'application/json',
                 'Authorization', 'Bearer ' || v_key,
                 'X-Cron-Secret', v_cron
               ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 120000
  ) into v_req;

  return v_req;
end;
$$;

revoke all on function private.trigger_pluggy_sync() from public, anon, authenticated;

-- ----------------------------------------------------------------
-- Jobs: remove versões anteriores e recria (idempotente)
-- ----------------------------------------------------------------
select cron.unschedule(jobname)
  from cron.job
 where jobname in ('pluggy-sync-morning', 'pluggy-sync-evening');

select cron.schedule(
  'pluggy-sync-morning',
  '0 10 * * *',                          -- 07:00 BRT
  $$ select private.trigger_pluggy_sync(); $$
);

select cron.schedule(
  'pluggy-sync-evening',
  '0 22 * * *',                          -- 19:00 BRT
  $$ select private.trigger_pluggy_sync(); $$
);

-- Nota: não é preciso limpar net._http_response manualmente — a extensão
-- pg_net aplica o TTL de pg_net.ttl (6h por padrão) num background worker.

-- ================================================================
-- Verificação
--   select jobid, jobname, schedule, active from cron.job;
--   select * from cron.job_run_details order by start_time desc limit 10;
--   select id, status_code, left(content, 300) from net._http_response order by id desc limit 5;
-- ================================================================
