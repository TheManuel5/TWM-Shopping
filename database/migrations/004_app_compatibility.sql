-- Extiende el modelo recibido con las columnas y relaciones que consume la API.
-- No elimina ni renombra objetos de la entrega; los datos propios se guardan aquí.

ALTER TABLE public.empresa ADD COLUMN IF NOT EXISTS web varchar(255);

ALTER TABLE public.direccion
    ADD COLUMN IF NOT EXISTS id integer,
    ADD COLUMN IF NOT EXISTS codpostal varchar(12),
    ADD COLUMN IF NOT EXISTS cliente_id varchar(10);
UPDATE public.direccion
SET id = coalesce(id, cpostal),
    codpostal = coalesce(codpostal, cpostal::varchar(12)),
    cliente_id = coalesce(cliente_id, (
        SELECT r.cliente_id FROM public.registrar r
        WHERE r.direccion_id = direccion.cpostal
        ORDER BY r.cliente_id LIMIT 1
    ));
ALTER TABLE public.direccion ALTER COLUMN id SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS direccion_app_id_uq ON public.direccion(id);

ALTER TABLE public.producto
    ADD COLUMN IF NOT EXISTS "descripción" jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS edadminima integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS fecharegistro date NOT NULL DEFAULT CURRENT_DATE,
    ADD COLUMN IF NOT EXISTS ultimaventa date,
    ADD COLUMN IF NOT EXISTS ocultoporinactividad boolean NOT NULL DEFAULT false;
UPDATE public.producto
SET "descripción" = jsonb_build_object('descripcion', descripcion)
WHERE "descripción" = '{}'::jsonb AND descripcion IS NOT NULL;

ALTER TABLE public.servicio
    ADD COLUMN IF NOT EXISTS "descripción" jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS edadminima integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS fecharegistro date NOT NULL DEFAULT CURRENT_DATE,
    ADD COLUMN IF NOT EXISTS ultimaventa date,
    ADD COLUMN IF NOT EXISTS ocultoporinactividad boolean NOT NULL DEFAULT false;
UPDATE public.servicio
SET "descripción" = jsonb_build_object('descripcion', descripcion)
WHERE "descripción" = '{}'::jsonb AND descripcion IS NOT NULL;

ALTER TABLE public.envio
    ADD COLUMN IF NOT EXISTS cliente_id varchar(10),
    ADD COLUMN IF NOT EXISTS estado varchar(30) NOT NULL DEFAULT 'Pendiente';
ALTER TABLE public.envio ALTER COLUMN fechallegada DROP NOT NULL;

