-- Credenciales compartidas para las cuentas sintéticas de desarrollo.
-- Se actualizan las filas ya creadas por database/inserts.sql; no se crean personas nuevas.

DO $check$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.cliente WHERE run='10000101-2') THEN
        RAISE EXCEPTION 'Falta el cliente de prueba 10000101-2; carga database/inserts.sql antes de migrar';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.emprendedor WHERE run='20000001-3') THEN
        RAISE EXCEPTION 'Falta el vendedor de prueba 20000001-3; carga database/inserts.sql antes de migrar';
    END IF;
END;
$check$;

UPDATE public.cliente
SET passwd='$2a$12$sVXwV0tmcRj88z1dWMbWBuZ.b8xgd5l7ax7kUOvVuJBZfM9jalzAC'
WHERE run='10000101-2';

UPDATE public.emprendedor
SET passwd='$2a$12$QJRe9VLXP0dVOocy9Lxy2.54m0/9BnexKKHJAS9Wpc6iND.Par1n6'
WHERE run='20000001-3';

INSERT INTO shopping_ui.principals(rut,admin,active,allowed_roles)
VALUES('10000101-2',false,true,jsonb_build_array('Cliente'))
ON CONFLICT(rut) DO UPDATE SET
    admin=false,
    active=true,
    allowed_roles=EXCLUDED.allowed_roles;

INSERT INTO shopping_ui.principals(rut,admin,active,allowed_roles)
VALUES('20000001-3',true,true,jsonb_build_array('Emprendedor'))
ON CONFLICT(rut) DO UPDATE SET
    admin=true,
    active=true,
    allowed_roles=EXCLUDED.allowed_roles;
