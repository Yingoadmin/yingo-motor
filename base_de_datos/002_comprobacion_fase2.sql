-- =====================================================================
-- Yingo · Comprobación del script 001 (solo lee, no cambia nada)
-- En Supabase: SQL Editor → New query → pegar → Run
-- Resultado esperado: 7 filas, todas con candado_rls = true.
-- Solo mapa_a1 y criterios con lectura_publica = SELECT; el resto, vacío.
-- =====================================================================
select
  c.relname                                   as tabla,
  c.relrowsecurity                            as candado_rls,
  coalesce((
    select string_agg(distinct g.privilege_type, ', ')
    from information_schema.role_table_grants g
    where g.table_schema = 'public'
      and g.table_name = c.relname
      and g.grantee in ('anon', 'authenticated')
  ), '')                                      as lectura_publica
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('secciones_censales', 'edificios', 'capas', 'a1_datos',
                    'mapa_a1', 'criterios', 'registro_procesos')
order by c.relname;