ALTER TABLE public.venta
    ADD COLUMN IF NOT EXISTS fechahora timestamp without time zone NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS cliente_id varchar(10),
    ADD COLUMN IF NOT EXISTS emprendedor_id varchar(10),
    ADD COLUMN IF NOT EXISTS fecha date NOT NULL DEFAULT CURRENT_DATE,
    ADD COLUMN IF NOT EXISTS porcentajedescuento numeric(5,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS descuentomanual integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS totalneto integer,
    ADD COLUMN IF NOT EXISTS montoiva integer;
ALTER TABLE public.mediopago
    ADD COLUMN IF NOT EXISTS cliente_id varchar(10),
    ADD COLUMN IF NOT EXISTS codigotransferencia varchar(80);
ALTER TABLE public.vender ADD COLUMN IF NOT EXISTS monto integer NOT NULL DEFAULT 0;
UPDATE public.vender x SET monto=v.total FROM public.venta v WHERE v.id=x.venta_id AND x.monto=0;

ALTER TABLE public.ofrecerp
    ADD COLUMN IF NOT EXISTS caracteristicas_id integer,
    ADD COLUMN IF NOT EXISTS precio integer;
UPDATE public.ofrecerp o
SET caracteristicas_id = coalesce(o.caracteristicas_id, (
        SELECT po.caracteristicas_id FROM public.poseer po
        WHERE po.producto_id=o.producto_id ORDER BY po.caracteristicas_id LIMIT 1
    )),
    precio = coalesce(o.precio, (
        SELECT po.precio FROM public.poseer po
        WHERE po.producto_id=o.producto_id ORDER BY po.caracteristicas_id LIMIT 1
    ));

ALTER TABLE public.ofertarp
    ADD COLUMN IF NOT EXISTS emprendedor_id varchar(10),
    ADD COLUMN IF NOT EXISTS caracteristicas_id integer,
    ADD COLUMN IF NOT EXISTS finicio date,
    ADD COLUMN IF NOT EXISTS ffin date;
UPDATE public.ofertarp o
SET emprendedor_id=coalesce(o.emprendedor_id,(SELECT x.emprendedor_id FROM public.ofrecerp x
        WHERE x.producto_id=o.producto_id ORDER BY x.emprendedor_id,x.caracteristicas_id LIMIT 1)),
    caracteristicas_id=coalesce(o.caracteristicas_id,(SELECT x.caracteristicas_id FROM public.ofrecerp x
        WHERE x.producto_id=o.producto_id ORDER BY x.emprendedor_id,x.caracteristicas_id LIMIT 1)),
    finicio=coalesce(o.finicio,o.fechainicio),
    ffin=coalesce(o.ffin,o.fechafin)
;
ALTER TABLE public.ofertars
    ADD COLUMN IF NOT EXISTS emprendedor_id varchar(10),
    ADD COLUMN IF NOT EXISTS finicio date,
    ADD COLUMN IF NOT EXISTS ffin date;
UPDATE public.ofertars o
SET emprendedor_id=coalesce(o.emprendedor_id,(SELECT x.emprendedor_id FROM public.ofrecers x
        WHERE x.servicio_id=o.servicio_id ORDER BY x.emprendedor_id LIMIT 1)),
    finicio=coalesce(o.finicio,o.fechainicio),
    ffin=coalesce(o.ffin,o.fechafin)
;

ALTER TABLE public.devolucion
    ADD COLUMN IF NOT EXISTS estado varchar(30) NOT NULL DEFAULT 'Pendiente',
    ADD COLUMN IF NOT EXISTS motivo text NOT NULL DEFAULT '';

-- Detalle compatible para compras con variantes, cantidades y devoluciones.
CREATE TABLE IF NOT EXISTS public.comprar (
    producto_id integer NOT NULL REFERENCES public.producto(id),
    caracteristicas_id integer NOT NULL REFERENCES public.caracteristicas(id),
    venta_id integer NOT NULL REFERENCES public.venta(id),
    cliente_id varchar(10) NOT NULL REFERENCES public.cliente(run),
    emprendedor_id varchar(10),
    cantidad integer NOT NULL DEFAULT 1 CHECK (cantidad > 0),
    preciounitario integer NOT NULL DEFAULT 0 CHECK (preciounitario >= 0),
    edadminimaaplicada integer NOT NULL DEFAULT 0,
    devolucion_id integer REFERENCES public.devolucion(id),
    estadodevolucion varchar(30),
    fechadevolucion date,
    cantidaddevuelta integer NOT NULL DEFAULT 0 CHECK (cantidaddevuelta >= 0),
    PRIMARY KEY (producto_id, caracteristicas_id, venta_id)
);
INSERT INTO public.comprar(producto_id,caracteristicas_id,venta_id,cliente_id,emprendedor_id,cantidad,preciounitario)
SELECT DISTINCT ON (p.producto_id,p.venta_id)
    p.producto_id, po.caracteristicas_id, p.venta_id, p.cliente_id, o.emprendedor_id, 1, po.precio
FROM public.comprarp p
JOIN LATERAL (
    SELECT x.caracteristicas_id,x.precio FROM public.poseer x
    WHERE x.producto_id=p.producto_id ORDER BY x.caracteristicas_id LIMIT 1
) po ON true
LEFT JOIN LATERAL (
    SELECT x.emprendedor_id FROM public.ofrecerp x
    WHERE x.producto_id=p.producto_id ORDER BY x.emprendedor_id LIMIT 1
) o ON true
ON CONFLICT (producto_id,caracteristicas_id,venta_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.contratar (
    servicio_id integer NOT NULL REFERENCES public.servicio(id),
    venta_id integer NOT NULL REFERENCES public.venta(id),
    cliente_id varchar(10) NOT NULL REFERENCES public.cliente(run),
    emprendedor_id varchar(10),
    cantidad integer NOT NULL DEFAULT 1 CHECK (cantidad > 0),
    preciounitario integer NOT NULL DEFAULT 0 CHECK (preciounitario >= 0),
    edadminimaaplicada integer NOT NULL DEFAULT 0,
    direccion_id integer,
    PRIMARY KEY (servicio_id,venta_id)
);
INSERT INTO public.contratar(servicio_id,venta_id,cliente_id,emprendedor_id,cantidad,preciounitario)
SELECT DISTINCT ON (p.servicio_id,p.venta_id)
    p.servicio_id,p.venta_id,p.cliente_id,o.emprendedor_id,1,s.precio
FROM public.comprars p
JOIN public.servicio s ON s.id=p.servicio_id
LEFT JOIN LATERAL (
    SELECT x.emprendedor_id FROM public.ofrecers x
    WHERE x.servicio_id=p.servicio_id ORDER BY x.emprendedor_id LIMIT 1
) o ON true
ON CONFLICT (servicio_id,venta_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.desearp (
    producto_id integer NOT NULL REFERENCES public.producto(id),
    cliente_id varchar(10) NOT NULL REFERENCES public.cliente(run),
    lista varchar(60) NOT NULL DEFAULT 'Favoritos',
    fecha date NOT NULL DEFAULT CURRENT_DATE,
    PRIMARY KEY(producto_id,cliente_id)
);
INSERT INTO public.desearp(producto_id,cliente_id,lista)
SELECT producto_id,cliente_id,coalesce(lista,'Favoritos') FROM public.desear
ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS public.desears (
    servicio_id integer NOT NULL REFERENCES public.servicio(id),
    cliente_id varchar(10) NOT NULL REFERENCES public.cliente(run),
    lista varchar(60) NOT NULL DEFAULT 'Favoritos',
    fecha date NOT NULL DEFAULT CURRENT_DATE,
    PRIMARY KEY(servicio_id,cliente_id)
);

CREATE TABLE IF NOT EXISTS public.tienedirempresa (
    empresa_id varchar(12) NOT NULL REFERENCES public.empresa(rut),
    direccion_id integer NOT NULL,
    PRIMARY KEY(empresa_id,direccion_id)
);
INSERT INTO public.tienedirempresa(empresa_id,direccion_id)
SELECT empresa_id,cpostal FROM public.direccion WHERE empresa_id IS NOT NULL
ON CONFLICT DO NOTHING;

ALTER TABLE public.mesajeria
    ADD COLUMN IF NOT EXISTS emisor varchar(20) NOT NULL DEFAULT 'Cliente',
    ADD COLUMN IF NOT EXISTS respuestaa integer;
ALTER TABLE public.comunicarp ADD COLUMN IF NOT EXISTS pregunta_id integer;
ALTER TABLE public.comunicars ADD COLUMN IF NOT EXISTS pregunta_id integer;

CREATE OR REPLACE VIEW public."categoría" AS
SELECT id,nombre,categoria_id FROM public.categoria;
CREATE OR REPLACE VIEW public.pregunta AS
SELECT id,texto,tiempo FROM public.preguntas;
CREATE OR REPLACE VIEW public.mensajeria AS
SELECT id,texto,tiempo,emisor,respuestaa FROM public.mesajeria;
CREATE OR REPLACE VIEW public.vw_comunicaciones AS
SELECT 'Producto'::text AS tipo_item,producto_id AS item_id,mensaje_id AS mensajeria_id,
       cliente_id,emprendedor_id,fecha AS tiempo,pregunta_id
FROM public.comunicarp
UNION ALL
SELECT 'Servicio'::text,servicio_id,mensaje_id,cliente_id,emprendedor_id,fecha,pregunta_id
FROM public.comunicars;

CREATE OR REPLACE VIEW public.vw_lineas_venta AS
SELECT 'Producto'::text AS tipo_item,producto_id AS item_id,venta_id,emprendedor_id,
       caracteristicas_id,preciounitario,cantidad
FROM public.comprar
UNION ALL
SELECT 'Servicio'::text,servicio_id,venta_id,emprendedor_id,0::integer,preciounitario,cantidad
FROM public.contratar;

CREATE OR REPLACE FUNCTION public.fn_precio_producto(
    p_producto_id integer,p_emprendedor_id varchar,p_caracteristicas_id integer
) RETURNS integer LANGUAGE sql STABLE AS $func$
    SELECT coalesce(o.precio,p.precio)
    FROM public.poseer p
    LEFT JOIN public.ofrecerp o ON o.producto_id=p.producto_id
        AND o.caracteristicas_id=p.caracteristicas_id
        AND o.emprendedor_id=p_emprendedor_id
    WHERE p.producto_id=p_producto_id AND p.caracteristicas_id=p_caracteristicas_id
    LIMIT 1
$func$;
CREATE OR REPLACE FUNCTION public.fn_precio_servicio(
    p_servicio_id integer,p_emprendedor_id varchar
) RETURNS integer LANGUAGE sql STABLE AS $func$
    SELECT s.precio FROM public.servicio s
    JOIN public.ofrecers o ON o.servicio_id=s.id
    WHERE s.id=p_servicio_id AND o.emprendedor_id=p_emprendedor_id
$func$;

CREATE OR REPLACE FUNCTION public.fn_mantenimiento()
RETURNS TABLE(cotizaciones_actualizadas integer,cotizaciones_eliminadas integer,productos_actualizados integer)
LANGUAGE plpgsql VOLATILE AS $func$
DECLARE v_actualizadas integer;
BEGIN
    UPDATE public.cotizacion
    SET estado='Vencida'
    WHERE fechaexpiracion<CURRENT_DATE
      AND estado NOT IN ('Vencida','Rechazada','Cancelada');
    GET DIAGNOSTICS v_actualizadas = ROW_COUNT;
    RETURN QUERY SELECT v_actualizadas,0::integer,0::integer;
END;
$func$;


-- CRUD JSONB: permite actualizaciones parciales y columnas de compatibilidad sin
-- cambiar las firmas tipadas entregadas. El nombre de tabla procede de wrappers fijos.
CREATE OR REPLACE FUNCTION shopping_ui.crud_insert_row(p_tabla text,p_datos jsonb)
RETURNS jsonb LANGUAGE plpgsql VOLATILE AS $func$
DECLARE v_columnas text; v_select text; v_result jsonb; v_tabla text;
BEGIN
    IF p_datos IS NULL OR jsonb_typeof(p_datos) <> 'object' OR p_datos = '{}'::jsonb THEN
        RAISE EXCEPTION 'Indica los campos que quieres insertar';
    END IF;
    SELECT c.relname INTO v_tabla FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relname=p_tabla;
    IF v_tabla IS NULL THEN RAISE EXCEPTION 'Tabla no permitida: %',p_tabla; END IF;
    IF EXISTS (
        SELECT 1 FROM jsonb_object_keys(p_datos) k
        WHERE NOT EXISTS (
            SELECT 1 FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
            JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND c.relname=v_tabla AND a.attname=k
              AND a.attnum>0 AND NOT a.attisdropped AND a.attgenerated=''
        )
    ) THEN RAISE EXCEPTION 'Hay campos de inserción que no existen en public.%',v_tabla; END IF;
    SELECT string_agg(format('%I',a.attname),',' ORDER BY a.attnum),
           string_agg(format('(r).%I',a.attname),',' ORDER BY a.attnum)
    INTO v_columnas,v_select
    FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname=v_tabla AND a.attnum>0 AND NOT a.attisdropped
      AND a.attgenerated='' AND p_datos ? a.attname;
    EXECUTE format('INSERT INTO public.%I AS t (%s) SELECT %s FROM jsonb_populate_record(NULL::public.%I,$1) r RETURNING to_jsonb(t)',v_tabla,v_columnas,v_select,v_tabla)
    INTO v_result USING p_datos;
    RETURN v_result;
END;
$func$;

CREATE OR REPLACE FUNCTION shopping_ui.crud_update_row(p_tabla text,p_clave jsonb,p_cambios jsonb)
RETURNS jsonb LANGUAGE plpgsql VOLATILE AS $func$
DECLARE v_sets text; v_result jsonb; v_tabla text;
BEGIN
    IF p_clave IS NULL OR jsonb_typeof(p_clave)<>'object' OR p_clave='{}'::jsonb THEN
        RAISE EXCEPTION 'Indica la clave de la fila';
    END IF;
    IF p_cambios IS NULL OR jsonb_typeof(p_cambios)<>'object' OR p_cambios='{}'::jsonb THEN
        RAISE EXCEPTION 'Indica al menos un campo para actualizar';
    END IF;
    SELECT c.relname INTO v_tabla FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relname=p_tabla;
    IF v_tabla IS NULL THEN RAISE EXCEPTION 'Tabla no permitida: %',p_tabla; END IF;
    IF EXISTS (
        SELECT 1 FROM jsonb_object_keys(p_cambios) k
        WHERE NOT EXISTS (
            SELECT 1 FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
            JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND c.relname=v_tabla AND a.attname=k
              AND a.attnum>0 AND NOT a.attisdropped AND a.attgenerated=''
        )
    ) THEN RAISE EXCEPTION 'Hay campos de actualización que no existen en public.%',v_tabla; END IF;
    SELECT string_agg(format('%1$I=(jsonb_populate_record(NULL::public.%2$I,$1)).%1$I',a.attname,v_tabla),',')
    INTO v_sets FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname=v_tabla AND a.attnum>0 AND NOT a.attisdropped
      AND a.attgenerated='' AND p_cambios ? a.attname;
    EXECUTE format('UPDATE public.%I AS t SET %s WHERE to_jsonb(t) @> $2 RETURNING to_jsonb(t)',v_tabla,v_sets)
    INTO v_result USING p_cambios,p_clave;
    IF v_result IS NULL THEN RAISE EXCEPTION 'No existe una fila de public.% con esa clave',v_tabla; END IF;
    RETURN v_result;
END;
$func$;

CREATE OR REPLACE FUNCTION shopping_ui.crud_delete_row(p_tabla text,p_clave jsonb)
RETURNS jsonb LANGUAGE plpgsql VOLATILE AS $func$
DECLARE v_result jsonb; v_tabla text;
BEGIN
    IF p_clave IS NULL OR jsonb_typeof(p_clave)<>'object' OR p_clave='{}'::jsonb THEN
        RAISE EXCEPTION 'Indica la clave de la fila';
    END IF;
    SELECT c.relname INTO v_tabla FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relname=p_tabla;
    IF v_tabla IS NULL THEN RAISE EXCEPTION 'Tabla no permitida: %',p_tabla; END IF;
    EXECUTE format('DELETE FROM public.%I AS t WHERE to_jsonb(t) @> $1 RETURNING to_jsonb(t)',v_tabla)
    INTO v_result USING p_clave;
    IF v_result IS NULL THEN RAISE EXCEPTION 'No existe una fila de public.% con esa clave',v_tabla; END IF;
    RETURN v_result;
END;
$func$;

DO $wrappers$
DECLARE t record; v_stem text; v_function text;
BEGIN
    FOR t IN SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
             WHERE n.nspname='public' AND c.relkind IN ('r','p') LOOP
        v_stem := translate(lower(t.relname),'áéíóúüñ','aeiouun');
        v_stem := regexp_replace(v_stem,'[^a-z0-9_]+','_','g');
        v_function := 'fn_crud_insert_'||v_stem;
        EXECUTE format($sql$
            CREATE OR REPLACE FUNCTION public.%I(p_datos jsonb) RETURNS SETOF public.%I
            LANGUAGE plpgsql VOLATILE AS $body$
            DECLARE v jsonb;
            BEGIN v:=shopping_ui.crud_insert_row(%L,p_datos);
              RETURN QUERY SELECT * FROM jsonb_populate_record(NULL::public.%I,v); END
            $body$
        $sql$,v_function,t.relname,t.relname,t.relname);
        v_function := 'fn_crud_update_'||v_stem;
        EXECUTE format($sql$
            CREATE OR REPLACE FUNCTION public.%I(p_clave jsonb,p_cambios jsonb) RETURNS SETOF public.%I
            LANGUAGE plpgsql VOLATILE AS $body$
            DECLARE v jsonb;
            BEGIN v:=shopping_ui.crud_update_row(%L,p_clave,p_cambios);
              RETURN QUERY SELECT * FROM jsonb_populate_record(NULL::public.%I,v); END
            $body$
        $sql$,v_function,t.relname,t.relname,t.relname);
        v_function := 'fn_crud_delete_'||v_stem;
        EXECUTE format($sql$
            CREATE OR REPLACE FUNCTION public.%I(p_clave jsonb) RETURNS SETOF public.%I
            LANGUAGE plpgsql VOLATILE AS $body$
            DECLARE v jsonb;
            BEGIN v:=shopping_ui.crud_delete_row(%L,p_clave);
              RETURN QUERY SELECT * FROM jsonb_populate_record(NULL::public.%I,v); END
            $body$
        $sql$,v_function,t.relname,t.relname,t.relname);
    END LOOP;
END
$wrappers$;
