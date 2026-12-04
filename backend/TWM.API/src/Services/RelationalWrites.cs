using System.Text.Json.Nodes;
using System.Globalization;
using System.Text;
using Npgsql;
using static TWM.API.Services.StateService;

namespace TWM.API.Services;

public sealed partial class RelationalStore
{
    static readonly HashSet<string> InsertArgumentTypes =
    [
        "integer", "smallint", "bigint", "text", "character varying", "character",
        "date", "timestamp without time zone", "timestamp with time zone", "interval",
        "numeric", "boolean", "json", "jsonb", "integer[]", "smallint[]", "bigint[]",
        "text[]", "character varying[]", "boolean[]", "numeric[]",
    ];

    static string CrudFunctionStem(string table)
    {
        var decomposed = table.Normalize(NormalizationForm.FormD);
        var plain = new string(
            decomposed
                .Where(character => CharUnicodeInfo.GetUnicodeCategory(character) != UnicodeCategory.NonSpacingMark)
                .ToArray()
        ).ToLowerInvariant();
        if (!System.Text.RegularExpressions.Regex.IsMatch(plain, "^[a-z0-9_]+$"))
            throw new ArgumentException("Nombre de tabla no válido.");
        return plain;
    }

    static string[] CrudFunctionNames(string table, string action)
    {
        var stem = CrudFunctionStem(table);
        var aliases = table.ToLowerInvariant() switch
        {
            "pregunta" => new[] { "preguntas" },
            "mensajeria" => new[] { "mesajeria" },
            _ => [],
        };
        return new[] { stem }.Concat(aliases).Distinct(StringComparer.OrdinalIgnoreCase)
            .Select(name => $"fn_crud_{action}_{name}").ToArray();
    }

    static string QuoteIdentifier(string value) => "\"" + value.Replace("\"", "\"\"") + "\"";

    static string CastArgument(string parameterName, string type) =>
        type.EndsWith("[]", StringComparison.Ordinal)
            ? $"ARRAY(SELECT jsonb_array_elements_text(CAST(@{parameterName} AS jsonb)))::{type}"
            : $"CAST(@{parameterName} AS {type})";

    static async Task<JsonNode> CrudFunctionMetadata(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        string table,
        string action,
        CancellationToken ct
    )
    {
        var functions = await Query(
            c,
            tx,
            """
            SELECT jsonb_build_object(
                'name',p.proname,
                'resultTable',coalesce(target.relname,''),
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
            LEFT JOIN pg_type result_type ON result_type.oid=p.prorettype
            LEFT JOIN pg_class target ON target.oid=result_type.typrelid
            WHERE n.nspname='public' AND p.prokind='f'
              AND p.proname=ANY(@functions::text[])
            ORDER BY array_position(@functions::text[],p.proname),
                CASE
                    WHEN p.proargnames[1]='p_datos' AND format_type(p.proargtypes[0],NULL)='jsonb' THEN 0
                    WHEN p.pronargs=2 AND p.proargnames[1]='p_clave' AND p.proargnames[2]='p_cambios'
                        AND format_type(p.proargtypes[0],NULL)='jsonb' AND format_type(p.proargtypes[1],NULL)='jsonb' THEN 0
                    WHEN p.pronargs=1 AND p.proargnames[1]='p_clave' AND format_type(p.proargtypes[0],NULL)='jsonb' THEN 0
                    ELSE 1
                END,
                CASE WHEN EXISTS (
                    SELECT 1 FROM unnest(p.proargtypes::oid[]) WITH ORDINALITY AS arg(t,n)
                    WHERE coalesce(p.proargnames[arg.n],'')='p_passwd' AND format_type(arg.t,NULL)='text'
                ) THEN 0 ELSE 1 END,p.oid
            LIMIT 1
            """,
            ct,
            ("functions", CrudFunctionNames(table, action))
        );
        return functions.FirstOrDefault()
            ?? throw new InvalidOperationException(
                $"La base de datos no contiene una función CRUD {action} para {table}."
            );
    }

