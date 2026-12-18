-- Recommended security patch for the existing confirm_pos_payment function.
-- A Staff user may confirm only sales that they created.
-- An Owner may confirm any pending sale.

create or replace function public.confirm_pos_payment(
  p_sale_id uuid,
  p_payment_reference text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_status text;
  v_receipt bigint;
  v_created_by uuid;
  v_item record;
  v_stock integer;
begin
  v_role := public.get_my_role();

  if v_user_id is null or v_role not in ('owner', 'staff') then
    raise exception 'Staff access required';
  end if;

  select created_by, payment_status, receipt_number
  into v_created_by, v_status, v_receipt
  from public.pos_sales
  where id = p_sale_id
  for update;

  if not found then
    raise exception 'Sale not found';
  end if;

  if v_role = 'staff' and v_created_by <> v_user_id then
    raise exception 'Staff can confirm only sales they created';
  end if;

  if v_status = 'paid' then
    return v_receipt;
  end if;

  if v_status <> 'pending' then
    raise exception 'Sale cannot be confirmed';
  end if;

  -- Lock and validate all products before changing inventory.
  for v_item in
    select product_id, quantity
    from public.pos_sale_items
    where sale_id = p_sale_id
    order by product_id
  loop
    if v_item.product_id is null then
      raise exception 'A sale product is no longer available';
    end if;

    select stock_quantity
    into v_stock
    from public.products
    where id = v_item.product_id
    for update;

    if not found then
      raise exception 'Product not found';
    end if;

    if v_stock < v_item.quantity then
      raise exception 'Insufficient stock to complete sale';
    end if;
  end loop;

  -- Deduct stock within the same transaction as payment confirmation.
  for v_item in
    select product_id, quantity
    from public.pos_sale_items
    where sale_id = p_sale_id
    order by product_id
  loop
    update public.products
    set stock_quantity = stock_quantity - v_item.quantity
    where id = v_item.product_id;
  end loop;

  update public.pos_sales
  set
    payment_status = 'paid',
    payment_verified_by = v_user_id,
    payment_verified_at = pg_catalog.now(),
    payment_reference = nullif(left(trim(coalesce(p_payment_reference, '')), 120), '')
  where id = p_sale_id
  returning receipt_number into v_receipt;

  return v_receipt;
end;
$$;

revoke all on function public.confirm_pos_payment(uuid, text)
from public, anon, authenticated;

grant execute on function public.confirm_pos_payment(uuid, text)
to authenticated;
