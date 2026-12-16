-- AST-059: buscar personas por nombre o @usuario para agregarlas, como en Astra original.
-- Devuelve solo nombre visible, @usuario y la relación con quien busca; nunca correo ni datos
-- de colección. Mínimo 2 caracteres y 20 resultados.
create function public.search_people(p_query text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid(); term text := lower(btrim(ltrim(coalesce(p_query, ''), '@')));
  pattern text;
begin
  if actor is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if char_length(term) < 2 then return '[]'::jsonb; end if;
  pattern := '%' || replace(replace(replace(term, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name,
      'status', case when f.status = 'accepted' then 'accepted' when f.requester_id = actor then 'outgoing'
        when f.requester_id is not null then 'incoming' else 'none' end)
      order by (p.username = term) desc, (p.username like term || '%') desc, p.display_name, p.username)
    from (
      select pr.id, pr.username, pr.display_name from public.profiles pr
      where pr.id <> actor and (pr.username like pattern or lower(pr.display_name) like pattern)
      order by (pr.username = term) desc, (pr.username like term || '%') desc, pr.display_name
      limit 20
    ) p
    left join public.friendships f
      on least(f.requester_id, f.addressee_id) = least(actor, p.id) and greatest(f.requester_id, f.addressee_id) = greatest(actor, p.id)
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.search_people(text) from public, anon, authenticated;
grant execute on function public.search_people(text) to authenticated;

-- Agregar desde un resultado de búsqueda (por id). Reutiliza la regla de request_friend:
-- si la otra persona ya había enviado solicitud, queda aceptada.
create function public.request_friend_by_id(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare target_username text;
begin
  select username into target_username from public.profiles where id = p_user;
  if target_username is null then raise exception 'friend_not_found' using errcode = 'P0002'; end if;
  return public.request_friend(target_username);
end;
$$;
revoke all on function public.request_friend_by_id(uuid) from public, anon, authenticated;
grant execute on function public.request_friend_by_id(uuid) to authenticated;
