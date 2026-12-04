-- Conserva hashes legacy y permite que la API guarde BCrypt sin cambiar las tablas de origen.

ALTER TABLE public.cliente
    ALTER COLUMN passwd TYPE text USING rtrim(passwd::text);
ALTER TABLE public.emprendedor
    ALTER COLUMN passwd TYPE text USING rtrim(passwd::text),
    ALTER COLUMN empresa_id DROP NOT NULL;

ALTER TABLE public.cliente DROP CONSTRAINT IF EXISTS ck_cliente_1;
ALTER TABLE public.emprendedor DROP CONSTRAINT IF EXISTS ck_emprendedor_1;

CREATE OR REPLACE FUNCTION public.tg_cliente_validar()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
    IF NEW.fechanac > CURRENT_DATE THEN
        RAISE EXCEPTION 'Fecha de nacimiento futura';
    END IF;
    IF NEW.passwd !~ '^([0-9a-fA-F]{32}|\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53})$' THEN
        RAISE EXCEPTION 'Passwd debe ser un hash legacy de 32 caracteres o un hash BCrypt válido';
    END IF;
    RETURN NEW;
END;
$func$;

CREATE OR REPLACE FUNCTION public.tg_emprendedor_validar()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
    IF NEW.fechanac > CURRENT_DATE THEN
        RAISE EXCEPTION 'Fecha de nacimiento futura';
    END IF;
    IF NEW.passwd !~ '^([0-9a-fA-F]{32}|\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53})$' THEN
        RAISE EXCEPTION 'Passwd debe ser un hash legacy de 32 caracteres o un hash BCrypt válido';
    END IF;
    RETURN NEW;
END;
$func$;

CREATE OR REPLACE FUNCTION public.fn_crud_insert_cliente(
    p_run varchar(10), p_nombre varchar(30), p_apellido varchar(30),
    p_fechanac date, p_passwd text
) RETURNS SETOF public.cliente
LANGUAGE plpgsql VOLATILE AS $func$
BEGIN
    RETURN QUERY INSERT INTO public.cliente(run,nombre,apellido,fechanac,passwd)
    VALUES (p_run,p_nombre,p_apellido,p_fechanac,p_passwd) RETURNING *;
END;
$func$;

CREATE OR REPLACE FUNCTION public.fn_crud_insert_emprendedor(
    p_run varchar(10), p_nombre varchar(30), p_apellido varchar(30),
    p_fechanac date, p_passwd text, p_web varchar(50), p_empresa_id varchar(12)
) RETURNS SETOF public.emprendedor
LANGUAGE plpgsql VOLATILE AS $func$
BEGIN
    RETURN QUERY INSERT INTO public.emprendedor(run,nombre,apellido,fechanac,passwd,web,empresa_id)
    VALUES (p_run,p_nombre,p_apellido,p_fechanac,p_passwd,p_web,p_empresa_id) RETURNING *;
END;
$func$;

CREATE OR REPLACE FUNCTION public.fn_crud_update_emprendedor(
    p_clave_run varchar(10), p_nombre varchar(30), p_apellido varchar(30),
    p_fechanac date, p_passwd text, p_web varchar(50), p_empresa_id varchar(12)
) RETURNS SETOF public.emprendedor
LANGUAGE plpgsql VOLATILE AS $func$
BEGIN
    RETURN QUERY UPDATE public.emprendedor SET
        nombre=p_nombre, apellido=p_apellido, fechanac=p_fechanac,
        passwd=p_passwd, web=p_web, empresa_id=p_empresa_id
    WHERE run=p_clave_run RETURNING *;
END;
$func$;

CREATE OR REPLACE FUNCTION public.fn_crud_update_cliente_parcial(
    p_clave_run varchar(10), p_cambios jsonb
) RETURNS SETOF public.cliente
LANGUAGE plpgsql VOLATILE AS $func$
DECLARE
    v_cliente public.cliente%ROWTYPE;
    v_cambios jsonb := '{}'::jsonb;
    v_campo record;
BEGIN
    IF p_cambios IS NULL OR jsonb_typeof(p_cambios) IS DISTINCT FROM 'object'
       OR p_cambios = '{}'::jsonb THEN
        RAISE EXCEPTION 'Indica al menos un campo de Cliente para actualizar';
    END IF;

    FOR v_campo IN SELECT key, value FROM jsonb_each(p_cambios) LOOP
        IF lower(v_campo.key) = 'run' THEN
            RAISE EXCEPTION 'El RUN del cliente es inmutable';
        END IF;
        IF lower(v_campo.key) NOT IN ('nombre','apellido','fechanac') THEN
            RAISE EXCEPTION 'Solo se pueden actualizar nombre, apellido y fechanac mediante esta funcion';
        END IF;
        IF v_cambios ? lower(v_campo.key) THEN
            RAISE EXCEPTION 'No repitas un campo con distinta capitalizacion';
        END IF;
        v_cambios := v_cambios || jsonb_build_object(lower(v_campo.key), v_campo.value);
    END LOOP;

    IF (v_cambios ? 'nombre' AND (v_cambios->'nombre' = 'null'::jsonb OR length(v_cambios->>'nombre') > 30))
       OR (v_cambios ? 'apellido' AND (v_cambios->'apellido' = 'null'::jsonb OR length(v_cambios->>'apellido') > 30))
       OR (v_cambios ? 'fechanac' AND v_cambios->'fechanac' = 'null'::jsonb) THEN
        RAISE EXCEPTION 'El campo actualizado no puede ser nulo y nombre/apellido admiten hasta 30 caracteres';
    END IF;

    SELECT * INTO v_cliente FROM public.cliente WHERE run=p_clave_run FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'No existe el cliente con RUN %', p_clave_run;
    END IF;

    RETURN QUERY UPDATE public.cliente SET
        nombre=CASE WHEN v_cambios ? 'nombre' THEN (v_cambios->>'nombre')::varchar(30) ELSE nombre END,
        apellido=CASE WHEN v_cambios ? 'apellido' THEN (v_cambios->>'apellido')::varchar(30) ELSE apellido END,
        fechanac=CASE WHEN v_cambios ? 'fechanac' THEN (v_cambios->>'fechanac')::date ELSE fechanac END
    WHERE run=p_clave_run RETURNING *;
END;
$func$;
