-- One story can be about several stocks: a URL is unique per stock, not globally.
alter table public.news drop constraint news_url_key;
alter table public.news add constraint news_ticker_url_key unique (ticker, url);