    /// <summary>Invoca fn_crud_insert_<tabla>, admitiendo tanto las firmas JSONB del esquema actual como las firmas por columnas de la entrega.</summary>
    public static async Task Insert(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        string table,
        JsonObject fields,
        CancellationToken ct
    )
    {
        var functionNames = CrudFunctionNames(table, "insert");
        var functions = await Query(
            c,
            tx,
            """
            SELECT jsonb_build_object(
                'name',p.proname,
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
            WHERE n.nspname='public' AND p.prokind='f' AND p.proname=ANY(@functions::text[])
            ORDER BY array_position(@functions::text[],p.proname),
                CASE WHEN p.proargnames[1]='p_datos' AND format_type(p.proargtypes[0],NULL)='jsonb' THEN 0 ELSE 1 END,
                CASE WHEN EXISTS (
                    SELECT 1 FROM unnest(p.proargtypes::oid[]) WITH ORDINALITY AS arg(t,n)
                    WHERE coalesce(p.proargnames[arg.n],'')='p_passwd' AND format_type(arg.t,NULL)='text'
                ) THEN 0 ELSE 1 END,p.oid
            LIMIT 1
            """,
            ct,
            ("functions", functionNames)
        );
        var functionName = functions.FirstOrDefault() is JsonNode functionNode
            ? Text(functionNode, "name")
            : "";
        var function = functions.FirstOrDefault()
            ?? throw new InvalidOperationException(
                $"La base de datos no contiene public.{functionNames[0]}."
            );
        var parameters = Rows(function["parameters"]);
        var quotedFunction = "public.\"" + functionName + "\"";

        // La base actual expone wrappers JSONB; la entrega contiene una función por tabla
        // con un parámetro tipado por columna. Este adaptador soporta ambos contratos.
        if (
            parameters.Count == 1
            && Text(parameters[0], "name").Equals("p_datos", StringComparison.OrdinalIgnoreCase)
            && Text(parameters[0], "type") == "jsonb"
        )
        {
            await Exec(
                c,
                tx,
                $"SELECT {quotedFunction}(@data::jsonb)",
                ct,
                ("data", fields.ToJsonString())
            );
            return;
        }

        var calls = new List<string>();
        var values = new List<(string, object)>();
        var mappedFields = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for (var index = 0; index < parameters.Count; index++)
        {
            var parameter = parameters[index];
            var name = Text(parameter, "name");
            var type = Text(parameter, "type");
            if (!name.StartsWith("p_", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException($"Firma inesperada en public.{functionName}.");
            if (!InsertArgumentTypes.Contains(type))
                throw new InvalidOperationException(
                    $"El tipo {type} de public.{functionName} aún no está adaptado."
                );

            var fieldName = name[2..];
            var pair = fields.FirstOrDefault(item =>
                item.Key.Equals(fieldName, StringComparison.OrdinalIgnoreCase)
            );
            if (pair.Key == null && table.Equals("direccion", StringComparison.OrdinalIgnoreCase) && fieldName == "cpostal")
            {
                pair = fields.FirstOrDefault(item =>
                    item.Key.Equals("codpostal", StringComparison.OrdinalIgnoreCase)
                );
                if (pair.Key == null)
                    pair = fields.FirstOrDefault(item =>
                        item.Key.Equals("id", StringComparison.OrdinalIgnoreCase)
                    );
                // La entrega usa CPostal como clave y enlaza al cliente desde Registrar;
                // el modelo actual usa id/codpostal y cliente_id directamente en Dirección.
                foreach (var consumed in new[] { "id", "codpostal", "cliente_id" })
                    if (fields.ContainsKey(consumed))
                        mappedFields.Add(consumed);
            }
            var value = pair.Value;
            if (pair.Key != null)
                mappedFields.Add(pair.Key);

            var parameterName = "arg" + index;
            var expression = type.EndsWith("[]", StringComparison.Ordinal)
                ? $"ARRAY(SELECT jsonb_array_elements_text(CAST(@{parameterName} AS jsonb)))::{type}"
                : $"CAST(@{parameterName} AS {type})";
            calls.Add(expression);
            values.Add((parameterName, DatabaseValue(value)));
        }

        var unmapped = fields.Select(item => item.Key).Where(key => !mappedFields.Contains(key)).ToArray();
        if (unmapped.Length > 0)
            throw new ArgumentException(
                "La función de inserción no admite estos campos: " + string.Join(", ", unmapped)
            );

        await Exec(
            c,
            tx,
            $"SELECT {quotedFunction}({string.Join(',', calls)})",
            ct,
            values.ToArray()
        );
    }

    static bool TryGetInsensitive(JsonObject? source, string name, out JsonNode? value)
    {
        foreach (var pair in source ?? new JsonObject())
        {
            if (pair.Key.Equals(name, StringComparison.OrdinalIgnoreCase))
            {
                value = pair.Value;
                return true;
            }
        }
        value = null;
        return false;
    }

    static string[] FieldAliases(string table, string column) =>
        table.Equals("direccion", StringComparison.OrdinalIgnoreCase)
        && column.Equals("cpostal", StringComparison.OrdinalIgnoreCase)
            ? ["cpostal", "codpostal", "id"]
            : [column];

    public static async Task Update(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        string table,
        JsonObject key,
        JsonObject fields,
        CancellationToken ct
    )
    {
        var metadata = await CrudFunctionMetadata(c, tx, table, "update", ct);
        var functionName = Text(metadata, "name");
        var parameters = Rows(metadata["parameters"]);
        if (
            parameters.Count == 2
            && Text(parameters[0], "name").Equals("p_clave", StringComparison.OrdinalIgnoreCase)
            && Text(parameters[0], "type") == "jsonb"
            && Text(parameters[1], "name").Equals("p_cambios", StringComparison.OrdinalIgnoreCase)
            && Text(parameters[1], "type") == "jsonb"
        )
        {
            await Exec(
                c,
                tx,
                $"SELECT public.{QuoteIdentifier(functionName)}(@key::jsonb,@fields::jsonb)",
                ct,
                ("key", key.ToJsonString()),
                ("fields", fields.ToJsonString())
            );
            return;
        }

        var keyArguments = parameters
            .Where(parameter => Text(parameter, "name").StartsWith("p_clave_", StringComparison.OrdinalIgnoreCase))
            .ToList();
        var targetTable = Text(metadata, "resultTable");
        if (keyArguments.Count == 0 || targetTable == "")
            throw new InvalidOperationException($"La firma de public.{functionName} no es compatible.");

        var resolvedKeys = new List<(string Column, string Type, JsonNode? Value)>();
        foreach (var parameter in keyArguments)
        {
            var column = Text(parameter, "name")["p_clave_".Length..];
            var keyFound = false;
            JsonNode? keyValue = null;
            foreach (var alias in FieldAliases(table, column))
            {
                if (TryGetInsensitive(key, alias, out keyValue))
                {
                    keyFound = true;
                    break;
                }
            }
            if (!keyFound)
                throw new ArgumentException($"Indica {column} en la clave para actualizar {table}.");
            resolvedKeys.Add((column, Text(parameter, "type"), keyValue));
        }

        var where = string.Join(
            " AND ",
            resolvedKeys.Select((item, index) =>
                $"t.{QuoteIdentifier(item.Column)}=CAST(@key{index} AS {item.Type})"
            )
        );
        var keyValues = resolvedKeys
            .Select((item, index) => ("key" + index, DatabaseValue(item.Value)))
            .ToArray();
        var current = await Query(
            c,
            tx,
            $"SELECT to_jsonb(t)::text FROM public.{QuoteIdentifier(targetTable)} t WHERE {where} FOR UPDATE",
            ct,
            keyValues
        );
        var original = current.FirstOrDefault()?.AsObject()
            ?? throw new ArgumentException($"No existe una fila de {table} con esa clave.");
        var merged = new JsonObject();
        foreach (var pair in original)
            merged[pair.Key] = pair.Value?.DeepClone();

        foreach (var pair in fields)
        {
            var isEmptyString = pair.Value is JsonValue && pair.Value.ToString() == "";
            if (pair.Value == null || isEmptyString)
                continue;
            merged[pair.Key] = pair.Value.DeepClone();
        }

        var calls = new List<string>();
        var values = new List<(string, object)>();
        var mappedFields = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var mappedKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for (var index = 0; index < parameters.Count; index++)
        {
            var parameter = parameters[index];
            var name = Text(parameter, "name");
            var type = Text(parameter, "type");
            if (!InsertArgumentTypes.Contains(type))
                throw new InvalidOperationException($"El tipo {type} de public.{functionName} aún no está adaptado.");

            JsonNode? value;
            if (name.StartsWith("p_clave_", StringComparison.OrdinalIgnoreCase))
            {
                var column = name["p_clave_".Length..];
                var match = resolvedKeys.First(item => item.Column.Equals(column, StringComparison.OrdinalIgnoreCase));
                value = match.Value;
                mappedKeys.Add(column);
            }
            else if (name.StartsWith("p_", StringComparison.OrdinalIgnoreCase))
            {
                var column = name[2..];
                if (!TryGetInsensitive(merged, column, out value))
                {
                    if (table.Equals("direccion", StringComparison.OrdinalIgnoreCase) && column == "emprendedor_id")
                        value = null;
                    else
                        throw new InvalidOperationException($"No se pudo resolver {column} en public.{functionName}.");
                }
                foreach (var alias in FieldAliases(table, column))
                    if (TryGetInsensitive(fields, alias, out _))
                        mappedFields.Add(alias);
            }
            else
                throw new InvalidOperationException($"Firma inesperada en public.{functionName}.");

            var parameterName = "arg" + index;
            calls.Add(CastArgument(parameterName, type));
            values.Add((parameterName, DatabaseValue(value)));
        }

        foreach (var resolvedKey in resolvedKeys)
            foreach (var alias in FieldAliases(table, resolvedKey.Column))
                if (TryGetInsensitive(fields, alias, out _))
                    mappedFields.Add(alias);
        if (table.Equals("direccion", StringComparison.OrdinalIgnoreCase) && TryGetInsensitive(fields, "cliente_id", out _))
            mappedFields.Add("cliente_id");

        var unmapped = fields.Select(pair => pair.Key)
            .Where(name => !mappedFields.Contains(name) && !mappedKeys.Contains(name))
            .ToArray();
        if (unmapped.Length > 0)
            throw new ArgumentException("La función de actualización no admite estos campos: " + string.Join(", ", unmapped));

        await Exec(
            c,
            tx,
            $"SELECT public.{QuoteIdentifier(functionName)}({string.Join(',', calls)})",
            ct,
            values.ToArray()
        );
    }

    public static async Task<bool> HasTriggerFunction(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        string table,
        string function,
        CancellationToken ct
    )
    {
        var rows = await Query(
            c,
            tx,
            "SELECT jsonb_build_object('installed',EXISTS(SELECT 1 FROM pg_trigger t JOIN pg_class r ON r.oid=t.tgrelid JOIN pg_namespace n ON n.oid=r.relnamespace JOIN pg_proc p ON p.oid=t.tgfoid WHERE n.nspname='public' AND r.relname=@table AND p.proname=@function AND NOT t.tgisinternal))::text",
            ct,
            ("table", table),
            ("function", function)
        );
        return rows.FirstOrDefault()?["installed"]?.GetValue<bool>() == true;
    }

    public static async Task MoveStock(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        int productId,
        string sellerRut,
        int variantId,
        int consumption,
        CancellationToken ct
    )
    {
        var rows = await Query(
            c,
            tx,
            "SELECT jsonb_build_object('stock',stock)::text FROM public.ofrecerp WHERE producto_id=@product AND emprendedor_id=@seller AND caracteristicas_id=@variant FOR UPDATE",
            ct,
            ("product", productId),
            ("seller", sellerRut),
            ("variant", variantId)
        );
        if (rows.FirstOrDefault() is not JsonNode current)
            throw new ArgumentException("No existe inventario para la variante comprada.");
        var stock = (int)Number(current, "stock") - consumption;
        if (stock < 0)
            throw new ArgumentException("No hay stock suficiente para completar la operación.");
        await Update(
            c,
            tx,
            "ofrecerp",
            new JsonObject
            {
                ["producto_id"] = productId,
                ["emprendedor_id"] = sellerRut,
                ["caracteristicas_id"] = variantId,
            },
            new JsonObject { ["stock"] = stock },
            ct
        );
    }

    public static async Task Delete(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        string table,
        JsonObject key,
        CancellationToken ct
    )
    {
        var metadata = await CrudFunctionMetadata(c, tx, table, "delete", ct);
        var functionName = Text(metadata, "name");
        var parameters = Rows(metadata["parameters"]);
        if (parameters.Count == 1 && Text(parameters[0], "name").Equals("p_clave", StringComparison.OrdinalIgnoreCase)
            && Text(parameters[0], "type") == "jsonb")
        {
            await Exec(
                c,
                tx,
                $"SELECT public.{QuoteIdentifier(functionName)}(@key::jsonb)",
                ct,
                ("key", key.ToJsonString())
            );
            return;
        }

        var calls = new List<string>();
        var values = new List<(string, object)>();
        for (var index = 0; index < parameters.Count; index++)
        {
            var parameter = parameters[index];
            var name = Text(parameter, "name");
            if (!name.StartsWith("p_clave_", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException($"Firma inesperada en public.{functionName}.");
            var column = name["p_clave_".Length..];
            if (!InsertArgumentTypes.Contains(Text(parameter, "type")))
                throw new InvalidOperationException($"El tipo de clave {Text(parameter, "type")} aún no está adaptado.");
            JsonNode? value = null;
            var found = false;
            foreach (var alias in FieldAliases(table, column))
                if (TryGetInsensitive(key, alias, out value))
                {
                    found = true;
                    break;
                }
            if (!found)
                throw new ArgumentException($"Indica {column} en la clave para borrar {table}.");
            var parameterName = "key" + index;
            calls.Add(CastArgument(parameterName, Text(parameter, "type")));
            values.Add((parameterName, DatabaseValue(value)));
        }

        await Exec(
            c,
            tx,
            $"SELECT public.{QuoteIdentifier(functionName)}({string.Join(',', calls)})",
            ct,
            values.ToArray()
        );
    }

    static object DatabaseValue(JsonNode? value) => value switch
    {
        null => DBNull.Value,
        JsonObject or JsonArray => value.ToJsonString(),
        _ => value.ToString(),
    };

    static async Task Crud(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        string table,
        string action,
        JsonObject fields,
        JsonObject? key,
        CancellationToken ct
    )
    {
        if (table is "comunicarp" or "comunicars"
            && fields.TryGetPropertyValue("mensajeria_id", out var messageId))
        {
            fields.Remove("mensajeria_id");
            fields["mensaje_id"] = messageId?.DeepClone();
        }

        if (action == "insert")
        {
            await Insert(c, tx, table, fields, ct);
            return;
        }

        if (action == "update" && table.Equals("cliente", StringComparison.OrdinalIgnoreCase))
        {
            var run = Text(key, "run");
            if (run == "")
                throw new ArgumentException("Indica el RUN del cliente que quieres actualizar.");
            if (fields.ContainsKey("run") || fields.ContainsKey("RUN"))
                throw new ArgumentException("El RUN del cliente es inmutable.");

            await UpdateClientPartial(c, tx, run, fields, ct);
            return;
        }

        if (action == "update")
            await Update(c, tx, table, key ?? new JsonObject(), fields, ct);
        else
            await Delete(c, tx, table, key ?? new JsonObject(), ct);
    }

    public static async Task UpdateClientPartial(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        string run,
        JsonObject fields,
        CancellationToken ct
    )
    {
        if (run == "" || TryGetInsensitive(fields, "run", out _))
            throw new ArgumentException("El RUN del cliente es inmutable y se indica como clave.");
        await Exec(
            c,
            tx,
            "SELECT public.fn_crud_update_cliente_parcial(@run::varchar(10),@fields::jsonb)",
            ct,
            ("run", run),
            ("fields", fields.ToJsonString())
        );
    }

    static async Task DeleteListingOffers(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        string table,
        string itemColumn,
        int itemId,
        string seller,
        bool includeNoEndDate,
        CancellationToken ct
    )
    {
        var endFilter = includeNoEndDate
            ? "(ffin IS NULL OR ffin>=CURRENT_DATE)"
            : "ffin>=CURRENT_DATE";
        var offers = await Query(
            c,
            tx,
            $"SELECT to_jsonb(t)::text FROM public.{table} t WHERE {itemColumn}=@id AND emprendedor_id=@seller AND {endFilter}",
            ct,
            ("id", itemId),
            ("seller", seller)
        );
        foreach (var offer in offers)
            await Delete(
                c,
                tx,
                table,
                new JsonObject
                {
                    [itemColumn] = offer?[itemColumn]?.DeepClone(),
                    ["oferta_id"] = offer?["oferta_id"]?.DeepClone(),
                },
                ct
            );
    }

    public async Task Write(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        string resource,
        JsonNode? previous,
        JsonNode? value,
        string rut,
        CancellationToken ct
    )
    {
        var old = Rows(previous);
        var rows = Rows(value);
        if (resource == "categories")
        {
            async Task Walk(JsonArray nodes, int? parent)
            {
                foreach (var node in nodes)
                {
                    var id = int.TryParse(Id(node), out var n)
                        ? n
                        : await Next(c, tx, "categoria", "id", ct);
                    var exists = await Query(
                        c,
                        tx,
                        "SELECT to_jsonb(t)::text FROM public.categoria t WHERE id=@id",
                        ct,
                        ("id", id)
                    );
                    await Crud(
                        c,
                        tx,
                        "categoria",
                        exists.Count == 0 ? "insert" : "update",
                        new()
                        {
                            ["id"] = id,
                            ["nombre"] = Text(node, "name"),
                            ["categoria_id"] = parent,
                        },
                        new() { ["id"] = id },
                        ct
                    );
                    node!["id"] = id;
                    await Walk(Rows(node["children"]), id);
                }
            }
            var tree = value!.AsObject();
            await Walk(Rows(tree["Productos"]), null);
            await Walk(Rows(tree["Servicios"]), null);
            var keep = new HashSet<int>();
            void Collect(JsonNode? n)
            {
                foreach (var node in Rows(n))
                {
                    keep.Add((int)Number(node, "id"));
                    Collect(node?["children"]);
                }
            }
            Collect(tree["Productos"]);
            Collect(tree["Servicios"]);
            var current = await Query(
                c,
                tx,
                "SELECT to_jsonb(t)::text FROM public.categoria t",
                ct
            );
            foreach (var node in current.OrderByDescending(x => Number(x, "id")))
                if (!keep.Contains((int)Number(node, "id")))
                    await Crud(
                        c,
                        tx,
                        "categoria",
                        "delete",
                        new(),
                        new() { ["id"] = node!["id"]!.DeepClone() },
                        ct
                    );
            return;
        }
        if (resource == "wishlist")
        {
            foreach (var (table, key) in new[]
            {
                ("desearp", "producto_id"),
                ("desears", "servicio_id"),
            })
            {
                var saved = await Query(
                    c,
                    tx,
                    $"SELECT to_jsonb(t)::text FROM public.{table} t WHERE cliente_id=@rut",
                    ct,
                    ("rut", rut)
                );
                foreach (var entry in saved)
                    await Delete(
                        c,
                        tx,
                        table,
                        new JsonObject
                        {
                            [key] = entry?[key]?.DeepClone(),
                            ["cliente_id"] = rut,
                        },
                        ct
                    );
            }
            foreach (var row in rows)
            {
                var service = Text(row, "tipo", Text(row, "type")) == "Servicio";
                await Crud(
                    c,
                    tx,
                    service ? "desears" : "desearp",
                    "insert",
                    new()
                    {
                        [service ? "servicio_id" : "producto_id"] = DbId(row),
                        ["cliente_id"] = rut,
                        ["lista"] = "Favoritos",
                    },
                    null,
                    ct
                );
            }
            return;
        }
        var oldMap = old.ToDictionary(Id);
        foreach (var row in rows)
        {
            var before = oldMap.GetValueOrDefault(Id(row));
            if (JsonNode.DeepEquals(before, row))
                continue;
            if (resource == "catalog")
            {
                var service = Text(row, "tipo") == "Servicio";
                var table = service ? "servicio" : "producto";
                var id = before == null ? await Next(c, tx, table, "id", ct) : DbId(before);
                var seller = Text(before, "ownerRut", rut);
                var category = await Query(
                    c,
                    tx,
                    "SELECT to_jsonb(t)::text FROM public.categoria t WHERE nombre=@name ORDER BY id LIMIT 1",
                    ct,
                    ("name", Text(row, "categoria"))
                );
                if (category.Count == 0)
                    throw new ArgumentException(
                        "Selecciona una categoría existente en PostgreSQL."
                    );
                var updatedDescription = new JsonObject
                {
                    ["imagen"] = Text(row, "imagen", "/catalog/placeholder.svg"),
                    ["descripcion"] = Text(row, "descripcion"),
                    ["Material principal"] = Text(row, "material"),
                    ["Peso"] = Number(row, "peso") / 1000,
                    ["Ancho"] = Number(row?["dimensiones"], "ancho"),
                    ["Alto"] = Number(row?["dimensiones"], "alto"),
                    ["Fondo"] = Number(row?["dimensiones"], "fondo"),
                    ["Modalidad"] = Text(row, "modalidad"),
                };
                await Exec(
                    c,
                    tx,
                    "INSERT INTO shopping_ui.listing_state(id,active) VALUES(@id,@active) ON CONFLICT(id) DO UPDATE SET active=EXCLUDED.active",
                    ct,
                    ("id", CatalogId(service ? "Servicio" : "Producto", id.ToString(), seller)),
                    ("active", Text(row, "estado") != "Borrador")
                );
                var currentRecord =
                    before == null
                        ? new JsonArray()
                        : await Query(
                            c,
                            tx,
                            $"SELECT jsonb_build_object('attributes',{(service ? "descripcion" : "descripción")})::text FROM public.{table} WHERE id=@id",
                            ct,
                            ("id", id)
                        );
                var description = currentRecord
                    .FirstOrDefault()
                    ?["attributes"]?.DeepClone()
                    .AsObject()
                    ?? new JsonObject();
                foreach (var pair in updatedDescription)
                    description[pair.Key] = pair.Value?.DeepClone();
                description["relacionados"] = row?["relacionados"]?.DeepClone()
                    ?? description["relacionados"]?.DeepClone()
                    ?? new JsonArray();
                description["imagenes"] = row?["imagenes"]?.DeepClone() ?? new JsonArray();
                description["comunas"] = row?["comunas"]?.DeepClone()
                    ?? description["comunas"]?.DeepClone()
                    ?? new JsonArray();
                var fields = new JsonObject
                {
                    ["nombre"] = Text(row, "nombre"),
                    ["categoria_id"] = Number(category[0], "id"),
                    ["edadminima"] = Number(row, "edad"),
                    [service ? "descripcion" : "descripción"] = description,
                    ["activo"] = Text(row, "estado") != "Borrador",
                };
                if (service)
                {
                    fields["precio"] = Math.Round(Number(row, "precio") / 1.19m);
                    fields["duracion"] = Text(row, "duracion", "60 minutes")
                        .Replace("minutos", "minutes")
                        .Replace("horas", "hours");
                }
                if (before == null)
                    fields["id"] = id;
                var attributesChanged =
                    before == null
                    || new[]
                    {
                        "relacionados",
                        "nombre",
                        "categoria",
                        "edad",
                        "descripcion",
                        "imagen",
                        "imagenes",
                        "material",
                        "marca",
                        "peso",
                        "dimensiones",
                        "estado",
                        "duracion",
                        "modalidad",
                    }.Any(key => !JsonNode.DeepEquals(before[key], row?[key]))
                    || service && Number(before, "precio") != Number(row, "precio");
                if (attributesChanged)
                    await Crud(
                        c,
                        tx,
                        table,
                        before == null ? "insert" : "update",
                        fields,
                        new() { ["id"] = id },
                        ct
                    );
                if (service)
                {
                    if (before == null)
                        await Crud(
                            c,
                            tx,
                            "ofrecers",
                            "insert",
                            new()
                            {
                                ["servicio_id"] = id,
                                ["emprendedor_id"] = seller,
                                ["fechainicio"] = DateTime.Today.ToString("yyyy-MM-dd"),
                            },
                            null,
                            ct
                        );
                }
                else
                {
                    var variants = Rows(row?["variantes"]);
                    if (variants.Count == 0)
                        variants = new JsonArray(
                            new JsonObject
                            {
                                ["sku"] = "nuevo",
                                ["stock"] = Number(row, "stock"),
                                ["price"] = Number(row, "precio"),
                                ["color"] = Text(row, "color"),
                                ["size"] = Text(row, "talla"),
                            }
                        );
                    foreach (var variant in variants)
                    {
                        var oldVariant = Rows(before?["variantes"])
                            .FirstOrDefault(x => Text(x, "sku") == Text(variant, "sku"));
                        var variantId =
                            oldVariant == null
                                ? await Next(c, tx, "caracteristicas", "id", ct)
                                : (int)Number(oldVariant, "dbId", Number(oldVariant, "sku"));
                        if (oldVariant == null)
                        {
                            await Crud(
                                c,
                                tx,
                                "caracteristicas",
                                "insert",
                                new()
                                {
                                    ["id"] = variantId,
                                    ["peso"] = Number(row, "peso") / 1000,
                                    ["color"] = Text(variant, "color"),
                                    ["marca"] = Text(row, "marca"),
                                    ["material"] = Text(row, "material"),
                                    ["medidas"] = Text(row, "tamano"),
                                    ["talla"] = Text(variant, "size"),
                                },
                                null,
                                ct
                            );
                            variant!["sku"] = variantId.ToString();
                            variant["dbId"] = variantId;
                            await Crud(
                                c,
                                tx,
                                "poseer",
                                "insert",
                                new()
                                {
                                    ["caracteristicas_id"] = variantId,
                                    ["producto_id"] = id,
                                    ["precio"] = Math.Round(Number(variant, "price") / 1.19m),
                                },
                                null,
                                ct
                            );
                            await Crud(
                                c,
                                tx,
                                "ofrecerp",
                                "insert",
                                new()
                                {
                                    ["producto_id"] = id,
                                    ["emprendedor_id"] = seller,
                                    ["caracteristicas_id"] = variantId,
                                    ["fechainicio"] = DateTime.Today.ToString("yyyy-MM-dd"),
                                    ["stock"] = Number(variant, "stock"),
                                    ["precio"] = Math.Round(Number(variant, "price") / 1.19m),
                                },
                                null,
                                ct
                            );
                        }
                        else if (!JsonNode.DeepEquals(oldVariant, variant))
                        {
                            await Crud(
                                c,
                                tx,
                                "caracteristicas",
                                "update",
                                new()
                                {
                                    ["color"] = Text(variant, "color"),
                                    ["talla"] = Text(variant, "size"),
                                    ["marca"] = Text(row, "marca"),
                                    ["material"] = Text(row, "material"),
                                    ["peso"] = Number(row, "peso") / 1000,
                                },
                                new() { ["id"] = variantId },
                                ct
                            );
                            await Crud(
                                c,
                                tx,
                                "ofrecerp",
                                "update",
                                new()
                                {
                                    ["stock"] = Number(variant, "stock"),
                                    ["precio"] = Math.Round(
                                        Number(variant, "regularPrice", Number(variant, "price"))
                                            / 1.19m
                                    ),
                                },
                                new()
                                {
                                    ["producto_id"] = id,
                                    ["emprendedor_id"] = seller,
                                    ["caracteristicas_id"] = variantId,
                                },
                                ct
                            );
                        }
                    }
                    foreach (
                        var removed in Rows(before?["variantes"])
                            .Where(v => !variants.Any(n => Text(n, "sku") == Text(v, "sku")))
                    )
                        await Crud(
                            c,
                            tx,
                            "ofrecerp",
                            "update",
                            new()
                            {
                                ["stock"] = 0,
                                ["fechafin"] = DateTime.Today.AddDays(1).ToString("yyyy-MM-dd"),
                            },
                            new()
                            {
                                ["producto_id"] = id,
                                ["emprendedor_id"] = seller,
                                ["caracteristicas_id"] = Number(removed, "dbId"),
                            },
                            ct
                        );
                }
                if (row?["oferta"] == null && before?["oferta"] != null)
                    await DeleteListingOffers(
                        c,
                        tx,
                        service ? "ofertars" : "ofertarp",
                        service ? "servicio_id" : "producto_id",
                        id,
                        seller,
                        true,
                        ct
                    );
                if (
                    row?["oferta"] is JsonObject offer
                    && !JsonNode.DeepEquals(before?["oferta"], row["oferta"])
                )
                {
                    var offerId = await Next(c, tx, "oferta", "id", ct);
                    await Crud(
                        c,
                        tx,
                        "oferta",
                        "insert",
                        new()
                        {
                            ["id"] = offerId,
                            ["precio"] = Math.Round(Number(offer, "precio") / 1.19m),
                        },
                        null,
                        ct
                    );
                    var tableOffer = service ? "ofertars" : "ofertarp";
                    await DeleteListingOffers(
                        c,
                        tx,
                        tableOffer,
                        service ? "servicio_id" : "producto_id",
                        id,
                        seller,
                        false,
                        ct
                    );
                    foreach (
                        var variant in service
                            ? new JsonArray(new JsonObject())
                            : Rows(row["variantes"])
                    )
                    {
                        var offerRow = new JsonObject
                        {
                            [service ? "servicio_id" : "producto_id"] = id,
                            ["emprendedor_id"] = seller,
                            ["oferta_id"] = offerId,
                            ["finicio"] = Text(offer, "inicio"),
                            ["ffin"] = Text(offer, "fin"),
                        };
                        if (!service)
                            offerRow["caracteristicas_id"] = int.Parse(Text(variant, "sku"));
                        await Crud(c, tx, tableOffer, "insert", offerRow, null, ct);
                    }
                }
            }
            else if (resource == "orders")
            {
                if (before == null)
                    throw new ArgumentException("Los pedidos se crean por checkout.");
                var orderStatus = DbStatus(Text(row, "status"));
                var previousOrderStatus = DbStatus(Text(before, "status"));
                if (orderStatus != previousOrderStatus)
                    await Exec(
                        c,
                        tx,
                        "INSERT INTO shopping_ui.order_events(order_id,status) VALUES(@id,@status)",
                        ct,
                        ("id", DbId(before)),
                        ("status", orderStatus)
                    );
                if (
                    orderStatus == "Cancelada"
                    && previousOrderStatus != "Cancelada"
                )
                {
                    // Venta stays immutable; its app status is recorded in order_events.
                    // The delivered cancellation trigger therefore cannot restore stock here.
                    var lines = await Query(
                        c,
                        tx,
                        "SELECT jsonb_build_object('product',producto_id,'seller',emprendedor_id,'variant',caracteristicas_id,'remaining',cantidad-cantidaddevuelta)::text FROM public.comprar WHERE venta_id=@order",
                        ct,
                        ("order", DbId(before))
                    );
                    foreach (var line in lines)
                    {
                        var remaining = (int)Number(line, "remaining");
                        if (remaining > 0)
                            await MoveStock(
                                c,
                                tx,
                                (int)Number(line, "product"),
                                Text(line, "seller"),
                                (int)Number(line, "variant"),
                                -remaining,
                                ct
                            );
                    }
                }
                if (
                    row?["dispatch"] is JsonObject dispatch
                    && before?["dispatch"] is JsonObject oldDispatch
                )
                {
                    var shipmentId = (int)Number(
                        oldDispatch,
                        "dbId",
                        Number(oldDispatch, "tracking")
                    );
                    if (Text(dispatch, "carrier") != Text(oldDispatch, "carrier"))
                        await Crud(
                            c,
                            tx,
                            "envio",
                            "update",
                            new() { ["empresa"] = Text(dispatch, "carrier") },
                            new() { ["seguimiento"] = shipmentId },
                            ct
                        );
                    if (Text(dispatch, "tracking") != Text(oldDispatch, "tracking"))
                    {
                        if (Text(dispatch, "tracking").Length is < 1 or > 80)
                            throw new ArgumentException("Código de seguimiento inválido.");
                        await Exec(
                            c,
                            tx,
                            "INSERT INTO shopping_ui.shipment_tracking VALUES(@id,@code) ON CONFLICT(shipment_id) DO UPDATE SET external_code=EXCLUDED.external_code",
                            ct,
                            ("id", shipmentId),
                            ("code", Text(dispatch, "tracking"))
                        );
                    }
                    var status = Text(row, "status");
                    if (status is "Enviado" or "En reparto" or "Entregado" or "Recibido")
                    {
                        var shippingState = status == "Recibido" ? "Entregado" : DbStatus(status);
                        var shippingFields = new JsonObject { ["estado"] = shippingState };
                        if (shippingState == "Entregado")
                            shippingFields["fechallegada"] = DateTime.Today.ToString("yyyy-MM-dd");
                        await Crud(
                            c,
                            tx,
                            "envio",
                            "update",
                            shippingFields,
                            new() { ["seguimiento"] = shipmentId },
                            ct
                        );
                    }
                }
            }
            else if (resource == "quotes")
            {
                if (before == null)
                {
                    var seller = Text(row, "sellerRut");
                    var detail = new JsonArray();
                    var seen = new HashSet<(bool Service, int Item, int Variant)>();
                    decimal netTotal = 0;
                    foreach (var item in Rows(row?["items"]))
                    {
                        var service = Text(item, "type", Text(item, "tipo")) == "Servicio";
                        var itemId = DbId(item);
                        var quantity = checked((int)Number(item, "qty"));
                        var variantId = service ? 0 : int.TryParse(Text(item, "sku"), out var parsed)
                            ? parsed
                            : throw new ArgumentException("Selecciona una variante válida para cotizar.");
                        if (quantity < 1 || !seen.Add((service, itemId, variantId)))
                            throw new ArgumentException("La cotización contiene una cantidad o un artículo repetido inválido.");

                        var priced = service
                            ? await Query(
                                c,
                                tx,
                                "SELECT jsonb_build_object('price',public.fn_precio_servicio(s.id,@seller),'active',s.activo AND NOT s.ocultoporinactividad)::text FROM public.servicio s JOIN public.ofrecers o ON o.servicio_id=s.id AND o.emprendedor_id=@seller WHERE s.id=@id",
                                ct,
                                ("seller", seller),
                                ("id", itemId)
                            )
                            : await Query(
                                c,
                                tx,
                                "SELECT jsonb_build_object('price',public.fn_precio_producto(p.id,@seller,@variant),'stock',o.stock,'active',p.activo AND NOT p.ocultoporinactividad)::text FROM public.producto p JOIN public.ofrecerp o ON o.producto_id=p.id AND o.emprendedor_id=@seller AND o.caracteristicas_id=@variant WHERE p.id=@id",
                                ct,
                                ("seller", seller),
                                ("variant", variantId),
                                ("id", itemId)
                            );
                        var priceRow = priced.FirstOrDefault();
                        var unitPrice = Number(priceRow, "price");
                        if (priceRow == null || unitPrice <= 0 || priceRow["active"]?.GetValue<bool>() != true)
                            throw new ArgumentException("El artículo no tiene un precio vigente para este vendedor.");
                        if (!service && Number(priceRow, "stock") < quantity)
                            throw new ArgumentException("No hay stock suficiente para cotizar la cantidad solicitada.");

                        netTotal += unitPrice * quantity;
                        detail.Add(
                            service
                                ? new JsonObject
                                {
                                    ["servicio_id"] = itemId,
                                    ["cantidad"] = quantity,
                                    ["precio_unitario"] = unitPrice,
                                }
                                : new JsonObject
                                {
                                    ["producto_id"] = itemId,
                                    ["caracteristicas_id"] = variantId,
                                    ["cantidad"] = quantity,
                                    ["precio_unitario"] = unitPrice,
                                }
                        );
                    }
                    var date = DateTime.Today;
                    var total = checked((int)Math.Round(netTotal * 1.19m, MidpointRounding.AwayFromZero));
                    await Crud(
                        c,
                        tx,
                        "cotizacion",
                        "insert",
                        new()
                        {
                            ["id"] = await Next(c, tx, "cotizacion", "id", ct),
                            ["cliente_id"] = rut,
                            ["emprendedor_id"] = seller,
                            ["fecha"] = date.ToString("yyyy-MM-dd"),
                            ["ultimoajuste"] = date.ToString("yyyy-MM-dd"),
                            ["fechaexpiracion"] = date.AddDays(45).ToString("yyyy-MM-dd"),
                            ["detalle"] = detail,
                            ["total"] = total,
                            ["estado"] = "Solicitada",
                        },
                        null,
                        ct
                    );
                }
                else
                    await Crud(
                        c,
                        tx,
                        "cotizacion",
                        "update",
                        new() { ["estado"] = Text(row, "status") },
                        new() { ["id"] = DbId(before) },
                        ct
                    );
            }
            else if (resource == "returns")
            {
                var orderId = int.Parse(Text(row, "orderId"));
                var productKey = Text(row, "productId").Split('-');
                var productId = int.Parse(productKey[1]);
                var variantId = int.Parse(Text(row, "sku"));
                var seller = Text(row, "sellerRut", Text(before, "sellerRut"));
                var returnId =
                    before == null
                        ? await Next(c, tx, "devolucion", "id", ct)
                        : int.Parse(Id(before));
                if (before == null)
                {
                    var prior = await Query(
                        c,
                        tx,
                        "SELECT jsonb_build_object('id',devolucion_id)::text FROM public.comprar WHERE venta_id=@order AND producto_id=@product AND caracteristicas_id=@variant AND devolucion_id IS NOT NULL",
                        ct,
                        ("order", orderId),
                        ("product", productId),
                        ("variant", variantId)
                    );
                    if (prior.Count > 0)
                        throw new ArgumentException("La compra ya tiene una devolución asociada.");
                    var refund = await Query(
                        c,
                        tx,
                        "SELECT jsonb_build_object('amount',round(b.preciounitario::numeric*@qty*(1-coalesce(v.descuento::numeric/nullif(v.valorbruto,0),0))*1.19))::text FROM public.comprar b JOIN public.venta v ON v.id=b.venta_id WHERE b.venta_id=@order AND b.producto_id=@product AND b.caracteristicas_id=@variant",
                        ct,
                        ("qty", Number(row, "qty")),
                        ("order", orderId),
                        ("product", productId),
                        ("variant", variantId)
                    );
                    await Crud(
                        c,
                        tx,
                        "devolucion",
                        "insert",
                        new()
                        {
                            ["id"] = returnId,
                            ["valor"] = Number(refund[0], "amount"),
                            ["medio"] = "Medio original",
                            ["motivo"] = Text(row, "reason"),
                        },
                        null,
                        ct
                    );
                    await Exec(
                        c,
                        tx,
                        "INSERT INTO shopping_ui.return_requests(return_id,quantity,images) VALUES(@id,@qty,@images::jsonb)",
                        ct,
                        ("id", returnId),
                        ("qty", (int)Number(row, "qty")),
                        ("images", (row?["images"] ?? new JsonArray()).ToJsonString())
                    );
                }
                var state = Text(row, "status");
                if (state == "Finalizada")
                    throw new ArgumentException(
                        "El esquema importado registra aprobación; el reembolso bancario requiere una pasarela."
                    );
                await Crud(
                    c,
                    tx,
                    "comprar",
                    "update",
                    new()
                    {
                        ["devolucion_id"] = returnId,
                        ["estadodevolucion"] = state,
                        ["fechadevolucion"] = DateTime.Today.ToString("yyyy-MM-dd"),
                        ["cantidaddevuelta"] = state == "Aprobada" ? Number(row, "qty") : 0,
                    },
                    new()
                    {
                        ["producto_id"] = productId,
                        ["caracteristicas_id"] = variantId,
                        ["venta_id"] = orderId,
                    },
                    ct
                );
                var oldReturned = Text(before, "status") == "Aprobada"
                    ? (int)Number(before, "qty")
                    : 0;
                var newReturned = state == "Aprobada" ? (int)Number(row, "qty") : 0;
                var returnedDelta = newReturned - oldReturned;
                if (
                    returnedDelta != 0
                    && !await HasTriggerFunction(c, tx, "comprar", "tg_descuento_stock", ct)
                )
                    await MoveStock(
                        c,
                        tx,
                        productId,
                        seller,
                        variantId,
                        -returnedDelta,
                        ct
                    );
            }
            else if (resource == "users")
                await WriteUser(c, tx, row!, before, ct);
            else if (resource == "companies")
            {
                var fields = new JsonObject
                {
                    ["giro"] = Text(row, "category"),
                    ["nombre"] = Text(row, "name"),
                    ["web"] = Text(row, "website"),
                };
                if (before == null)
                    fields["rut"] = AccountService.Rut(Text(row, "rut"));
                await Crud(
                    c,
                    tx,
                    "empresa",
                    before == null ? "insert" : "update",
                    fields,
                    new() { ["rut"] = Text(before, "rut", AccountService.Rut(Text(row, "rut"))) },
                    ct
                );
                var owner = AccountService.Rut(Text(row?["owner"], "run"));
                var ownerExists = await Query(
                    c,
                    tx,
                    "SELECT jsonb_build_object('rut',run)::text FROM public.emprendedor WHERE run=@rut",
                    ct,
                    ("rut", owner)
                );
                if (ownerExists.Count == 0)
                    throw new ArgumentException(
                        "Registra primero el perfil emprendedor del propietario."
                    );
                await Crud(
                    c,
                    tx,
                    "emprendedor",
                    "update",
                    new() { ["empresa_id"] = AccountService.Rut(Text(row, "rut")) },
                    new() { ["run"] = owner },
                    ct
                );
                await Contacts(
                    c,
                    tx,
                    "empresa_id",
                    AccountService.Rut(Text(row, "rut")),
                    Text(row, "email"),
                    Rows(row?["phones"]),
                    ct
                );
                var ownerNames = Text(row?["owner"], "name").Trim().Split(' ', 2);
                var ownerFields = new JsonObject
                {
                    ["nombre"] = ownerNames[0],
                    ["apellido"] = ownerNames.Length > 1 ? ownerNames[1] : "",
                };
                var ownerClient = await Query(
                    c,
                    tx,
                    "SELECT jsonb_build_object('id',run)::text FROM public.cliente WHERE run=@rut",
                    ct,
                    ("rut", owner)
                );
                if (ownerClient.Count > 0)
                    await UpdateClientPartial(c, tx, owner, ownerFields, ct);
                await Update(c, tx, "emprendedor", new() { ["run"] = owner }, ownerFields, ct);
                await Contacts(
                    c,
                    tx,
                    ownerClient.Count > 0 ? "cliente_id" : "emprendedor_id",
                    owner,
                    Text(row?["owner"], "email"),
                    new JsonArray(Text(row?["owner"], "phone")),
                    ct
                );
                var companyRut = AccountService.Rut(Text(row, "rut"));
                if (row?["hasPhysicalStore"]?.GetValue<bool>() == true)
                {
                    var companyCommuneId = int.TryParse(
                        Text(row, "communeId"),
                        System.Globalization.NumberStyles.Integer,
                        System.Globalization.CultureInfo.InvariantCulture,
                        out var parsedCompanyCommuneId
                    ) ? parsedCompanyCommuneId : 0;
                    var commune = await Query(
                        c,
                        tx,
                        "SELECT jsonb_build_object('id',t.id,'nombre',t.nombre)::text FROM public.comuna t WHERE (@id > 0 AND t.id=@id) OR (@id = 0 AND lower(trim(t.nombre))=lower(trim(@name))) ORDER BY t.id",
                        ct,
                        ("id", companyCommuneId),
                        ("name", Text(row, "comuna"))
                    );
                    var parsed = System.Text.RegularExpressions.Regex.Match(
                        Text(row, "address").Trim(),
                        @"^(.*\S)\s+(\d+)(?:\s+.*)?$"
                    );
                    if (
                        commune.Count != 1
                        || (Text(row, "comuna") != "" && !string.Equals(Text(row, "comuna").Trim(), Text(commune.FirstOrDefault(), "nombre").Trim(), StringComparison.OrdinalIgnoreCase))
                        || !parsed.Success
                    )
                        throw new ArgumentException(
                            "Selecciona una comuna específica de la base de datos y completa la dirección del local con su número."
                        );
                    var linked = await Query(
                        c,
                        tx,
                        "SELECT to_jsonb(t)::text FROM public.tienedirempresa t WHERE empresa_id=@rut LIMIT 1",
                        ct,
                        ("rut", companyRut)
                    );
                    var addressId =
                        linked.Count > 0
                            ? (int)Number(linked[0], "direccion_id")
                            : await Next(c, tx, "direccion", "id", ct);
                    await Crud(
                        c,
                        tx,
                        "direccion",
                        linked.Count == 0 ? "insert" : "update",
                        new()
                        {
                            ["id"] = addressId,
                            ["cpostal"] = addressId,
                            ["codpostal"] = addressId.ToString(),
                            ["calle"] = parsed.Groups[1].Value,
                            ["numero"] = int.Parse(parsed.Groups[2].Value),
                            ["comuna_id"] = Number(commune[0], "id"),
                        },
                        new() { ["id"] = addressId },
                        ct
                    );
                    if (linked.Count == 0)
                        await Crud(
                            c,
                            tx,
                            "tienedirempresa",
                            "insert",
                            new() { ["empresa_id"] = companyRut, ["direccion_id"] = addressId },
                            null,
                            ct
                        );
                }
                else
                {
                    var links = await Query(
                        c,
                        tx,
                        "SELECT to_jsonb(t)::text FROM public.tienedirempresa t WHERE empresa_id=@rut",
                        ct,
                        ("rut", companyRut)
                    );
                    foreach (var link in links)
                        await Delete(
                            c,
                            tx,
                            "tienedirempresa",
                            new JsonObject
                            {
                                ["empresa_id"] = link?["empresa_id"]?.DeepClone(),
                                ["direccion_id"] = link?["direccion_id"]?.DeepClone(),
                            },
                            ct
                        );
                }
            }
            else if (resource.StartsWith("addresses:"))
            {
                if (before == null || !JsonNode.DeepEquals(before, row))
                {
                    var id =
                        before == null
                            ? await Next(c, tx, "direccion", "id", ct)
                            : int.Parse(Id(before));
                    var requestedCommuneId = int.TryParse(
                        Text(row, "communeId"),
                        System.Globalization.NumberStyles.Integer,
                        System.Globalization.CultureInfo.InvariantCulture,
                        out var parsedCommuneId
                    ) ? parsedCommuneId : 0;
                    var commune = await Query(
                        c,
                        tx,
                        "SELECT jsonb_build_object('id',co.id,'nombre',co.nombre,'provincia',pr.nombre,'region',re.nombre)::text FROM public.comuna co JOIN public.provincia pr ON pr.id=co.provincia_id JOIN public.region re ON re.id=pr.region_id WHERE (@id > 0 AND co.id=@id) OR (@id = 0 AND lower(trim(co.nombre))=lower(trim(@name)) AND (@province='' OR lower(trim(pr.nombre))=lower(trim(@province))) AND (@region='' OR lower(trim(re.nombre))=lower(trim(@region)))) ORDER BY co.id",
                        ct,
                        ("id", requestedCommuneId),
                        ("name", Text(row, "commune")),
                        ("province", Text(row, "province")),
                        ("region", Text(row, "region"))
                    );
                    if (
                        commune.Count != 1
                        || (Text(row, "commune") != "" && !string.Equals(Text(row, "commune").Trim(), Text(commune.FirstOrDefault(), "nombre").Trim(), StringComparison.OrdinalIgnoreCase))
                        || (Text(row, "province") != "" && !string.Equals(Text(row, "province").Trim(), Text(commune.FirstOrDefault(), "provincia").Trim(), StringComparison.OrdinalIgnoreCase))
                        || (Text(row, "region") != "" && !string.Equals(Text(row, "region").Trim(), Text(commune.FirstOrDefault(), "region").Trim(), StringComparison.OrdinalIgnoreCase))
                        || !int.TryParse(Text(row, "number"), out var number)
                        || number <= 0
                    )
                        throw new ArgumentException("La comuna debe corresponder a la región y provincia seleccionadas, y el número de dirección debe ser válido.");
                    await Crud(
                        c,
                        tx,
                        "direccion",
                        before == null ? "insert" : "update",
                        new()
                        {
                            ["id"] = id,
                            ["cpostal"] = id,
                            ["codpostal"] = id.ToString(),
                            ["calle"] = Text(row, "street"),
                            ["numero"] = number,
                            ["pasaje"] = Text(row, "department"),
                            ["sector"] = Text(row, "reference"),
                            ["comuna_id"] = Number(commune[0], "id"),
                            ["cliente_id"] = rut,
                        },
                        new() { ["id"] = id },
                        ct
                    );
                    if (before == null)
                        await Crud(
                            c,
                            tx,
                            "registrar",
                            "insert",
                            new() { ["cliente_id"] = rut, ["direccion_id"] = id },
                            null,
                            ct
                        );
                    if (row?["primary"]?.GetValue<bool>() == true)
                        await Exec(
                            c,
                            tx,
                            "INSERT INTO shopping_ui.address_preferences VALUES(@rut,@id) ON CONFLICT(rut) DO UPDATE SET address_id=EXCLUDED.address_id",
                            ct,
                            ("rut", rut),
                            ("id", id)
                        );
                }
            }
            else if (resource == "messages")
                await WriteMessage(c, tx, row!, rut, ct);
            else if (resource.StartsWith("questions:") || resource.StartsWith("reviews:"))
                await WriteInteraction(c, tx, resource, row!, before, rut, ct);
        }
        var kept = rows.Select(Id).ToHashSet();
        foreach (var removed in old.Where(row => !kept.Contains(Id(row))))
        {
            if (resource == "catalog")
                await Exec(
                    c,
                    tx,
                    "INSERT INTO shopping_ui.listing_state(id,active) VALUES(@id,false) ON CONFLICT(id) DO UPDATE SET active=false",
                    ct,
                    ("id", Id(removed))
                );
            else if (resource == "companies")
                await Crud(
                    c,
                    tx,
                    "empresa",
                    "delete",
                    new(),
                    new() { ["rut"] = Text(removed, "rut") },
                    ct
                );
            else if (resource == "users")
            {
                await Exec(
                    c,
                    tx,
                    "INSERT INTO shopping_ui.principals(rut,active) VALUES(@rut,false) ON CONFLICT(rut) DO UPDATE SET active=false",
                    ct,
                    ("rut", Text(removed, "rut"))
                );
            }
            else if (resource.StartsWith("addresses:"))
                throw new ArgumentException(
                    "Las direcciones conservan referencias de compras; puedes editar o agregar otra."
                );
        }
    }

    public static async Task Contacts(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        string column,
        string rut,
        string email,
        JsonArray phones,
        CancellationToken ct
    )
    {
        if (!new[] { "cliente_id", "emprendedor_id", "empresa_id" }.Contains(column))
            throw new ArgumentException("Contacto inválido.");
        foreach (
            var (table, field, values) in new[]
            {
                (
                    "correo",
                    "correo",
                    email == "" ? new JsonArray() : new JsonArray(email.Trim().ToLowerInvariant())
                ),
                ("telefono", "telefono", phones),
            }
        )
        {
            var existing = await Query(
                c,
                tx,
                $"SELECT to_jsonb(t)::text FROM public.{table} t WHERE {column}=@rut",
                ct,
                ("rut", rut)
            );
            foreach (var row in existing)
                await Delete(c, tx, table, new JsonObject { [field] = row?[field]?.DeepClone() }, ct);
            foreach (var item in values)
            {
                var value = item?.ToString() ?? "";
                if (field == "telefono")
                {
                    value = System.Text.RegularExpressions.Regex.Replace(value, @"\D", "");
                    if (value.Length == 11 && value.StartsWith("56", StringComparison.Ordinal))
                        value = value[2..];
                    if (!int.TryParse(value, out _))
                        throw new ArgumentException("La base recibida almacena teléfonos nacionales de hasta 10 cifras.");
                }
                await Insert(
                    c,
                    tx,
                    table,
                    new JsonObject { [field] = value, [column] = rut },
                    ct
                );
            }
        }
    }

    public static async Task WriteUser(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        JsonNode row,
        JsonNode? before,
        CancellationToken ct
    )
    {
        var rut = AccountService.Rut(Text(row, "rut"));
        if (before != null && AccountService.Rut(Text(before, "rut")) != rut)
            throw new ArgumentException("El RUT de una cuenta existente no se modifica.");
        var names = Text(row, "name").Trim().Split(' ', 2);
        var roles = Rows(row["roles"]);
        if (
            names[0].Length < 2
            || roles.Count == 0
            || roles.Any(role => role?.ToString() is not ("Cliente" or "Emprendedor"))
        )
            throw new ArgumentException("Nombre o roles inválidos.");
        foreach (var role in roles)
        {
            var table = role?.ToString() == "Emprendedor" ? "emprendedor" : "cliente";
            var present = await Query(
                c,
                tx,
                $"SELECT jsonb_build_object('present',true)::text FROM public.{table} WHERE run=@rut",
                ct,
                ("rut", rut)
            );
            var fields = new JsonObject
            {
                ["nombre"] = names[0],
                ["apellido"] = names.Length > 1 ? names[1] : "",
                ["fechanac"] = Text(row, "birthDate"),
            };
            if (present.Count == 0)
            {
                fields["run"] = rut;
                fields["passwd"] = "!CONFIGURAR-CONTRASEÑA!";
            }
            await Crud(
                c,
                tx,
                table,
                present.Count == 0 ? "insert" : "update",
                fields,
                new() { ["run"] = rut },
                ct
            );
        }
        await Contacts(
            c,
            tx,
            roles.Any(role => role?.ToString() == "Cliente") ? "cliente_id" : "emprendedor_id",
            rut,
            Text(row, "email"),
            Rows(row["phones"]),
            ct
        );
        if (
            Text(row, "address").Trim() != ""
            && (
                before == null
                || Text(before, "address") != Text(row, "address")
                || Number(before, "communeId") != Number(row, "communeId")
            )
        )
        {
            var parsed = System.Text.RegularExpressions.Regex.Match(
                Text(row, "address").Trim(),
                @"^(.*\S)\s+(\d+)(?:\s+.*)?$"
            );
            var commune = (int)Number(row, "communeId");
            if (!parsed.Success || commune <= 0)
                throw new ArgumentException("Completa dirección con calle, número y comuna.");
            var current = await Query(
                c,
                tx,
                "SELECT to_jsonb(t)::text FROM public.direccion t WHERE cliente_id=@rut OR emprendedor_id=@rut ORDER BY id LIMIT 1",
                ct,
                ("rut", rut)
            );
            var addressId =
                current.Count > 0
                    ? (int)Number(current[0], "id")
                    : await Next(c, tx, "direccion", "id", ct);
            var fields = new JsonObject
            {
                ["id"] = addressId,
                ["cpostal"] = addressId,
                ["codpostal"] = addressId.ToString(),
                ["calle"] = parsed.Groups[1].Value,
                ["numero"] = int.Parse(parsed.Groups[2].Value),
                ["comuna_id"] = commune,
            };
            var buyer = roles.Any(role => role?.ToString() == "Cliente");
            fields[buyer ? "cliente_id" : "emprendedor_id"] = rut;
            await Crud(
                c,
                tx,
                "direccion",
                current.Count > 0 ? "update" : "insert",
                fields,
                new() { ["id"] = addressId },
                ct
            );
            if (buyer)
                await Insert(
                    c,
                    tx,
                    "registrar",
                    new JsonObject { ["cliente_id"] = rut, ["direccion_id"] = addressId },
                    ct
                );
        }
        await Exec(
            c,
            tx,
            "INSERT INTO shopping_ui.principals(rut,active,allowed_roles) VALUES(@rut,@active,@roles::jsonb) ON CONFLICT(rut) DO UPDATE SET active=EXCLUDED.active,allowed_roles=EXCLUDED.allowed_roles",
            ct,
            ("rut", rut),
            ("active", Text(row, "status") != "Inactivo"),
            ("roles", roles.ToJsonString())
        );
    }

    static async Task WriteMessage(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        JsonNode row,
        string rut,
        CancellationToken ct
    )
    {
        var threads = await Query(
            c,
            tx,
            "SELECT payload::text FROM shopping_ui.documents WHERE id='global:conversations'",
            ct
        );
        var thread = Rows(threads.FirstOrDefault())
            .FirstOrDefault(t => Id(t) == Text(row, "conversationId"));
        var id = Text(row, "conversationId");
        string type,
            item,
            buyer,
            seller;
        if (thread != null)
        {
            var parts = Text(thread, "productId").Split('-');
            type = parts[0] == "S" ? "Servicio" : "Producto";
            item = parts[1];
            buyer = Text(thread, "customerRut");
            seller = Text(thread, "sellerRut");
        }
        else
        {
            var parts = id.Split(':');
            if (parts.Length != 4)
                throw new ArgumentException("Conversación inválida.");
            type = parts[0] == "S" ? "Servicio" : "Producto";
            item = parts[1];
            buyer = parts[2];
            seller = parts[3];
        }
        var messageId = await Next(c, tx, "mensajeria", "id", ct);
        await Crud(
            c,
            tx,
            "mensajeria",
            "insert",
            new()
            {
                ["id"] = messageId,
                ["texto"] = Text(row, "text"),
                ["emisor"] = rut == seller ? "Emprendedor" : "Cliente",
            },
            null,
            ct
        );
        await Crud(
            c,
            tx,
            type == "Servicio" ? "comunicars" : "comunicarp",
            "insert",
            new()
            {
                [type == "Servicio" ? "servicio_id" : "producto_id"] = int.Parse(item),
                ["mensajeria_id"] = messageId,
                ["cliente_id"] = buyer,
                ["emprendedor_id"] = seller,
            },
            null,
            ct
        );
    }

    static async Task WriteInteraction(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        string key,
        JsonNode row,
        JsonNode? before,
        string rut,
        CancellationToken ct
    )
    {
        var parts = key[(key.IndexOf(':') + 1)..].Split('-');
        var service = parts[0] == "S";
        var item = int.Parse(parts[1]);
        var seller = string.Join('-', parts.Skip(2));
        if (key.StartsWith("questions:"))
        {
            if (before == null)
            {
                var id = await Next(c, tx, "pregunta", "id", ct);
                await Crud(
                    c,
                    tx,
                    "pregunta",
                    "insert",
                    new() { ["id"] = id, ["texto"] = Text(row, "question") },
                    null,
                    ct
                );
                await Crud(
                    c,
                    tx,
                    service ? "preguntars" : "preguntarp",
                    "insert",
                    new()
                    {
                        ["pregunta_id"] = id,
                        [service ? "servicio_id" : "producto_id"] = item,
                        ["cliente_id"] = rut,
                        ["emprendedor_id"] = seller,
                    },
                    null,
                    ct
                );
            }
            else
            {
                var id = await Next(c, tx, "mensajeria", "id", ct);
                await Crud(
                    c,
                    tx,
                    "mensajeria",
                    "insert",
                    new()
                    {
                        ["id"] = id,
                        ["texto"] = Text(row, "answer"),
                        ["emisor"] = "Emprendedor",
                    },
                    null,
                    ct
                );
                await Crud(
                    c,
                    tx,
                    service ? "comunicars" : "comunicarp",
                    "insert",
                    new()
                    {
                        ["mensajeria_id"] = id,
                        [service ? "servicio_id" : "producto_id"] = item,
                        ["cliente_id"] = Text(before, "customerRut"),
                        ["emprendedor_id"] = seller,
                        ["pregunta_id"] = int.Parse(Id(before)),
                    },
                    null,
                    ct
                );
            }
        }
        else
        {
            var line = await Query(
                c,
                tx,
                $"SELECT to_jsonb(x)::text FROM public.{(service ? "contratar" : "comprar")} x JOIN public.venta v ON v.id=x.venta_id WHERE x.cliente_id=@rut AND x.emprendedor_id=@seller AND x.{(service ? "servicio_id" : "producto_id")}=@item AND v.estado IN ('Entregado','Recibido') ORDER BY x.venta_id DESC LIMIT 1",
                ct,
                ("rut", rut),
                ("seller", seller),
                ("item", item)
            );
            if (line.Count == 0)
                throw new ArgumentException("Necesitas una compra entregada para calificar.");
            var id = await Next(c, tx, "calificacion", "id", ct);
            await Crud(
                c,
                tx,
                "calificacion",
                "insert",
                new()
                {
                    ["id"] = id,
                    ["puntaje"] = Number(row, "rating"),
                    ["comentario"] = Text(row, "comment"),
                },
                null,
                ct
            );
            var fields = new JsonObject
            {
                [service ? "servicio_id" : "producto_id"] = item,
                ["calificacion_id"] = id,
                ["venta_id"] = Number(line[0], "venta_id"),
                ["cliente_id"] = rut,
                ["emprendedor_id"] = seller,
            };
            if (!service)
                fields["caracteristicas_id"] = Number(line[0], "caracteristicas_id");
            await Crud(c, tx, service ? "calificars" : "calificarp", "insert", fields, null, ct);
        }
    }
}
