-- Valores y sincronización para los inserts de la API sobre el esquema recibido.

ALTER TABLE public.producto ALTER COLUMN descripcion SET DEFAULT '';
ALTER TABLE public.servicio ALTER COLUMN descripcion SET DEFAULT '';
ALTER TABLE public.preguntas ALTER COLUMN tiempo SET DEFAULT now();
ALTER TABLE public.mesajeria ALTER COLUMN tiempo SET DEFAULT now();
ALTER TABLE public.preguntarp ALTER COLUMN fecha SET DEFAULT now();
ALTER TABLE public.preguntars ALTER COLUMN fecha SET DEFAULT now();
ALTER TABLE public.comunicarp ALTER COLUMN fecha SET DEFAULT now();
ALTER TABLE public.comunicars ALTER COLUMN fecha SET DEFAULT now();
ALTER TABLE public.calificarp ALTER COLUMN fecha SET DEFAULT now();
ALTER TABLE public.calificars ALTER COLUMN fecha SET DEFAULT now();
ALTER TABLE public.ofertarp ALTER COLUMN fechainicio SET DEFAULT CURRENT_DATE;
ALTER TABLE public.ofertars ALTER COLUMN fechainicio SET DEFAULT CURRENT_DATE;

CREATE OR REPLACE FUNCTION shopping_ui.sync_producto_description()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
    IF TG_OP='INSERT' THEN
        NEW."descripción" := coalesce(NEW."descripción", '{}'::jsonb);
        IF NEW."descripción"='{}'::jsonb AND NEW.descripcion<>'' THEN
            NEW."descripción" := jsonb_build_object('descripcion',NEW.descripcion);
        ELSE
            NEW.descripcion := coalesce(NEW."descripción"->>'descripcion','');
        END IF;
    ELSIF NEW."descripción" IS DISTINCT FROM OLD."descripción" THEN
        NEW.descripcion := coalesce(NEW."descripción"->>'descripcion','');
    ELSIF NEW.descripcion IS DISTINCT FROM OLD.descripcion THEN
        NEW."descripción" := jsonb_build_object('descripcion',NEW.descripcion);
    END IF;
    RETURN NEW;
END;
$func$;
DROP TRIGGER IF EXISTS shopping_ui_producto_description ON public.producto;
CREATE TRIGGER shopping_ui_producto_description
BEFORE INSERT OR UPDATE OF descripcion,"descripción" ON public.producto
FOR EACH ROW EXECUTE FUNCTION shopping_ui.sync_producto_description();

CREATE OR REPLACE FUNCTION shopping_ui.sync_servicio_description()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
    IF TG_OP='INSERT' THEN
        NEW."descripción" := coalesce(NEW."descripción", '{}'::jsonb);
        IF NEW."descripción"='{}'::jsonb AND NEW.descripcion<>'' THEN
            NEW."descripción" := jsonb_build_object('descripcion',NEW.descripcion);
        ELSE
            NEW.descripcion := coalesce(NEW."descripción"->>'descripcion','');
        END IF;
    ELSIF NEW."descripción" IS DISTINCT FROM OLD."descripción" THEN
        NEW.descripcion := coalesce(NEW."descripción"->>'descripcion','');
    ELSIF NEW.descripcion IS DISTINCT FROM OLD.descripcion THEN
        NEW."descripción" := jsonb_build_object('descripcion',NEW.descripcion);
    END IF;
    RETURN NEW;
END;
$func$;
DROP TRIGGER IF EXISTS shopping_ui_servicio_description ON public.servicio;
CREATE TRIGGER shopping_ui_servicio_description
BEFORE INSERT OR UPDATE OF descripcion,"descripción" ON public.servicio
FOR EACH ROW EXECUTE FUNCTION shopping_ui.sync_servicio_description();

CREATE OR REPLACE FUNCTION shopping_ui.sync_oferta_dates()
RETURNS trigger LANGUAGE plpgsql AS $func$
BEGIN
    IF TG_TABLE_NAME='ofertarp' THEN
        IF TG_OP='INSERT' OR NEW.finicio IS DISTINCT FROM OLD.finicio THEN
            NEW.fechainicio := coalesce(NEW.finicio,NEW.fechainicio,CURRENT_DATE);
        ELSE
            NEW.finicio := NEW.fechainicio;
        END IF;
        IF TG_OP='INSERT' OR NEW.ffin IS DISTINCT FROM OLD.ffin THEN
            NEW.fechafin := NEW.ffin;
        ELSE
            NEW.ffin := NEW.fechafin;
        END IF;
    ELSE
        IF TG_OP='INSERT' OR NEW.finicio IS DISTINCT FROM OLD.finicio THEN
            NEW.fechainicio := coalesce(NEW.finicio,NEW.fechainicio,CURRENT_DATE);
        ELSE
            NEW.finicio := NEW.fechainicio;
        END IF;
        IF TG_OP='INSERT' OR NEW.ffin IS DISTINCT FROM OLD.ffin THEN
            NEW.fechafin := NEW.ffin;
        ELSE
            NEW.ffin := NEW.fechafin;
        END IF;
    END IF;
    RETURN NEW;
END;
$func$;
DROP TRIGGER IF EXISTS shopping_ui_ofertarp_dates ON public.ofertarp;
CREATE TRIGGER shopping_ui_ofertarp_dates
BEFORE INSERT OR UPDATE OF fechainicio,fechafin,finicio,ffin ON public.ofertarp
FOR EACH ROW EXECUTE FUNCTION shopping_ui.sync_oferta_dates();
DROP TRIGGER IF EXISTS shopping_ui_ofertars_dates ON public.ofertars;
CREATE TRIGGER shopping_ui_ofertars_dates
BEFORE INSERT OR UPDATE OF fechainicio,fechafin,finicio,ffin ON public.ofertars
FOR EACH ROW EXECUTE FUNCTION shopping_ui.sync_oferta_dates();
