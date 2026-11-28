-- Toy Shop · Step 4: cost prices, profit and GST summaries.
-- Run once in Supabase → SQL Editor, after 0008_shop_identity.sql. Safe to run again.
--
-- Cost prices are private: only the owner can read them. They live in tables
-- of their own because anyone can read toys, and customers can read their own
-- order items, through the data API. A cost column on either table would show
-- the shop's buying prices to everyone.

-- ---------------------------------------------------------------------------
-- 1. Cost price of each toy: what the owner paid for one (including any GST
--    on the supplier's bill), in paise.
-- ---------------------------------------------------------------------------
create table if not exists public.product_costs (
  product_id uuid primary key references public.products (id) on delete cascade,
  cost_paise integer not null check (cost_paise >= 0),
  updated_at timestamptz not null default now()
);

alter table public.product_costs enable row level security;

drop trigger if exists product_costs_set_updated_at on public.product_costs;
create trigger product_costs_set_updated_at
  before update on public.product_costs
  for each row execute function public.set_updated_at();

drop policy if exists "Owner manages cost prices" on public.product_costs;
create policy "Owner manages cost prices"
  on public.product_costs for all
  to authenticated
  using ((select public.is_owner()))
  with check ((select public.is_owner()));

revoke all on public.product_costs from anon;
revoke truncate on public.product_costs from authenticated;

-- ---------------------------------------------------------------------------
-- 2. The cost of each toy sold, remembered when the order is placed, so
--    changing a cost price later doesn't change the profit of past orders.
--    (Toys sold before they had a cost price use their current cost.)
-- ---------------------------------------------------------------------------
create table if not exists public.order_item_costs (
  order_item_id uuid primary key references public.order_items (id) on delete cascade,
  unit_cost_paise integer not null check (unit_cost_paise >= 0)
);

alter table public.order_item_costs enable row level security;

drop policy if exists "Owner reads costs of toys sold" on public.order_item_costs;
create policy "Owner reads costs of toys sold"
  on public.order_item_costs for select
  to authenticated
  using ((select public.is_owner()));

-- Only the database itself fills this table (below).
revoke all on public.order_item_costs from anon;
revoke insert, update, delete, truncate on public.order_item_costs from authenticated;

create or replace function public.order_items_remember_cost()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.product_id is not null then
    insert into public.order_item_costs (order_item_id, unit_cost_paise)
    select new.id, c.cost_paise
    from public.product_costs c
    where c.product_id = new.product_id
    on conflict (order_item_id) do nothing;
  end if;
  return null;
end;
$$;

revoke all on function public.order_items_remember_cost() from public, anon, authenticated;

drop trigger if exists order_items_remember_cost on public.order_items;
create trigger order_items_remember_cost
  after insert on public.order_items
  for each row execute function public.order_items_remember_cost();
