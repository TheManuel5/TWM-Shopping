-- Primera ampliacion para TWM Shopping sobre la base de entrega.
-- Aplicar solo despues de cargar los cuatro SQL entregados y revisar el cambio.
-- El RUN se mantiene como clave y no se actualiza.

CREATE OR REPLACE FUNCTION public.fn_crud_update_cliente_parcial(
    p_clave_run VARCHAR(10),
    p_cambios JSONB
)
RETURNS SETOF public.cliente
LANGUAGE plpgsql
VOLATILE
AS $func$
DECLARE
    v_cliente public.cliente%ROWTYPE;
BEGIN
    IF p_cambios IS NULL OR jsonb_typeof(p_cambios) IS DISTINCT FROM 'object'
       OR p_cambios = '{}'::jsonb THEN
        RAISE EXCEPTION 'Indica al menos un campo de Cliente para actualizar';
    END IF;

    IF p_cambios ? 'run' OR p_cambios ? 'RUN' THEN
        RAISE EXCEPTION 'El RUN del cliente es inmutable';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM jsonb_object_keys(p_cambios) AS campos(nombre)
        WHERE nombre NOT IN ('nombre', 'apellido', 'fechanac')
    ) THEN
        RAISE EXCEPTION 'Solo se pueden actualizar nombre, apellido y fechanac mediante esta funcion';
    END IF;

    IF (p_cambios ? 'nombre' AND length(p_cambios->>'nombre') > 30)
       OR (p_cambios ? 'apellido' AND length(p_cambios->>'apellido') > 30) THEN
        RAISE EXCEPTION 'Nombre y apellido admiten hasta 30 caracteres';
    END IF;

    SELECT * INTO v_cliente
    FROM public.cliente
    WHERE run = p_clave_run
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No existe el cliente con RUN %', p_clave_run;
    END IF;

    RETURN QUERY
    SELECT * FROM public.fn_crud_update_cliente(
        p_clave_run,
        CASE WHEN p_cambios ? 'nombre' THEN (p_cambios->>'nombre')::varchar(30) ELSE v_cliente.nombre END,
        CASE WHEN p_cambios ? 'apellido' THEN (p_cambios->>'apellido')::varchar(30) ELSE v_cliente.apellido END,
        CASE WHEN p_cambios ? 'fechanac' THEN (p_cambios->>'fechanac')::date ELSE v_cliente.fechanac END,
        v_cliente.passwd
    );
END;
$func$;
