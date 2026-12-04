using Npgsql;

namespace TWM.API.Services;

public sealed class DatabaseService(IConfiguration config)
{
    public async Task<NpgsqlConnection> Open(CancellationToken ct = default)
    {
        var c = new NpgsqlConnection(
            config.GetConnectionString("PostgreConnection")
                ?? throw new InvalidOperationException("Configura PostgreSQL en .env.")
        );
        try
        {
            await c.OpenAsync(ct);
            return c;
        }
        catch
        {
            await c.DisposeAsync();
            throw;
        }
    }

    /// <summary>Comprueba el esquema sin crear ni modificar objetos al arrancar la API.</summary>
    public async Task ValidateInstalledSchema(CancellationToken ct = default)
    {
        await using var c = await Open(ct);
        await using var command = new NpgsqlCommand(
            """
            SELECT
                to_regclass('twm_meta.schema_migrations') IS NOT NULL
                AND EXISTS (SELECT 1 FROM twm_meta.schema_migrations WHERE version = '002_twm_app_support')
                AND EXISTS (SELECT 1 FROM twm_meta.schema_migrations WHERE version = '004_app_compatibility')
                AND EXISTS (SELECT 1 FROM twm_meta.schema_migrations WHERE version = '005_password_crud')
                AND EXISTS (SELECT 1 FROM twm_meta.schema_migrations WHERE version = '006_delivered_crud_defaults')
                AND EXISTS (SELECT 1 FROM twm_meta.schema_migrations WHERE version = '007_delivered_relations')
                AND to_regclass('shopping_ui.state_version') IS NOT NULL
                AND to_regclass('public.cotizacion') IS NOT NULL
                AND to_regprocedure('public.fn_crud_select(text,jsonb,integer)') IS NOT NULL
                AND to_regprocedure('public.fn_crud_update_cliente_parcial(character varying,jsonb)') IS NOT NULL
            """,
            c
        );
        if (await command.ExecuteScalarAsync(ct) is not true)
            throw new InvalidOperationException(
                "Faltan migraciones de TWM. Carga primero los cuatro SQL entregados y ejecuta "
                    + "backend/scripts/Apply-DatabaseMigrations.ps1; el arranque de la API no modifica la base."
            );
    }
}
