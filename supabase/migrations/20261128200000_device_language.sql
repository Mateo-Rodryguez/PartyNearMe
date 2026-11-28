-- The language each phone uses, so push notifications arrive in it. Phones
-- send it when they register for push; older app versions don't, and get English.
alter table public.device_tokens
  add column locale text not null default 'en' check (char_length(locale) between 2 and 35);
