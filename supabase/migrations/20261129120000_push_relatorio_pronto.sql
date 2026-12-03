-- FCM token and "report ready" push stamp (29/nov/2026).
--
-- Report ready push of app purchases (server/utils/push-relatorio.ts): when the
-- order turns 'entregue', the buyer's phone gets a push through Firebase Cloud
-- Messaging, next to the delivery e-mail.
-- - pedidos_premium.fcm_token: the device's FCM token, sent by the app in the
--   purchase body (fcm_token). Cleared when FCM says the token is dead.
-- - pedidos_premium.push_pronto_em: its own stamp, at most one push per order.
-- - google_play_compras.fcm_token: a pending purchase keeps the token until its
--   order is born (like the e-mail), so the order starts with it.
-- The token identifies a device: it is never returned to the client. The code
-- needs these columns: apply it before the deploy.
set local lock_timeout = '3s';

alter table public.pedidos_premium add column if not exists fcm_token text;
alter table public.pedidos_premium add column if not exists push_pronto_em timestamptz;
alter table public.google_play_compras add column if not exists fcm_token text;

-- Not valid: old rows are all null, and the check skips the full-table scan.
-- Wrapped so the migration can be applied again.
do $$ begin
  alter table public.pedidos_premium add constraint pedidos_premium_fcm_token_tamanho
    check (fcm_token is null or char_length(fcm_token) <= 512) not valid;
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.google_play_compras add constraint google_play_compras_fcm_token_tamanho
    check (fcm_token is null or char_length(fcm_token) <= 512) not valid;
exception when duplicate_object then null; end $$;

comment on column public.pedidos_premium.fcm_token is
  'FCM token of the buyer''s device (app purchase), used for the report ready push. Identifies a device: never returned to the client.';
comment on column public.pedidos_premium.push_pronto_em is
  'Report ready push attempt stamp (one per order, even when FCM fails: the e-mail is the guaranteed channel).';
comment on column public.google_play_compras.fcm_token is
  'FCM token of the buyer''s device, kept until the order is born and copied to it. Identifies a device: never returned to the client.';

notify pgrst, 'reload schema';
