-- Encauza los cambios de contraseña por funciones de base de datos.
-- Cada función actualiza únicamente la fila de la persona correspondiente.

CREATE OR REPLACE FUNCTION public.fn_crud_update_cliente_password(
    p_run varchar(10), p_passwd text, p_passwd_anterior text DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql VOLATILE AS $func$
DECLARE v_changed boolean;
BEGIN
    UPDATE public.cliente SET passwd=p_passwd
    WHERE run=p_run AND (p_passwd_anterior IS NULL OR passwd=p_passwd_anterior);
    v_changed := FOUND;
    RETURN v_changed;
END;
$func$;

CREATE OR REPLACE FUNCTION public.fn_crud_update_emprendedor_password(
    p_run varchar(10), p_passwd text, p_passwd_anterior text DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql VOLATILE AS $func$
DECLARE v_changed boolean;
BEGIN
    UPDATE public.emprendedor SET passwd=p_passwd
    WHERE run=p_run AND (p_passwd_anterior IS NULL OR passwd=p_passwd_anterior);
    v_changed := FOUND;
    RETURN v_changed;
END;
$func$;
