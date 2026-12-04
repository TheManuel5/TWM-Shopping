using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Npgsql;
using TWM.API.Dtos;
using TWM.API.Models;
using TWM.API.Services;

namespace TWM.API.Controllers;

/// <summary>Administración de tablas y consultas analíticas de PostgreSQL. Solo administrador general.</summary>
[
    ApiController,
    Authorize(Roles = Roles.Admin),
    Route("api/admin/database"),
    Produces("application/json")
]
public sealed class DatabaseAdminController(
    DatabaseService database,
    StateService state,
    AccountService accounts
) : ControllerBase
{
    static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    static readonly string[] HelperFunctions =
    [
        "fn_dv_rut",
        "fn_rut_desde_numero",
        "fn_rut_valido",
        "fn_correo_valido",
        "fn_auditar_ruts",
    ];

    static string FunctionDescription(DatabaseFunctionInfoResponse function) =>
        function.Name switch
        {
            "fn_dv_rut" => "Calcula el dígito verificador de un RUN/RUT numérico.",
            "fn_rut_desde_numero" => "Forma un RUN/RUT completo a partir de su parte numérica.",
            "fn_rut_valido" => "Comprueba el formato y el dígito verificador de un RUN/RUT.",
            "fn_correo_valido" => "Comprueba que una dirección de correo tenga un formato válido.",
            "fn_auditar_ruts" => "Busca RUN/RUT incorrectos; permite corregirlos si se activa la opción.",
            "tg_validar_dv_rut" => "Valida el dígito verificador del RUN/RUT antes de guardar la fila.",
            "tg_corregir_rut" => "Normaliza el RUN/RUT al guardarlo.",
            "tg_validar_correo" => "Rechaza direcciones de correo con formato inválido.",
            "tg_categoria_sin_ciclos" => "Impide que una categoría quede dentro de su propio árbol descendiente.",
            "tg_edad_json_servicio" => "Comprueba la edad mínima configurada para un servicio.",
            "tg_oferta_unica" or "tg_exclusividad_oferta" => "Evita ofertas incompatibles o duplicadas para el mismo artículo.",
            "tg_venta_inmutable" or "tg_proteger_boleta_cerrada" => "Protege una venta cerrada frente a cambios no permitidos.",
            "tg_cliente_pendiente" or "tg_proteger_historial_cliente" => "Evita borrar clientes que aún tienen operaciones o historial asociado.",
            "tg_precedencia_precios" => "Aplica las reglas de precio y protege los detalles de ventas ya pagadas.",
            "tg_barrera_etaria" => "Impide contratar un servicio si no se cumple la edad mínima.",
            "tg_descuento_frecuencia" => "Aplica el descuento que corresponde según la frecuencia de compra.",
            "tg_incentivo_inactividad" => "Aplica el incentivo asociado a la inactividad del cliente.",
            "tg_calculo_total_factura" => "Recalcula los importes de la venta a partir de sus detalles.",
            "tg_calculo_dinamico_envio" => "Calcula el importe del envío usando los datos de la operación.",
            "tg_envio_recalcular_venta" => "Recalcula los importes de la venta cuando cambia el coste de envío.",
            "tg_proteger_variante_cotizada" => "Protege una variante de producto utilizada en una cotización.",
            "tg_proteger_direccion_utilizada" => "Evita cambios incompatibles en direcciones que ya están en uso.",
            "tg_ocultar_stock_cero" => "Actualiza la visibilidad del producto cuando cambia su stock.",
            "tg_descuento_stock" => "Actualiza el stock después de cambiar los detalles de una compra.",
            "tg_ocultar_inactivos" => "Actualiza la visibilidad de artículos que pasan a estar inactivos.",
            "tg_alerta_stock" => "Comprueba el stock y actualiza las alertas asociadas.",
            "tg_total_contratacion" => "Mantiene el total de la venta al cambiar los servicios contratados.",
            "tg_cancelar_venta" => "Propaga la cancelación a los elementos asociados a la venta.",
            "tg_fecha_automatica_venta" => "Mantiene las fechas relacionadas con los detalles de la venta.",
            "tg_verificar_cotizacion" => "Valida los datos y el estado de una cotización antes de guardarla.",
            "tg_contexto_pregunta" => "Comprueba que la pregunta corresponda al producto o servicio indicado.",
            "tg_contexto_mensaje" => "Comprueba que el mensaje corresponda a la conversación indicada.",
            "tg_proteger_tiempo_mensaje" => "Protege el orden temporal de mensajes y preguntas.",
            "tg_validar_calificacion" => "Valida la calificación y su relación con la operación correspondiente.",
            "tg_inactividad_servicio" => "Actualiza el estado del servicio según su actividad reciente.",
            "tg_registrar_fecha_venta" => "Registra la fecha de la venta al crearla.",
            "tg_region_validar" or "tg_provincia_validar" or "tg_comuna_validar" =>
                "Impide registrar una superficie igual o inferior a cero.",
            "tg_cliente_validar" or "tg_emprendedor_validar" =>
                "Rechaza fechas de nacimiento futuras y contraseñas con hash inválido.",
            "tg_direccion_validar" => "Impide registrar una dirección con número igual o inferior a cero.",
            "tg_envio_validar" => "Valida fechas, coste y dimensiones del envío.",
            "tg_venta_validar" => "Valida que los importes de la venta estén dentro de sus rangos permitidos.",
            "tg_mediopago_validar" => "Comprueba que los últimos cuatro dígitos de la tarjeta estén entre 0000 y 9999.",
            "tg_oferta_validar" or "tg_servicio_validar" or "tg_poseer_validar" =>
                "Impide guardar precios negativos.",
            "tg_caracteristicas_validar" => "Impide registrar un peso negativo para las características del producto.",
            "tg_calificacion_validar" => "Exige que la puntuación esté entre 1 y 5.",
            "tg_devolucion_validar" => "Impide registrar un importe de devolución negativo.",
            "tg_correo_validar" => "Rechaza correos que no tengan un formato válido.",
            "tg_ofrecerp_validar" => "Valida que el stock no sea negativo y que las fechas de oferta sean coherentes.",
            "tg_ofrecers_validar" or "tg_ofertarp_validar" or "tg_ofertars_validar" =>
                "Comprueba que la fecha final de la oferta no sea anterior a la inicial.",
            "tg_categoria_validar" => "Impide que la jerarquía de categorías forme ciclos.",
            "sync_producto_description" or "sync_servicio_description" =>
                "Sincroniza la descripción usada por la aplicación con la columna original.",
            "sync_oferta_dates" => "Sincroniza las fechas de inicio y término de la oferta.",
            "sync_comprar_to_entrega" => "Mantiene sincronizada la compra de la aplicación con la relación entregada.",
            "sync_contratar_to_entrega" => "Mantiene sincronizada la contratación con la relación entregada.",
            "sync_desearp_to_entrega" => "Mantiene sincronizada la lista de deseos con la relación entregada.",
            "sync_company_address" => "Mantiene sincronizada la empresa asociada a la dirección.",
            _ when function.TriggerOnly => TriggerFallback(function),
            _ => "Función auxiliar de la base de datos.",
        };

    static string TriggerFallback(DatabaseFunctionInfoResponse function)
    {
        var binding = function.TriggerBindings.FirstOrDefault();
        return binding is null
            ? "Se ejecuta automáticamente cuando la base de datos activa este trigger."
            : $"Se ejecuta al realizar {string.Join(", ", binding.Events)} en la tabla {binding.Table}.";
    }

    [HttpPut("accounts/{rut}/password")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Password(
        string rut,
        AdminPasswordRequest request,
        CancellationToken ct
    )
    {
        await accounts.ResetPassword(rut, request.Next, ct);
        return NoContent();
    }

    [HttpGet("tables")]
    [ProducesResponseType<IReadOnlyList<TableInfoResponse>>(StatusCodes.Status200OK)]
    public async Task<IReadOnlyList<TableInfoResponse>> Tables(CancellationToken ct)
    {
        await using var c = await database.Open(ct);
        var rows = await RelationalStore.Query(
            c,
            null,
            "SELECT jsonb_build_object('name',table_name)::text FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name",
            ct
        );
        return rows.Select(row => new TableInfoResponse(StateService.Text(row, "name"))).ToList();
    }

    /// <summary>Lee hasta 500 filas. Las columnas dependen de la tabla, por eso las filas viajan como JSON; nunca incluye passwd.</summary>
    [HttpGet("tables/{table}")]
    [ProducesResponseType<JsonArray>(StatusCodes.Status200OK)]
    public async Task<JsonArray> Read(string table, int limit = 100, CancellationToken ct = default)
    {
        await using var c = await database.Open(ct);
        var rows = await RelationalStore.Query(
            c,
            null,
            "SELECT (value-'passwd')::text FROM public.fn_crud_select(@table,'{}'::jsonb,@limit) AS t(value)",
            ct,
            ("table", table),
            ("limit", Math.Clamp(limit, 1, 500))
        );
        return rows;
    }

    [HttpPost("tables/{table}")]
    [ProducesResponseType<StatusResponse>(StatusCodes.Status200OK)]
    public Task<StatusResponse> Create(
        string table,
        TableMutationRequest request,
        CancellationToken ct
    ) => Mutate(table, "insert", request, ct);

    [HttpPut("tables/{table}")]
    [ProducesResponseType<StatusResponse>(StatusCodes.Status200OK)]
    public Task<StatusResponse> Update(
        string table,
        TableMutationRequest request,
        CancellationToken ct
    ) => Mutate(table, "update", request, ct);

    [HttpDelete("tables/{table}")]
    [ProducesResponseType<StatusResponse>(StatusCodes.Status200OK)]
    public Task<StatusResponse> Delete(
        string table,
        [FromBody] TableMutationRequest request,
        CancellationToken ct
    ) => Mutate(table, "delete", request, ct);

    async Task<StatusResponse> Mutate(
        string table,
        string action,
        TableMutationRequest request,
        CancellationToken ct
    )
    {
        var isClientUpdate =
            action == "update" && table.Equals("cliente", StringComparison.OrdinalIgnoreCase);
        if (isClientUpdate)
        {
            if (request.Fields.Any(pair => pair.Key.Equals("run", StringComparison.OrdinalIgnoreCase)))
                throw new ArgumentException("El RUN del cliente es inmutable.");
            if (request.Fields.Any(pair => pair.Key.Equals("passwd", StringComparison.OrdinalIgnoreCase)))
                throw new ArgumentException("Cambia la contraseña desde la opción de restablecimiento de contraseña.");
        }

        var passwordField = request.Fields.FirstOrDefault(pair =>
            pair.Key.Equals("passwd", StringComparison.OrdinalIgnoreCase)
        );
        if (passwordField.Key != null && action == "update")
            throw new ArgumentException("Cambia la contraseña desde la opción de restablecimiento de contraseña.");
        if (passwordField.Key is { } passwordKey && passwordField.Value is JsonNode password)
        {
            var raw = password.ToString();
            if (System.Text.Encoding.UTF8.GetByteCount(raw) is < 8 or > 72)
                throw new ArgumentException("La contraseña debe tener entre 8 y 72 bytes.");
            request.Fields[passwordKey] = BCrypt.Net.BCrypt.HashPassword(raw, 12);
        }
        await using var c = await database.Open(ct);
        await using var tx = await c.BeginTransactionAsync(ct);
        await state.Lock(c, tx, ct);
        if (isClientUpdate)
        {
            var run = request.Key?.FirstOrDefault(pair =>
                pair.Key.Equals("run", StringComparison.OrdinalIgnoreCase)
            ).Value?.ToString();
            if (string.IsNullOrWhiteSpace(run))
                throw new ArgumentException("Indica el RUN del cliente en la clave.");
            await RelationalStore.Exec(
                c,
                tx,
                "SELECT public.fn_crud_update_cliente_parcial(@run::varchar(10),@fields::jsonb)",
                ct,
                ("run", run),
                ("fields", request.Fields.ToJsonString())
            );
        }
        else if (action == "insert")
        {
            await RelationalStore.Insert(c, tx, table, request.Fields, ct);
        }
        else if (action == "update")
            await RelationalStore.Update(
                c,
                tx,
                table,
                request.Key ?? new JsonObject(),
                request.Fields,
                ct
            );
        else
            await RelationalStore.Delete(
                c,
                tx,
                table,
                request.Key ?? new JsonObject(),
                ct
            );
        await state.Bump(c, tx, ct);
        await tx.CommitAsync(ct);
        return new StatusResponse("ok");
    }

    [HttpGet("functions")]
    [ProducesResponseType<IReadOnlyList<DatabaseFunctionInfoResponse>>(StatusCodes.Status200OK)]
    public async Task<IReadOnlyList<DatabaseFunctionInfoResponse>> Functions(CancellationToken ct)
    {
        await using var c = await database.Open(ct);
        var rows = await RelationalStore.Query(
            c,
            null,
            """
            SELECT jsonb_build_object(
                'id',p.oid::text,
                'name',p.proname,
                'arguments',pg_get_function_arguments(p.oid),
                'returns',pg_get_function_result(p.oid),
                'volatility',CASE p.provolatile WHEN 'i' THEN 'immutable' WHEN 's' THEN 'stable' ELSE 'volatile' END,
                'triggerOnly',p.prorettype='trigger'::regtype,
                'triggerTables',coalesce((
                    SELECT jsonb_agg(DISTINCT rel.relname)
                    FROM pg_trigger trigger_row
                    JOIN pg_class rel ON rel.oid=trigger_row.tgrelid
                    JOIN pg_namespace rel_ns ON rel_ns.oid=rel.relnamespace
                    WHERE trigger_row.tgfoid=p.oid AND NOT trigger_row.tgisinternal
                      AND rel_ns.nspname='public' AND rel.relkind IN ('r','p')
                ),'[]'::jsonb),
                'triggerBindings',coalesce((
                    SELECT jsonb_agg(jsonb_build_object(
                        'trigger',trigger_row.tgname,
                        'table',rel.relname,
                        'events',(
                            SELECT jsonb_agg(event_row.operation ORDER BY event_row.ordinal)
                            FROM (VALUES
                                (1,'INSERT',(trigger_row.tgtype::int & 4)<>0),
                                (2,'DELETE',(trigger_row.tgtype::int & 8)<>0),
                                (3,'UPDATE',(trigger_row.tgtype::int & 16)<>0),
                                (4,'TRUNCATE',(trigger_row.tgtype::int & 32)<>0)
                            ) AS event_row(ordinal,operation,enabled)
                            WHERE event_row.enabled
                        )
                    ) ORDER BY rel.relname,trigger_row.tgname)
                    FROM pg_trigger trigger_row
                    JOIN pg_class rel ON rel.oid=trigger_row.tgrelid
                    JOIN pg_namespace rel_ns ON rel_ns.oid=rel.relnamespace
                    WHERE trigger_row.tgfoid=p.oid AND NOT trigger_row.tgisinternal
                      AND rel_ns.nspname='public' AND rel.relkind IN ('r','p')
                ),'[]'::jsonb),
                'parameters',(
                    SELECT coalesce(jsonb_agg(jsonb_build_object(
                        'name',coalesce(p.proargnames[a.n],'parametro_'||a.n),
                        'type',format_type(a.t,NULL),
                        'optional',a.n>p.pronargs-p.pronargdefaults
                    ) ORDER BY a.n),'[]'::jsonb)
                    FROM unnest(p.proargtypes::oid[]) WITH ORDINALITY a(t,n)
                )
            )::text
            FROM pg_proc p
            JOIN pg_namespace n ON n.oid=p.pronamespace
            WHERE p.prokind='f' AND (
                (n.nspname='public' AND p.proname=ANY(@helpers))
                OR EXISTS (
                    SELECT 1 FROM pg_trigger trigger_row
                    JOIN pg_class rel ON rel.oid=trigger_row.tgrelid
                    JOIN pg_namespace rel_ns ON rel_ns.oid=rel.relnamespace
                    WHERE trigger_row.tgfoid=p.oid AND NOT trigger_row.tgisinternal
                      AND rel_ns.nspname='public' AND rel.relkind IN ('r','p')
                )
            )
            ORDER BY (p.prorettype='trigger'::regtype),p.proname,p.oid
            """,
            ct,
            ("helpers", HelperFunctions)
        );
        return (rows.Deserialize<List<DatabaseFunctionInfoResponse>>(Web) ?? [])
            .Select(function => function with { Description = FunctionDescription(function) })
            .ToList();
    }

    [HttpGet("functions/{id}/trigger-sample")]
    [ProducesResponseType<DatabaseTriggerSampleResponse>(StatusCodes.Status200OK)]
    public async Task<DatabaseTriggerSampleResponse> TriggerSample(
        string id,
        string trigger,
        string table,
        CancellationToken ct
    )
    {
        if (!uint.TryParse(id, out var oid))
            throw new ArgumentException("Trigger desconocido.");

        await using var c = await database.Open(ct);
        return await LoadTriggerSample(c, oid, trigger, table, ct);
    }

    [HttpPost("functions/{id}/trigger-demo")]
    [ProducesResponseType<JsonObject>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status400BadRequest)]
    public async Task<JsonObject> RunTriggerDemo(
        string id,
        string trigger,
        string table,
        DatabaseTriggerDemoRequest request,
        CancellationToken ct
    )
    {
        if (!uint.TryParse(id, out var oid))
            throw new ArgumentException("Trigger desconocido.");

        await using var c = await database.Open(ct);
        await using var tx = await c.BeginTransactionAsync(ct);
        try
        {
            var sample = await LoadTriggerSample(c, oid, trigger, table, ct, tx);
            if (!sample.Available)
                throw new ArgumentException(sample.Message);
            if (!JsonNode.DeepEquals(sample.Key, request.Key))
                throw new ArgumentException("La clave debe corresponder al ejemplo cargado.");
            if (!SameKeys(sample.Data, request.Data))
                throw new ArgumentException("Mantén los campos de ejemplo preparados para esta prueba.");

            var tableName = sample.Table;
            var operation = sample.Operation.ToLowerInvariant();
            var call = operation switch
            {
                "update" => "shopping_ui.crud_update_row(@table,@key::jsonb,@data::jsonb)",
                "delete" => "shopping_ui.crud_delete_row(@table,@key::jsonb)",
                "insert" => "shopping_ui.crud_insert_row(@table,@data::jsonb)",
                _ => throw new ArgumentException("No existe una demostración segura para este trigger."),
            };
            var values = new List<(string, object)> { ("table", tableName) };
            if (operation is "update" or "delete")
                values.Add(("key", request.Key.ToJsonString()));
            if (operation is "update" or "insert")
                values.Add(("data", request.Data.ToJsonString()));

            JsonNode? response;
            try
            {
                var resultRows = await RelationalStore.Query(
                    c,
                    tx,
                    $"SELECT ({call} - 'passwd')::text",
                    ct,
                    values.ToArray()
                );
                response = resultRows.FirstOrDefault()?.DeepClone();
            }
            catch (PostgresException error)
            {
                // Rechazos de negocio también son una respuesta válida del trigger de demostración.
                response = new JsonObject
                {
                    ["aceptado"] = false,
                    ["mensaje"] = error.MessageText,
                    ["codigo"] = error.SqlState,
                };
            }
            var result = new JsonObject
            {
                ["trigger"] = sample.Trigger,
                ["table"] = sample.Table,
                ["operation"] = sample.Operation,
                ["respuesta"] = response,
                ["cambiosGuardados"] = false,
            };
            await tx.RollbackAsync(ct);
            return result;
        }
        catch
        {
            if (tx.Connection != null)
                await tx.RollbackAsync(CancellationToken.None);
            throw;
        }
    }

    static async Task<DatabaseTriggerSampleResponse> LoadTriggerSample(
        NpgsqlConnection c,
        uint oid,
        string trigger,
        string table,
        CancellationToken ct,
        NpgsqlTransaction? tx = null
    )
    {
        var metadataRows = await RelationalStore.Query(
            c,
            tx,
            """
            SELECT jsonb_build_object(
                'table',rel.relname,
                'trigger',tr.tgname,
                'hasInsert',(tr.tgtype::int & 4)<>0,
                'hasDelete',(tr.tgtype::int & 8)<>0,
                'hasUpdate',(tr.tgtype::int & 16)<>0,
                'rowLevel',(tr.tgtype::int & 1)<>0,
                'updateColumns',coalesce((
                    SELECT jsonb_agg(a.attname ORDER BY x.ordinality)
                    FROM unnest(tr.tgattr::smallint[]) WITH ORDINALITY x(attnum,ordinality)
                    JOIN pg_attribute a ON a.attrelid=rel.oid AND a.attnum=x.attnum
                    WHERE a.attnum>0 AND NOT a.attisdropped
                ),'[]'::jsonb),
                'primaryColumns',coalesce((
                    SELECT jsonb_agg(a.attname ORDER BY x.ordinality)
                    FROM pg_index i
                    CROSS JOIN LATERAL unnest(i.indkey::smallint[]) WITH ORDINALITY x(attnum,ordinality)
                    JOIN pg_attribute a ON a.attrelid=rel.oid AND a.attnum=x.attnum
                    WHERE i.indrelid=rel.oid AND i.indisprimary AND x.ordinality<=i.indnkeyatts
                ),'[]'::jsonb),
                'insertOmitColumns',coalesce((
                    SELECT jsonb_agg(a.attname)
                    FROM pg_attribute a
                    LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
                    WHERE a.attrelid=rel.oid AND a.attnum>0 AND NOT a.attisdropped
                      AND (a.attgenerated<>'' OR a.attidentity<>'' OR pg_get_expr(d.adbin,d.adrelid) LIKE 'nextval(%')
                ),'[]'::jsonb),
                'operation',CASE
                    WHEN (tr.tgtype::int & 16)<>0 THEN 'UPDATE'
                    WHEN (tr.tgtype::int & 8)<>0 THEN 'DELETE'
                    WHEN (tr.tgtype::int & 4)<>0 THEN 'INSERT'
                    ELSE 'UNSUPPORTED'
                END
            )::text
            FROM pg_trigger tr
            JOIN pg_class rel ON rel.oid=tr.tgrelid
            JOIN pg_namespace rel_ns ON rel_ns.oid=rel.relnamespace
            WHERE tr.tgfoid=@oid::oid AND tr.tgname=@trigger AND rel.relname=@table
              AND rel_ns.nspname='public' AND rel.relkind IN ('r','p') AND NOT tr.tgisinternal
            """,
            ct,
            ("oid", (long)oid),
            ("trigger", trigger),
            ("table", table)
        );
        var metadata = metadataRows.FirstOrDefault()
            ?? throw new ArgumentException("El trigger seleccionado no está asociado a esa tabla.");
        var functionName = await FunctionName(c, oid, tx, ct);
        var operation = StateService.Text(metadata, "operation");
        var primaryColumns = StateService.Rows(metadata["primaryColumns"])
            .Select(column => column?.ToString() ?? "")
            .Where(column => column.Length > 0)
            .ToArray();
        var empty = new DatabaseTriggerSampleResponse(
            trigger,
            table,
            operation,
            false,
            "No se pudo preparar una prueba automática para este trigger.",
            new JsonObject(),
            new JsonObject()
        );
        if (!metadata["rowLevel"]!.GetValue<bool>() || primaryColumns.Length == 0 || operation == "UNSUPPORTED")
            return empty with { Message = "La tabla no tiene una clave principal o el trigger no es por fila." };

        var quotedTable = StateService.Text(metadata, "table").Replace("\"", "\"\"");
        var rowRows = await RelationalStore.Query(
            c,
            tx,
            $"SELECT (to_jsonb(t)-'passwd')::text FROM public.\"{quotedTable}\" t LIMIT 1",
            ct
        );
        var row = rowRows.FirstOrDefault() as JsonObject;
        if (row is null)
            return empty with { Message = $"No hay filas de ejemplo en la tabla {table}." };

        var key = new JsonObject();
        foreach (var column in primaryColumns)
            if (row.TryGetPropertyValue(column, out var value))
                key[column] = value?.DeepClone();
        if (key.Count != primaryColumns.Length)
            return empty with { Message = "No se pudieron leer todos los campos de la clave de ejemplo." };

        var data = new JsonObject();
        if (operation == "UPDATE")
        {
            var candidateColumns = StateService.Rows(metadata["updateColumns"])
                .Select(column => column?.ToString() ?? "")
                .Where(column => column.Length > 0)
                .ToArray();
            if (candidateColumns.Length == 0)
                candidateColumns = row
                    .Select(pair => pair.Key)
                    .Where(column => !primaryColumns.Contains(column, StringComparer.Ordinal)
                        && !column.Equals("passwd", StringComparison.OrdinalIgnoreCase))
                    .ToArray();
            var candidate = candidateColumns.FirstOrDefault(column =>
                !primaryColumns.Contains(column, StringComparer.Ordinal)
                && !column.Equals("passwd", StringComparison.OrdinalIgnoreCase)
                && row.ContainsKey(column)
            );
            if (candidate is null)
                return empty with { Message = "No hay un campo editable de ejemplo para activar el trigger." };
            data[candidate] = row[candidate]?.DeepClone();
        }
        else if (operation == "INSERT")
        {
            var omitted = StateService.Rows(metadata["insertOmitColumns"])
                .Select(column => column?.ToString() ?? "")
                .ToHashSet(StringComparer.Ordinal);
            foreach (var pair in row)
                if (!omitted.Contains(pair.Key) && !pair.Key.Equals("passwd", StringComparison.OrdinalIgnoreCase))
                    data[pair.Key] = pair.Value?.DeepClone();
            if (data.Count == 0)
                return empty with { Message = "No hay datos seguros para crear una fila temporal de ejemplo." };
        }

        var eventFlags = new List<string>();
        if (metadata["hasInsert"]!.GetValue<bool>()) eventFlags.Add("INSERT");
        if (metadata["hasUpdate"]!.GetValue<bool>()) eventFlags.Add("UPDATE");
        if (metadata["hasDelete"]!.GetValue<bool>()) eventFlags.Add("DELETE");
        var description = FunctionDescription(new DatabaseFunctionInfoResponse(
            oid.ToString(), functionName, "", "", "", "", true, [table],
            [new DatabaseTriggerBindingResponse(trigger, table, eventFlags)], []
        ));
        return new DatabaseTriggerSampleResponse(
            trigger,
            table,
            operation,
            true,
            description,
            key,
            data
        );
    }

    static async Task<string> FunctionName(
        NpgsqlConnection c,
        uint oid,
        NpgsqlTransaction? tx,
        CancellationToken ct
    )
    {
        var rows = await RelationalStore.Query(
            c,
            tx,
            "SELECT jsonb_build_object('name',p.proname)::text FROM pg_proc p WHERE p.oid=@oid::oid",
            ct,
            ("oid", (long)oid)
        );
        return StateService.Text(rows.FirstOrDefault(), "name");
    }

    static bool SameKeys(JsonObject left, JsonObject right) =>
        left.Count == right.Count && left.All(pair => right.ContainsKey(pair.Key));

    [HttpPost("functions/{id}")]
    [ProducesResponseType<JsonArray>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status400BadRequest)]
    public async Task<JsonArray> ExecuteFunction(
        string id,
        [FromBody] JsonArray arguments,
        CancellationToken ct
    )
    {
        if (!uint.TryParse(id, out var oid))
            throw new ArgumentException("Función desconocida.");

        await using var c = await database.Open(ct);
        await using var tx = await c.BeginTransactionAsync(ct);
        try
        {
            var functions = await RelationalStore.Query(
                c,
                tx,
                "SELECT jsonb_build_object('name',p.proname,'types',oidvectortypes(p.proargtypes),'count',p.pronargs,'defaults',p.pronargdefaults,'names',to_jsonb(p.proargnames),'triggerOnly',p.prorettype='trigger'::regtype)::text FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.oid=@oid::oid AND p.prokind='f' AND p.proname=ANY(@helpers)",
                ct,
                ("oid", (long)oid),
                ("helpers", HelperFunctions)
            );
            var functionInfo = functions.FirstOrDefault()
                ?? throw new ArgumentException("Función no permitida.");

            var count = (int)StateService.Number(functionInfo, "count");
            var required = count - (int)StateService.Number(functionInfo, "defaults");
            if (arguments.Count < required || arguments.Count > count)
                throw new ArgumentException("Completa los parámetros requeridos.");

            var types = StateService
                .Text(functionInfo, "types")
                .Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
            var allowed = new HashSet<string>
            {
                "integer", "smallint", "bigint", "text", "character varying", "character",
                "date", "timestamp without time zone", "timestamp with time zone", "interval",
                "numeric", "boolean", "json", "jsonb", "integer[]", "smallint[]", "bigint[]",
                "text[]", "character varying[]", "boolean[]", "numeric[]",
            };
            if (types.Any(type => !allowed.Contains(type)))
                throw new ArgumentException("La firma de esta función no está disponible en el ejecutor.");

            var names = StateService.Rows(functionInfo["names"]);
            var calls = new List<string>();
            var values = new List<(string, object)>();
            for (var i = 0; i < arguments.Count; i++)
            {
                var argument = arguments[i];
                if (argument == null || argument is JsonValue && argument.ToString() == "")
                {
                    if (i < required)
                        throw new ArgumentException(
                            "Completa el parámetro requerido: " + names[i]
                        );
                    continue;
                }

                var name = (names[i]?.ToString() ?? $"parametro_{i + 1}").Replace("\"", "\"\"");
                var type = types[i];
                var expression = type.EndsWith("[]", StringComparison.Ordinal)
                    ? $"ARRAY(SELECT jsonb_array_elements_text(CAST(@a{i} AS jsonb)))::{type}"
                    : $"CAST(@a{i} AS {type})";
                calls.Add($"\"{name}\" => {expression}");
                values.Add(
                    ("a" + i, argument is JsonObject or JsonArray ? argument.ToJsonString() : argument.ToString())
                );
            }

            var functionName = StateService.Text(functionInfo, "name").Replace("\"", "\"\"");
            var sql =
                $"SELECT coalesce((CASE WHEN jsonb_typeof(to_jsonb(result))='object' THEN to_jsonb(result)-'passwd' ELSE to_jsonb(result) END),'null'::jsonb)::text FROM public.\"{functionName}\"({string.Join(',', calls)}) AS result LIMIT 500";
            var result = await RelationalStore.Query(c, tx, sql, ct, values.ToArray());

            // El panel ejecuta funciones dentro de una transacción de demostración y revierte sus escrituras.
            await tx.RollbackAsync(ct);
            return result;
        }
        catch
        {
            if (tx.Connection != null)
                await tx.RollbackAsync(CancellationToken.None);
            throw;
        }
    }

    [HttpGet("queries")]
    [ProducesResponseType<IReadOnlyList<QueryInfoResponse>>(StatusCodes.Status200OK)]
    public async Task<IReadOnlyList<QueryInfoResponse>> Queries(CancellationToken ct)
    {
        await using var c = await database.Open(ct);
        var rows = await RelationalStore.Query(
            c,
            null,
            "SELECT jsonb_build_object('id',p.oid::text,'name',p.proname,'arguments',pg_get_function_arguments(p.oid),'returns',pg_get_function_result(p.oid),'parameters',(SELECT coalesce(jsonb_agg(jsonb_build_object('name',coalesce(p.proargnames[a.n], 'parametro_'||a.n),'type',format_type(a.t,NULL),'optional',a.n>p.pronargs-p.pronargdefaults)),'[]'::jsonb) FROM unnest(p.proargtypes::oid[]) WITH ORDINALITY a(t,n)))::text FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'fn_%' AND p.provolatile='s' AND p.proname NOT LIKE 'fn_crud_%' ORDER BY p.proname",
            ct
        );
        return rows.Deserialize<List<QueryInfoResponse>>(Web) ?? [];
    }

    /// <summary>Ejecuta una función analítica. Recibe los parámetros en orden; las columnas del resultado dependen de la función.</summary>
    [HttpPost("queries/{id}")]
    [ProducesResponseType<JsonArray>(StatusCodes.Status200OK)]
    [ProducesResponseType<ErrorResponse>(StatusCodes.Status400BadRequest)]
    public async Task<JsonArray> Query(
        string id,
        [FromBody] JsonArray arguments,
        CancellationToken ct
    )
    {
        if (!uint.TryParse(id, out var oid))
            throw new ArgumentException("Consulta desconocida.");
        await using var c = await database.Open(ct);
        var functions = await RelationalStore.Query(
            c,
            null,
            "SELECT jsonb_build_object('name',p.proname,'types',oidvectortypes(p.proargtypes),'count',p.pronargs,'defaults',p.pronargdefaults,'names',to_jsonb(p.proargnames))::text FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.oid=@oid::oid AND p.provolatile='s' AND p.proname NOT LIKE 'fn_crud_%'",
            ct,
            ("oid", (long)oid)
        );
        var f = functions.FirstOrDefault() ?? throw new ArgumentException("Consulta no permitida.");
        var count = (int)StateService.Number(f, "count");
        var required = count - (int)StateService.Number(f, "defaults");
        if (arguments.Count < required || arguments.Count > count)
            throw new ArgumentException("Completa los parámetros requeridos.");
        var types = StateService
            .Text(f, "types")
            .Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        var allowed = new HashSet<string>
        {
            "integer",
            "text",
            "character varying",
            "date",
            "numeric",
            "bigint",
            "boolean",
            "jsonb",
            "text[]",
            "integer[]",
            "character varying[]",
        };
        if (types.Any(t => !allowed.Contains(t)))
            throw new ArgumentException("Firma no soportada por este formulario.");
        var calls = new List<string>();
        var values = new List<(string, object)>();
        for (var i = 0; i < arguments.Count; i++)
        {
            var arg = arguments[i];
            if (arg == null || arg is JsonValue && arg.ToString() == "")
            {
                if (i < required)
                    throw new ArgumentException(
                        "Completa el parámetro requerido: " + StateService.Rows(f["names"])[i]
                    );
                continue;
            }
            var name = StateService.Rows(f["names"])[i]!.ToString().Replace("\"", "\"\"");
            var type = types[i];
            string expression;
            if (type.EndsWith("[]"))
            {
                if (arg is not JsonArray)
                    throw new ArgumentException("Los parámetros de lista deben ser arreglos JSON.");
                expression =
                    $"ARRAY(SELECT jsonb_array_elements_text(CAST(@a{i} AS jsonb)))::{type}";
            }
            else
                expression = $"CAST(@a{i} AS {type})";
            calls.Add($"\"{name}\" => {expression}");
            values.Add(
                ("a" + i, arg is JsonObject or JsonArray ? arg.ToJsonString() : arg.ToString())
            );
        }
        var function = StateService.Text(f, "name").Replace("\"", "\"\"");
        var sql =
            $"SELECT (CASE WHEN jsonb_typeof(to_jsonb(result))='object' THEN to_jsonb(result)-'passwd' ELSE jsonb_build_object('resultado',to_jsonb(result)) END)::text FROM public.\"{function}\"({string.Join(',', calls)}) AS result";
        return await RelationalStore.Query(c, null, sql, ct, values.ToArray());
    }
}
