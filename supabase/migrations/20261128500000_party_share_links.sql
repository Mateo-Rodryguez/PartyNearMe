-- Share links a host can turn off.
--
-- A party's link (meetbry.com/i/<token>) uses a random token, not the party's
-- id, so the host can switch it off or make a new one if it travels further
-- than they wanted; the old link then stops working. 32 hex characters from
-- gen_random_uuid() (122 random bits): not guessable, not listable.
--
-- People without an account who open the link see only what a flyer would
-- show (backend/src/modules/sharelinks). The token is set by the API, running
-- as the owner, so no client can choose one.

alter table public.events
  add column share_token text unique default replace(gen_random_uuid()::text, '-', '')
    check (share_token ~ '^[0-9a-f]{32}$');
