-- 007: four tables were keyed without the restaurant, so two restaurants could not
-- both hold a row for the same date, week, person name or channel. The second one
-- was refused by row security. Key each by restaurant as well. No rows change.
BEGIN;

ALTER TABLE public.day_sales       ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.day_sales       DROP CONSTRAINT day_sales_pkey;
ALTER TABLE public.day_sales       ADD PRIMARY KEY (tenant_id, on_date);

ALTER TABLE public.published_weeks ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.published_weeks DROP CONSTRAINT published_weeks_pkey;
ALTER TABLE public.published_weeks ADD PRIMARY KEY (tenant_id, week_start);

ALTER TABLE public.pay_rates       ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.pay_rates       DROP CONSTRAINT pay_rates_pkey;
ALTER TABLE public.pay_rates       ADD PRIMARY KEY (tenant_id, person_name);

ALTER TABLE public.channel_modes   ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.channel_modes   DROP CONSTRAINT channel_modes_pkey;
ALTER TABLE public.channel_modes   ADD PRIMARY KEY (tenant_id, channel);

COMMIT;
