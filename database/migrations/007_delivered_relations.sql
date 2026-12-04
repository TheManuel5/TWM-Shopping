-- Mantiene los objetos nuevos de la app enlazados con las relaciones originales.

CREATE OR REPLACE VIEW public.vw_lineas_venta AS
SELECT 'Producto'::text AS tipo_item,producto_id AS item_id,venta_id,emprendedor_id,
       caracteristicas_id,preciounitario,cantidad,cliente_id
FROM public.comprar
UNION ALL
SELECT 'Servicio'::text,servicio_id,venta_id,emprendedor_id,
       0::integer,preciounitario,cantidad,cliente_id
FROM public.contratar;

CREATE OR REPLACE FUNCTION shopping_ui.sync_comprar_to_entrega()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
    IF TG_OP='INSERT' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.comprarp
            WHERE producto_id=NEW.producto_id AND venta_id=NEW.venta_id AND cliente_id=NEW.cliente_id
        ) THEN
            PERFORM public.fn_crud_insert_comprarp(
                NEW.producto_id,NEW.venta_id,NEW.cliente_id
            );
        END IF;
        RETURN NEW;
    ELSIF TG_OP='DELETE' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.comprar
            WHERE producto_id=OLD.producto_id AND venta_id=OLD.venta_id
        ) THEN
            PERFORM public.fn_crud_delete_comprarp(
                OLD.producto_id,OLD.venta_id,OLD.cliente_id
            );
        END IF;
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$func$;
DROP TRIGGER IF EXISTS shopping_ui_comprar_to_entrega ON public.comprar;
CREATE TRIGGER shopping_ui_comprar_to_entrega
AFTER INSERT OR DELETE ON public.comprar
FOR EACH ROW EXECUTE FUNCTION shopping_ui.sync_comprar_to_entrega();

CREATE OR REPLACE FUNCTION shopping_ui.sync_contratar_to_entrega()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
    IF TG_OP='INSERT' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.comprars
            WHERE servicio_id=NEW.servicio_id AND venta_id=NEW.venta_id AND cliente_id=NEW.cliente_id
        ) THEN
            PERFORM public.fn_crud_insert_comprars(
                NEW.servicio_id,NEW.venta_id,NEW.cliente_id
            );
        END IF;
        RETURN NEW;
    ELSIF TG_OP='DELETE' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.contratar
            WHERE servicio_id=OLD.servicio_id AND venta_id=OLD.venta_id
        ) THEN
            PERFORM public.fn_crud_delete_comprars(
                OLD.servicio_id,OLD.venta_id,OLD.cliente_id
            );
        END IF;
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$func$;
DROP TRIGGER IF EXISTS shopping_ui_contratar_to_entrega ON public.contratar;
CREATE TRIGGER shopping_ui_contratar_to_entrega
AFTER INSERT OR DELETE ON public.contratar
FOR EACH ROW EXECUTE FUNCTION shopping_ui.sync_contratar_to_entrega();

CREATE OR REPLACE FUNCTION shopping_ui.sync_desearp_to_entrega()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
    IF TG_OP='INSERT' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.desear
            WHERE producto_id=NEW.producto_id AND cliente_id=NEW.cliente_id
        ) THEN
            PERFORM public.fn_crud_insert_desear(
                NEW.producto_id,NEW.cliente_id,NEW.lista
            );
        END IF;
        RETURN NEW;
    ELSIF TG_OP='DELETE' THEN
        IF EXISTS (
            SELECT 1 FROM public.desear
            WHERE producto_id=OLD.producto_id AND cliente_id=OLD.cliente_id
        ) THEN
            PERFORM public.fn_crud_delete_desear(OLD.producto_id,OLD.cliente_id);
        END IF;
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$func$;
DROP TRIGGER IF EXISTS shopping_ui_desearp_to_entrega ON public.desearp;
CREATE TRIGGER shopping_ui_desearp_to_entrega
AFTER INSERT OR DELETE ON public.desearp
FOR EACH ROW EXECUTE FUNCTION shopping_ui.sync_desearp_to_entrega();

CREATE OR REPLACE FUNCTION shopping_ui.sync_company_address()
RETURNS trigger LANGUAGE plpgsql AS $func$
DECLARE v_direccion integer; v_empresa varchar(12);
BEGIN
    v_direccion := CASE WHEN TG_OP='DELETE' THEN OLD.direccion_id ELSE NEW.direccion_id END;
    v_empresa := CASE WHEN TG_OP='DELETE' THEN OLD.empresa_id ELSE NEW.empresa_id END;
    IF TG_OP='DELETE' THEN
        IF NOT EXISTS (SELECT 1 FROM public.tienedirempresa WHERE direccion_id=v_direccion) THEN
            PERFORM shopping_ui.crud_update_row(
                'direccion',jsonb_build_object('id',v_direccion),jsonb_build_object('empresa_id',NULL)
            );
        END IF;
        RETURN OLD;
    END IF;
    PERFORM shopping_ui.crud_update_row(
        'direccion',jsonb_build_object('id',v_direccion),jsonb_build_object('empresa_id',v_empresa)
    );
    RETURN NEW;
END;
$func$;
DROP TRIGGER IF EXISTS shopping_ui_company_address_sync ON public.tienedirempresa;
CREATE TRIGGER shopping_ui_company_address_sync
AFTER INSERT OR DELETE ON public.tienedirempresa
FOR EACH ROW EXECUTE FUNCTION shopping_ui.sync_company_address();
