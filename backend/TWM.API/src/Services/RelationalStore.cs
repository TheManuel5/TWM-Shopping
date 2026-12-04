using System.Security.Claims;
using System.Text.Json.Nodes;
using Npgsql;
using static TWM.API.Services.StateService;

namespace TWM.API.Services;

// Adaptador del contrato de React a las 41 tablas suministradas por el equipo.
public sealed partial class RelationalStore
{
    public static readonly HashSet<string> Resources =
    [
        "catalog",
        "orders",
        "users",
        "companies",
        "categories",
        "quotes",
        "returns",
        "wishlist",
        "messages",
        "conversations",
    ];

    public static bool Handles(string key) =>
        Resources.Contains(key)
        || key.StartsWith("addresses:")
        || key.StartsWith("questions:")
        || key.StartsWith("reviews:");

    public static string CatalogId(string type, string id, string seller) =>
        $"{(type == "Servicio" ? "S" : "P")}-{id}-{seller}";

    public static int DbId(JsonNode? row) => checked((int)Number(row, "dbId"));

    public static decimal Gross(decimal value) =>
        Math.Round(value * 1.19m, MidpointRounding.AwayFromZero);

    public static async Task<JsonArray> Query(
        NpgsqlConnection c,
        NpgsqlTransaction? tx,
        string sql,
        CancellationToken ct,
        params (string, object)[] args
    )
    {
        await using var cmd = new NpgsqlCommand(sql, c, tx);
        foreach (var (k, v) in args)
            cmd.Parameters.AddWithValue(k, v);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        var rows = new JsonArray();
        while (await reader.ReadAsync(ct))
            rows.Add(JsonNode.Parse(reader.GetString(0)));
        return rows;
    }

    public static async Task<int> Exec(
        NpgsqlConnection c,
        NpgsqlTransaction? tx,
        string sql,
        CancellationToken ct,
        params (string, object)[] args
    )
    {
        await using var cmd = new NpgsqlCommand(sql, c, tx);
        foreach (var (k, v) in args)
            cmd.Parameters.AddWithValue(k, v);
        return await cmd.ExecuteNonQueryAsync(ct);
    }

    public static async Task<int> Next(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        string table,
        string column,
        CancellationToken ct
    )
    {
        if (table.Equals("direccion", StringComparison.OrdinalIgnoreCase) && column == "id")
            column = "cpostal";
        await using var cmd = new NpgsqlCommand(
            $"SELECT COALESCE(max({column}),0)+1 FROM public.{table}",
            c,
            tx
        );
        return (int)(await cmd.ExecuteScalarAsync(ct))!;
    }

    static JsonArray CloneRows(IEnumerable<JsonNode?> rows) =>
        new(rows.Select(x => x?.DeepClone()).ToArray());

    public async Task<JsonObject> ReadGeography(
        NpgsqlConnection c,
        NpgsqlTransaction? tx,
        CancellationToken ct
    )
    {
        var regions = await Query(
            c,
            tx,
            "SELECT to_jsonb(t)::text FROM public.region t ORDER BY id",
            ct
        );
        var provinces = await Query(
            c,
            tx,
            "SELECT to_jsonb(t)::text FROM public.provincia t ORDER BY id",
            ct
        );
        var communes = await Query(
            c,
            tx,
            "SELECT to_jsonb(t)::text FROM public.comuna t ORDER BY id",
            ct
        );
        foreach (var province in provinces)
        {
            if (province is JsonObject item && item["id_region"] == null && item["region_id"] is JsonNode regionId)
                item["id_region"] = regionId.DeepClone();
        }
        foreach (var commune in communes)
        {
            if (commune is JsonObject item && item["id_provincia"] == null && item["provincia_id"] is JsonNode provinceId)
                item["id_provincia"] = provinceId.DeepClone();
        }
        return new JsonObject
        {
            ["regions"] = regions,
            ["provinces"] = provinces,
            ["communes"] = communes,
        };
    }

    public async Task Load(
        NpgsqlConnection c,
        NpgsqlTransaction? tx,
        Dictionary<string, JsonNode?> data,
        CancellationToken ct
    )
    {
        async Task<JsonArray> Table(string table) =>
            await Query(c, tx, $"SELECT to_jsonb(t)::text FROM public.{table} t", ct);
        var cats = await Table("categoría");
        var companies = await Table("empresa");
        var clients = await Query(
            c,
            tx,
            "SELECT (to_jsonb(t)-'passwd')::text FROM public.cliente t",
            ct
        );
        var sellers = await Query(
            c,
            tx,
            "SELECT (to_jsonb(t)-'passwd')::text FROM public.emprendedor t",
            ct
        );
        var emails = await Table("correo");
        var phones = await Table("telefono");
        var addresses = await Query(
            c,
            tx,
            "SELECT (to_jsonb(d)||jsonb_build_object('cliente_id',coalesce(d.cliente_id,(SELECT r.cliente_id FROM public.registrar r WHERE r.direccion_id=d.cpostal ORDER BY r.cliente_id LIMIT 1))))::text FROM public.direccion d",
            ct
        );
        var geography = await ReadGeography(c, tx, ct);
        var regions = Rows(geography["regions"]);
        var provinces = Rows(geography["provinces"]);
        var communes = Rows(geography["communes"]);
        var preferred = await Query(
            c,
            tx,
            "SELECT to_jsonb(t)::text FROM shopping_ui.address_preferences t",
            ct
        );
        var preferredMap = preferred.ToDictionary(x => Text(x, "rut"));
        var principalRows = await Query(
            c,
            tx,
            "SELECT to_jsonb(t)::text FROM shopping_ui.principals t",
            ct
        );
        var principalMap = principalRows.ToDictionary(x => Text(x, "rut"));
        var companyDirections = await Table("tienedirempresa");
        var companiesMap = companies.ToDictionary(x => Text(x, "rut"));
        var sellerMap = sellers.ToDictionary(x => Text(x, "run"));
        var clientMap = clients.ToDictionary(x => Text(x, "run"));
        var catMap = cats.ToDictionary(Id);
        var communeMap = communes.ToDictionary(Id);
        var provinceMap = provinces.ToDictionary(Id);
        var regionMap = regions.ToDictionary(Id);
        string Store(string rut) =>
            companiesMap.GetValueOrDefault(Text(sellerMap.GetValueOrDefault(rut), "empresa_id"))
                is JsonNode company
                ? Text(company, "nombre")
                : Name(sellerMap.GetValueOrDefault(rut));
        JsonObject Address(JsonNode row)
        {
            var co = communeMap.GetValueOrDefault(Text(row, "comuna_id"));
            var pr = provinceMap.GetValueOrDefault(Text(co, "provincia_id"));
            var re = regionMap.GetValueOrDefault(Text(pr, "region_id"));
            return new()
            {
                ["id"] = row["id"]!.DeepClone(),
                ["name"] = "Dirección " + Id(row),
                ["street"] = Text(row, "calle"),
                ["number"] = Text(row, "numero"),
                ["commune"] = Text(co, "nombre"),
                ["communeId"] = Number(row, "comuna_id"),
                ["province"] = Text(pr, "nombre"),
                ["region"] = Text(re, "nombre"),
                ["department"] = Text(row, "pasaje"),
                ["reference"] = Text(row, "sector"),
                ["primary"] = false,
            };
        }
        Dictionary<string, JsonNode?[]> Index(JsonArray rows, string key) =>
            rows.Where(x => Text(x, key) != "")
                .GroupBy(x => Text(x, key))
                .ToDictionary(g => g.Key, g => g.ToArray());
        var emailsClient = Index(emails, "cliente_id");
        var emailsSeller = Index(emails, "emprendedor_id");
        var emailsCompany = Index(emails, "empresa_id");
        var phonesClient = Index(phones, "cliente_id");
        var phonesSeller = Index(phones, "emprendedor_id");
        var phonesCompany = Index(phones, "empresa_id");
        var addressesClient = Index(addresses, "cliente_id");
        var addressesSeller = Index(addresses, "emprendedor_id");
        var sellersCompany = Index(sellers, "empresa_id");
        data["global:geography"] = new JsonObject
        {
            ["regions"] = regions.DeepClone(),
            ["provinces"] = provinces.DeepClone(),
            ["communes"] = communes.DeepClone(),
        };
        var catalog = new JsonArray();
        var chars = (await Table("caracteristicas")).ToDictionary(Id);
        var products = (await Table("producto")).ToDictionary(Id);
        var services = (await Table("servicio")).ToDictionary(Id);
        var offeringP = await Query(
            c,
            tx,
            "SELECT (to_jsonb(o)||jsonb_build_object('vigente',CURRENT_DATE BETWEEN fechainicio AND COALESCE(fechafin,'infinity'::date),'actual',fn_precio_producto(producto_id,emprendedor_id,caracteristicas_id)))::text FROM public.ofrecerp o WHERE caracteristicas_id IS NOT NULL AND precio IS NOT NULL",
            ct
        );
        var offeringS = await Query(
            c,
            tx,
            "SELECT (to_jsonb(o)||jsonb_build_object('vigente',CURRENT_DATE BETWEEN fechainicio AND COALESCE(fechafin,'infinity'::date),'actual',fn_precio_servicio(servicio_id,emprendedor_id)))::text FROM public.ofrecers o",
            ct
        );
        foreach (
            var group in offeringP.GroupBy(o =>
                (Product: Text(o, "producto_id"), Seller: Text(o, "emprendedor_id"))
            )
        )
        {
            var p = products[group.Key.Product]!;
            var description = p["descripción"] ?? new JsonObject();
            var variants = new JsonArray();
            foreach (var offer in group)
            {
                var ch = chars[Text(offer, "caracteristicas_id")];
                variants.Add(
                    new JsonObject
                    {
                        ["sku"] = Text(ch, "id"),
                        ["dbId"] = Number(ch, "id"),
                        ["size"] = Text(ch, "talla"),
                        ["color"] = Text(ch, "color"),
                        ["stock"] =
                            offer?["vigente"]?.GetValue<bool>() == true
                                ? Number(offer, "stock")
                                : 0,
                        ["price"] = Gross(Number(offer, "actual", Number(offer, "precio"))),
                        ["netPrice"] = Number(offer, "actual", Number(offer, "precio")),
                        ["regularPrice"] = Gross(Number(offer, "precio")),
                    }
                );
            }
            var first = chars[Text(group.First(), "caracteristicas_id")];
            var item = new JsonObject
            {
                ["id"] = CatalogId("Producto", Id(p), group.Key.Seller),
                ["dbId"] = Number(p, "id"),
                ["ownerRut"] = group.Key.Seller,
                ["createdAt"] = Text(p, "fecharegistro"),
                ["nombre"] = Text(p, "nombre"),
                ["tipo"] = "Producto",
                ["categoria"] = Text(catMap.GetValueOrDefault(Text(p, "categoria_id")), "nombre"),
                ["categoryId"] = Number(p, "categoria_id"),
                ["precio"] = Rows(variants).Min(v => Number(v, "price")),
                ["stock"] = Rows(variants).Sum(v => Number(v, "stock")),
                ["vendedor"] = Store(group.Key.Seller),
                ["variantes"] = variants,
                ["estado"] =
                    p["activo"]?.GetValue<bool>() == true
                    && p["ocultoporinactividad"]?.GetValue<bool>() != true
                        ? "Publicado"
                        : "Borrador",
                ["imagen"] = Text(description, "imagen", "/catalog/placeholder.svg"),
                ["relacionados"] = description["relacionados"]?.DeepClone() ?? new JsonArray(),
                ["imagenes"] = description["imagenes"]?.DeepClone() ?? new JsonArray(),
                ["descripcion"] = Text(description, "descripcion"),
                ["material"] = Text(first, "material"),
                ["marca"] = Text(first, "marca"),
                ["color"] = Text(first, "color"),
                ["talla"] = Text(first, "talla"),
                ["tamano"] = Text(first, "medidas"),
                ["peso"] = Number(description, "Peso", Number(first, "peso")) * 1000,
                ["dimensiones"] = new JsonObject
                {
                    ["ancho"] = Number(description, "Ancho"),
                    ["alto"] = Number(description, "Alto"),
                    ["fondo"] = Number(description, "Fondo"),
                },
                ["edad"] = Number(p, "edadminima"),
            };
            catalog.Add(item);
        }
        foreach (var o in offeringS)
        {
            var p = services[Text(o, "servicio_id")]!;
            var description = p["descripción"] ?? new JsonObject();
            catalog.Add(
                new JsonObject
                {
                    ["id"] = CatalogId("Servicio", Id(p), Text(o, "emprendedor_id")),
                    ["dbId"] = Number(p, "id"),
                    ["ownerRut"] = Text(o, "emprendedor_id"),
                    ["createdAt"] = Text(p, "fecharegistro"),
                    ["nombre"] = Text(p, "nombre"),
                    ["tipo"] = "Servicio",
                    ["categoria"] = Text(
                        catMap.GetValueOrDefault(Text(p, "categoria_id")),
                        "nombre"
                    ),
                    ["categoryId"] = Number(p, "categoria_id"),
                    ["precio"] = Gross(Number(o, "actual", Number(p, "precio"))),
                    ["netPrice"] = Number(o, "actual", Number(p, "precio")),
                    ["stock"] = null,
                    ["available"] =
                        o?["vigente"]?.GetValue<bool>() == true
                        && p["activo"]?.GetValue<bool>() == true,
                    ["estado"] =
                        p["activo"]?.GetValue<bool>() == true
                        && p["ocultoporinactividad"]?.GetValue<bool>() != true
                            ? "Publicado"
                            : "Borrador",
                    ["vendedor"] = Store(Text(o, "emprendedor_id")),
                    ["imagen"] = Text(description, "imagen", "/catalog/placeholder.svg"),
                    ["relacionados"] = description["relacionados"]?.DeepClone() ?? new JsonArray(),
                    ["imagenes"] = description["imagenes"]?.DeepClone() ?? new JsonArray(),
                    ["descripcion"] = Text(description, "descripcion"),
                    ["duracion"] = Text(p, "duracion"),
                    ["modalidad"] = Text(description, "Modalidad"),
                    ["edad"] = Number(p, "edadminima"),
                }
            );
        }
        var offers = await Query(
            c,
            tx,
            "SELECT jsonb_build_object('listing','P-'||t.producto_id||'-'||t.emprendedor_id,'id',o.id,'price',o.precio,'start',t.finicio,'end',t.ffin)::text FROM public.ofertarp t JOIN public.oferta o ON o.id=t.oferta_id WHERE CURRENT_DATE BETWEEN t.finicio AND COALESCE(t.ffin,'infinity'::date) UNION ALL SELECT jsonb_build_object('listing','S-'||t.servicio_id||'-'||t.emprendedor_id,'id',o.id,'price',o.precio,'start',t.finicio,'end',t.ffin)::text FROM public.ofertars t JOIN public.oferta o ON o.id=t.oferta_id WHERE CURRENT_DATE BETWEEN t.finicio AND COALESCE(t.ffin,'infinity'::date)",
            ct
        );
        var offersMap = offers
            .GroupBy(o => Text(o, "listing"))
            .ToDictionary(g => g.Key, g => g.OrderBy(o => Number(o, "price")).First());
        foreach (var item in catalog)
        {
            if (offersMap.GetValueOrDefault(Id(item)) is JsonNode offer)
                item!["oferta"] = new JsonObject
                {
                    ["id"] = offer["id"]!.DeepClone(),
                    ["precio"] = Gross(Number(offer, "price")),
                    ["inicio"] = Text(offer, "start"),
                    ["fin"] = offer["end"]?.DeepClone(),
                };
        }
        var listingStates = await Query(
            c,
            tx,
            "SELECT to_jsonb(t)::text FROM shopping_ui.listing_state t WHERE NOT active",
            ct
        );
        var retired = listingStates.Select(Id).ToHashSet();
        foreach (var listing in catalog)
            if (retired.Contains(Id(listing)) || listing?["available"]?.GetValue<bool>() == false)
                listing!["estado"] = "Borrador";
        var catalogMap = catalog.ToDictionary(Id);
        data[Key("catalog", "global")] = catalog;
        JsonObject Line(JsonNode raw)
        {
            var type = Text(raw, "tipo_item");
            var key = CatalogId(type, Text(raw, "item_id"), Text(raw, "emprendedor_id"));
            var item = catalogMap.GetValueOrDefault(key);
            return new()
            {
                ["id"] = key,
                ["dbId"] = Number(raw, "item_id"),
                ["sku"] = Text(raw, "caracteristicas_id"),
                ["name"] = Text(item, "nombre", type + " " + Text(raw, "item_id")),
                ["price"] = Gross(Number(raw, "preciounitario")),
                ["unitPrice"] = Gross(Number(raw, "preciounitario")),
                ["netPrice"] = Number(raw, "preciounitario"),
                ["qty"] = Number(raw, "cantidad"),
                ["seller"] = Store(Text(raw, "emprendedor_id")),
                ["sellerRut"] = Text(raw, "emprendedor_id"),
                ["type"] = type,
                ["image"] = Text(item, "imagen", "/catalog/placeholder.svg"),
                ["detail"] = Text(raw, "caracteristicas_id"),
            };
        }
        var directory = new JsonArray();
        foreach (
            var rut in clients
                .Select(x => Text(x, "run"))
                .Concat(sellers.Select(x => Text(x, "run")))
                .Distinct()
        )
        {
            var person = clientMap.GetValueOrDefault(rut) ?? sellerMap[rut];
            var isClient = clientMap.ContainsKey(rut);
            var roles = new JsonArray();
            if (isClient)
                roles.Add("Cliente");
            if (sellerMap.ContainsKey(rut))
                roles.Add("Emprendedor");
            if (principalMap.GetValueOrDefault(rut)?["allowed_roles"] is JsonArray allowed)
                roles = allowed.DeepClone().AsArray();
            directory.Add(
                new JsonObject
                {
                    ["id"] = rut,
                    ["rut"] = rut,
                    ["name"] = Name(person),
                    ["birthDate"] = Text(person, "fechanac"),
                    ["email"] = Text(
                        (isClient ? emailsClient : emailsSeller)
                            .GetValueOrDefault(rut, [])
                            .FirstOrDefault(),
                        "correo"
                    ),
                    ["phones"] = new JsonArray(
                        phonesClient
                            .GetValueOrDefault(rut, [])
                            .Concat(phonesSeller.GetValueOrDefault(rut, []))
                            .Select(e => (JsonNode?)JsonValue.Create(Text(e, "telefono")))
                            .ToArray()
                    ),
                    ["address"] = string.Join(
                        ", ",
                        addressesClient
                            .GetValueOrDefault(rut, [])
                            .Concat(addressesSeller.GetValueOrDefault(rut, []))
                            .DistinctBy(Id)
                            .Take(1)
                            .Select(a => Text(a, "calle") + " " + Text(a, "numero"))
                    ),
                    ["communeId"] = Number(
                        addressesClient
                            .GetValueOrDefault(rut, [])
                            .Concat(addressesSeller.GetValueOrDefault(rut, []))
                            .FirstOrDefault(),
                        "comuna_id"
                    ),
                    ["roles"] = roles,
                    ["canAdmin"] =
                        principalMap.GetValueOrDefault(rut)?["admin"]?.GetValue<bool>() == true,
                    ["status"] =
                        principalMap.GetValueOrDefault(rut)?["active"]?.GetValue<bool>() == false
                            ? "Inactivo"
                            : "Activo",
                }
            );
            var mine = new JsonArray(
                addressesClient
                    .GetValueOrDefault(rut, [])
                    .Concat(addressesSeller.GetValueOrDefault(rut, []))
                    .DistinctBy(Id)
                    .Select(a => (JsonNode?)Address(a!))
                    .ToArray()
            );
            if (mine.Count > 0)
            {
                var chosen = mine.FirstOrDefault(a =>
                    Id(a) == Text(preferredMap.GetValueOrDefault(rut), "address_id")
                ) ?? mine[0];
                chosen!["primary"] = true;
            }
            data[Key("addresses:" + rut, rut)] = mine;
        }
        data[Key("users", "global")] = directory;
        var companyRows = new JsonArray();
        foreach (var company in companies)
        {
            var rut = Text(company, "rut");
            var owner = sellersCompany.GetValueOrDefault(rut, []).FirstOrDefault();
            var companyDirection = companyDirections.FirstOrDefault(link =>
                Text(link, "empresa_id") == rut
            );
            var address = addresses.FirstOrDefault(a =>
                Id(a) == Text(companyDirection, "direccion_id")
            );
            var ownerAddress = addressesSeller
                .GetValueOrDefault(Text(owner, "run"), [])
                .Concat(addressesClient.GetValueOrDefault(Text(owner, "run"), []))
                .FirstOrDefault();
            companyRows.Add(
                new JsonObject
                {
                    ["id"] = rut,
                    ["rut"] = rut,
                    ["name"] = Text(company, "nombre"),
                    ["email"] = Text(
                        emailsCompany.GetValueOrDefault(rut, []).FirstOrDefault(),
                        "correo"
                    ),
                    ["phones"] = new JsonArray(
                        phonesCompany
                            .GetValueOrDefault(rut, [])
                            .Select(e => (JsonNode?)JsonValue.Create(Text(e, "telefono")))
                            .ToArray()
                    ),
                    ["address"] =
                        address == null
                            ? ""
                            : Text(address, "calle") + " " + Text(address, "numero"),
                    ["website"] = Text(company, "web"),
                    ["category"] = Text(company, "giro"),
                    ["comuna"] = Text(
                        communeMap.GetValueOrDefault(Text(address, "comuna_id")),
                        "nombre"
                    ),
                    ["communeId"] = Number(address, "comuna_id"),
                    ["status"] = "Activa",
                    ["hasPhysicalStore"] = address != null,
                    ["ownerRut"] = Text(owner, "run"),
                    ["owner"] = new JsonObject
                    {
                        ["name"] = Name(owner),
                        ["run"] = Text(owner, "run"),
                        ["email"] = Text(
                            emailsSeller
                                .GetValueOrDefault(Text(owner, "run"), [])
                                .Concat(emailsClient.GetValueOrDefault(Text(owner, "run"), []))
                                .FirstOrDefault(),
                            "correo"
                        ),
                        ["phone"] = Text(
                            phonesSeller
                                .GetValueOrDefault(Text(owner, "run"), [])
                                .Concat(phonesClient.GetValueOrDefault(Text(owner, "run"), []))
                                .FirstOrDefault(),
                            "telefono"
                        ),
                        ["address"] =
                            ownerAddress == null
                                ? ""
                                : Text(ownerAddress, "calle") + " " + Text(ownerAddress, "numero"),
                    },
                }
            );
        }
        data[Key("companies", "global")] = companyRows;
        JsonArray Branch(string? parent, int depth = 0) =>
            depth > 12
                ? new()
                : new JsonArray(
                    cats.Where(cat =>
                            (Text(cat, "categoria_id") == "" ? null : Text(cat, "categoria_id"))
                            == parent
                        )
                        .Select(cat =>
                            (JsonNode?)
                                new JsonObject
                                {
                                    ["id"] = cat!["id"]!.DeepClone(),
                                    ["name"] = Text(cat, "nombre"),
                                    ["children"] = Branch(Id(cat), depth + 1),
                                }
                        )
                        .ToArray()
                );
        var branches = Branch(null);
        var productCategories = products.Values.Select(p => Text(p, "categoria_id")).ToHashSet();
        var serviceCategories = services.Values.Select(p => Text(p, "categoria_id")).ToHashSet();
        bool ContainsCategory(JsonNode? node, HashSet<string> ids) =>
            ids.Contains(Id(node))
            || Rows(node?["children"]).Any(child => ContainsCategory(child, ids));
        data[Key("categories", "global")] = new JsonObject
        {
            ["Productos"] = new JsonArray(
                branches
                    .Where(b =>
                        ContainsCategory(b, productCategories)
                        || !ContainsCategory(b, serviceCategories)
                    )
                    .Select(b => b?.DeepClone())
                    .ToArray()
            ),
            ["Servicios"] = new JsonArray(
                branches
                    .Where(b => ContainsCategory(b, serviceCategories))
                    .Select(b => b?.DeepClone())
                    .ToArray()
            ),
        };
        var sales = await Table("venta");
        var shipping = (await Table("envio")).ToDictionary(x => Text(x, "seguimiento"));
        var lines = (await Table("vw_lineas_venta"))
            .GroupBy(x => Text(x, "venta_id"))
            .ToDictionary(x => x.Key, x => x.ToArray());
        var paid = await Query(
            c,
            tx,
            "SELECT to_jsonb(x)::text FROM (SELECT v.venta_id,m.* FROM public.vender v JOIN public.mediopago m ON m.id=v.mediopago_id) x",
            ct
        );
        var trackingRows = await Query(
            c,
            tx,
            "SELECT to_jsonb(t)::text FROM shopping_ui.shipment_tracking t",
            ct
        );
        var trackingMap = trackingRows.ToDictionary(x => Text(x, "shipment_id"));
        var paidMap = paid.GroupBy(x => Text(x, "venta_id"))
            .ToDictionary(x => x.Key, x => x.First());
        var addressMap = addresses.ToDictionary(Id);
        var emailClients = emails
            .Where(x => Text(x, "cliente_id") != "")
            .GroupBy(x => Text(x, "cliente_id"))
            .ToDictionary(x => x.Key, x => x.First());
        var phoneClients = phones
            .Where(x => Text(x, "cliente_id") != "")
            .GroupBy(x => Text(x, "cliente_id"))
            .ToDictionary(x => x.Key, x => x.First());
        var events = await Query(
            c,
            tx,
            "SELECT jsonb_build_object('order',order_id,'date',changed_at,'status',status)::text FROM shopping_ui.order_events ORDER BY changed_at",
            ct
        );
        var eventMap = events
            .GroupBy(e => Text(e, "order"))
            .ToDictionary(g => g.Key, g => g.ToArray());
        var orders = new JsonArray();
        foreach (
            var sale in sales
                .OrderByDescending(x => Text(x, "fecha"))
                .ThenByDescending(x => Number(x, "id"))
        )
        {
            var id = Id(sale);
            var orderLines = lines.GetValueOrDefault(id, []);
            var buyerRut = Text(sale, "cliente_id", Text(orderLines.FirstOrDefault(), "cliente_id"));
            var sellerRut = Text(sale, "emprendedor_id", Text(orderLines.FirstOrDefault(), "emprendedor_id"));
            var shipment = shipping.GetValueOrDefault(Text(sale, "envio_id"));
            var client = clientMap.GetValueOrDefault(buyerRut);
            var payment = paidMap.GetValueOrDefault(id);
            var address = addressMap.GetValueOrDefault(Text(shipment, "direccion_id"));
            orders.Add(
                new JsonObject
                {
                    ["id"] = id,
                    ["dbId"] = Number(sale, "id"),
                    ["createdAt"] = Text(sale, "fecha"),
                    ["date"] = DateTime.Parse(Text(sale, "fecha")).ToString("dd-MM-yyyy"),
                    ["customerRut"] = buyerRut,
                    ["customer"] = Name(client),
                    ["sellerRut"] = sellerRut,
                    ["store"] = Store(sellerRut),
                    ["email"] = Text(
                        emailClients.GetValueOrDefault(buyerRut),
                        "correo"
                    ),
                    ["phone"] = Text(
                        phoneClients.GetValueOrDefault(buyerRut),
                        "telefono"
                    ),
                    ["address"] =
                        address == null
                            ? "Retiro en tienda"
                            : Text(address, "calle") + " " + Text(address, "numero"),
                    ["status"] = UiStatus(
                        Text(eventMap.GetValueOrDefault(id)?.LastOrDefault(), "status", Text(sale, "estado"))
                    ),
                    ["dbStatus"] = Text(
                        eventMap.GetValueOrDefault(id)?.LastOrDefault(),
                        "status",
                        Text(sale, "estado")
                    ),
                    ["total"] = Number(sale, "total"),
                    ["net"] = Number(sale, "totalneto"),
                    ["iva"] = Number(sale, "montoiva"),
                    ["discount"] = Number(sale, "descuento"),
                    ["subtotal"] = Gross(Number(sale, "valorbruto")),
                    ["shipping"] = Number(shipment, "valor"),
                    ["payment"] = Text(payment, "tipo"),
                    ["cardLast4"] = Text(payment, "digitos"),
                    ["transferCode"] = Text(payment, "codigotransferencia"),
                    ["products"] = new JsonArray(orderLines.Select(l => (JsonNode?)Line(l!)).ToArray()),
                    ["dispatch"] =
                        shipment == null
                            ? null
                            : new JsonObject
                            {
                                ["carrier"] = Text(shipment, "empresa"),
                                ["dbId"] = Number(shipment, "seguimiento"),
                                ["tracking"] = Text(
                                    trackingMap.GetValueOrDefault(Text(shipment, "seguimiento")),
                                    "external_code",
                                    Text(shipment, "seguimiento")
                                ),
                                ["status"] = Text(shipment, "estado"),
                            },
                    ["history"] = new JsonArray(
                        eventMap.GetValueOrDefault(id, []).Select(e => e?.DeepClone()).ToArray()
                    ),
                }
            );
        }
        data[Key("orders", "global")] = orders;
        var quotes = await Table("cotizacion");
        var quoteRows = new JsonArray();
        foreach (var q in quotes)
        {
            var items = new JsonArray();
            foreach (var l in Rows(q?["detalle"]))
                items.Add(
                    Line(
                        new JsonObject
                        {
                            ["tipo_item"] = l?["servicio_id"] != null ? "Servicio" : "Producto",
                            ["item_id"] = (l?["producto_id"] ?? l?["servicio_id"])?.DeepClone(),
                            ["emprendedor_id"] = Text(q, "emprendedor_id"),
                            ["caracteristicas_id"] = l?["caracteristicas_id"]?.DeepClone(),
                            ["cantidad"] = l?["cantidad"]?.DeepClone(),
                            ["preciounitario"] = l?["precio_unitario"]?.DeepClone(),
                        }
                    )
                );
            quoteRows.Add(
                new JsonObject
                {
                    ["id"] = Id(q),
                    ["dbId"] = Number(q, "id"),
                    ["customerRut"] = Text(q, "cliente_id"),
                    ["sellerRut"] = Text(q, "emprendedor_id"),
                    ["vendor"] = Store(Text(q, "emprendedor_id")),
                    ["createdAt"] = Text(q, "fecha"),
                    ["emittedDate"] = Text(q, "fecha"),
                    ["validUntil"] = DateTime
                        .Parse(Text(q, "fecha"))
                        .AddDays(15)
                        .ToString("dd/MM/yyyy"),
                    ["status"] =
                        DateTime.Today > DateTime.Parse(Text(q, "fecha")).AddDays(15)
                        && Text(q, "estado") != "Aceptada por el cliente"
                            ? "Expirada"
                            : Text(q, "estado"),
                    ["total"] = Number(q, "total"),
                    ["items"] = items,
                    ["history"] = new JsonArray(),
                }
            );
        }
        data[Key("quotes", "global")] = quoteRows;
        var returns = await Query(
            c,
            tx,
            "SELECT (to_jsonb(c)||jsonb_build_object('return',to_jsonb(d),'requestedQty',coalesce(r.quantity,nullif(c.cantidaddevuelta,0),c.cantidad),'images',coalesce(r.images,'[]'::jsonb)))::text FROM public.comprar c JOIN public.devolucion d ON d.id=c.devolucion_id LEFT JOIN shopping_ui.return_requests r ON r.return_id=d.id",
            ct
        );
        data[Key("returns", "global")] = new JsonArray(
            returns
                .Select(row =>
                    (JsonNode?)
                        new JsonObject
                        {
                            ["id"] = Text(row?["return"], "id"),
                            ["orderId"] = Text(row, "venta_id"),
                            ["itemKey"] = Text(row, "venta_id") + ":" + Text(row, "producto_id"),
                            ["productId"] = CatalogId(
                                "Producto",
                                Text(row, "producto_id"),
                                Text(row, "emprendedor_id")
                            ),
                            ["sku"] = Text(row, "caracteristicas_id"),
                            ["product"] = Text(
                                products.GetValueOrDefault(Text(row, "producto_id")),
                                "nombre"
                            ),
                            ["qty"] = Number(row, "requestedQty"),
                            ["images"] = row?["images"]?.DeepClone(),
                            ["price"] = Number(row?["return"], "valor"),
                            ["reason"] = Text(row?["return"], "motivo"),
                            ["customerRut"] = Text(row, "cliente_id"),
                            ["sellerRut"] = Text(row, "emprendedor_id"),
                            ["status"] = Text(row, "estadodevolucion"),
                            ["date"] = Text(row, "fechadevolucion"),
                            ["restocked"] = Text(row, "estadodevolucion") == "Aprobada",
                            ["history"] = new JsonArray(Text(row, "estadodevolucion")),
                        }
                )
                .ToArray()
        );
        var messages = await Query(
            c,
            tx,
            "SELECT (to_jsonb(v)||to_jsonb(m))::text FROM public.vw_comunicaciones v JOIN public.mensajeria m ON m.id=v.mensajeria_id",
            ct
        );
        var threads = new JsonArray();
        var messageRows = new JsonArray();
        foreach (
            var group in messages
                .Where(x => Text(x, "pregunta_id") == "")
                .GroupBy(x =>
                    (
                        Type: Text(x, "tipo_item"),
                        Item: Text(x, "item_id"),
                        Buyer: Text(x, "cliente_id"),
                        Seller: Text(x, "emprendedor_id")
                    )
                )
        )
        {
            var id = $"{group.Key.Type[0]}:{group.Key.Item}:{group.Key.Buyer}:{group.Key.Seller}";
            threads.Add(
                new JsonObject
                {
                    ["id"] = id,
                    ["customerRut"] = group.Key.Buyer,
                    ["sellerRut"] = group.Key.Seller,
                    ["name"] = Store(group.Key.Seller),
                    ["customerName"] = Name(clientMap.GetValueOrDefault(group.Key.Buyer)),
                    ["initials"] = Store(group.Key.Seller)[
                        ..Math.Min(2, Store(group.Key.Seller).Length)
                    ],
                    ["productId"] = CatalogId(group.Key.Type, group.Key.Item, group.Key.Seller),
                    ["lastMsg"] = Text(group.OrderBy(x => Text(x, "tiempo")).Last(), "texto"),
                    ["unread"] = 0,
                }
            );
            foreach (var m in group.OrderBy(x => Text(x, "tiempo")))
                messageRows.Add(
                    new JsonObject
                    {
                        // A delivered message can be associated with a product and a service
                        // using the same mensajeria.id. Keep the row identity stable within
                        // its conversation so the shared collection never contains duplicate IDs.
                        ["id"] = $"{group.Key.Type[0]}:{group.Key.Item}:{group.Key.Buyer}:{group.Key.Seller}:{Id(m)}",
                        ["conversationId"] = id,
                        ["customerRut"] = group.Key.Buyer,
                        ["sellerRut"] = group.Key.Seller,
                        ["senderRut"] =
                            Text(m, "emisor") == "Cliente" ? group.Key.Buyer : group.Key.Seller,
                        ["from"] = Text(m, "emisor") == "Cliente" ? "me" : "store",
                        ["text"] = Text(m, "texto"),
                        ["createdAt"] = Text(m, "tiempo"),
                        ["time"] = Text(m, "tiempo"),
                    }
                );
        }
        // Conversaciones nuevas aún sin mensajes: sólo metadatos de navegación, nunca ejemplos.
        foreach (var stored in Rows(data.GetValueOrDefault(Key("conversations", "global"))))
            if (!threads.Any(t => Id(t) == Id(stored)))
                threads.Add(stored?.DeepClone());
        data[Key("conversations", "global")] = threads;
        data[Key("messages", "global")] = messageRows;
        var questions = await Query(
            c,
            tx,
            "SELECT (to_jsonb(x)||to_jsonb(p))::text FROM (SELECT 'Producto' AS tipo,producto_id AS item,cliente_id,emprendedor_id,pregunta_id FROM public.preguntarp UNION ALL SELECT 'Servicio',servicio_id,cliente_id,emprendedor_id,pregunta_id FROM public.preguntars) x JOIN public.pregunta p ON p.id=x.pregunta_id",
            ct
        );
        var ratings = await Query(
            c,
            tx,
            "SELECT (to_jsonb(x)||to_jsonb(c))::text FROM (SELECT 'Producto' AS tipo,producto_id AS item,cliente_id,emprendedor_id,calificacion_id,fecha FROM public.calificarp UNION ALL SELECT 'Servicio',servicio_id,cliente_id,emprendedor_id,calificacion_id,fecha FROM public.calificars) x JOIN public.calificacion c ON c.id=x.calificacion_id",
            ct
        );
        var questionsMap = questions
            .GroupBy(q => CatalogId(Text(q, "tipo"), Text(q, "item"), Text(q, "emprendedor_id")))
            .ToDictionary(g => g.Key, g => g.ToArray());
        var ratingsMap = ratings
            .GroupBy(q => CatalogId(Text(q, "tipo"), Text(q, "item"), Text(q, "emprendedor_id")))
            .ToDictionary(g => g.Key, g => g.ToArray());
        var answersMap = messages
            .Where(m => Text(m, "emisor") == "Emprendedor" && Text(m, "pregunta_id") != "")
            .GroupBy(m => Text(m, "pregunta_id"))
            .ToDictionary(g => g.Key, g => g.OrderBy(m => Text(m, "tiempo")).First());
        foreach (var product in catalog)
        {
            var key = Id(product);
            var sellerAddress = addressesSeller
                .GetValueOrDefault(Text(product, "ownerRut"), [])
                .FirstOrDefault();
            product!["comuna"] = Text(
                communeMap.GetValueOrDefault(Text(sellerAddress, "comuna_id")),
                "nombre"
            );
            var qRows = new JsonArray();
            foreach (var q in questionsMap.GetValueOrDefault(key, []))
            {
                var answer = answersMap.GetValueOrDefault(Id(q));
                qRows.Add(
                    new JsonObject
                    {
                        ["id"] = Id(q),
                        ["customerRut"] = Text(q, "cliente_id"),
                        ["user"] = Name(clientMap.GetValueOrDefault(Text(q, "cliente_id"))),
                        ["question"] = Text(q, "texto"),
                        ["createdAt"] = Text(q, "tiempo"),
                        ["date"] = Text(q, "tiempo"),
                        ["answer"] = answer == null ? null : Text(answer, "texto"),
                        ["answerDate"] = Text(answer, "tiempo"),
                    }
                );
            }
            data[Key("questions:" + key, "global")] = qRows;
            var reviewRows = new JsonArray(
                ratingsMap
                    .GetValueOrDefault(key, [])
                    .Select(q =>
                        (JsonNode?)
                            new JsonObject
                            {
                                ["id"] = Id(q),
                                ["customerRut"] = Text(q, "cliente_id"),
                                ["author"] = Name(
                                    clientMap.GetValueOrDefault(Text(q, "cliente_id"))
                                ),
                                ["rating"] = Number(q, "puntaje"),
                                ["comment"] = Text(q, "comentario"),
                                ["date"] = Text(q, "fecha"),
                                ["createdAt"] = Text(q, "fecha"),
                                ["verified"] = true,
                            }
                    )
                    .ToArray()
            );
            data[Key("reviews:" + key, "global")] = reviewRows;
            product!["reviews"] = reviewRows.Count;
            product["rating"] =
                reviewRows.Count == 0 ? null : reviewRows.Average(x => (double)Number(x, "rating"));
        }
        var wishes = await Query(
            c,
            tx,
            "SELECT jsonb_build_object('type','Producto','item',producto_id,'rut',cliente_id)::text FROM public.desearp UNION ALL SELECT jsonb_build_object('type','Servicio','item',servicio_id,'rut',cliente_id)::text FROM public.desears",
            ct
        );
        var firstCatalog = catalog
            .GroupBy(x => (Text(x, "tipo"), Text(x, "dbId")))
            .ToDictionary(g => g.Key, g => g.First());
        foreach (var group in wishes.GroupBy(x => Text(x, "rut")))
            data[Key("wishlist", group.Key)] = new JsonArray(
                group
                    .Select(w =>
                        firstCatalog
                            .GetValueOrDefault((Text(w, "type"), Text(w, "item")))
                            ?.DeepClone()
                    )
                    .Where(x => x != null)
                    .ToArray()
            );
    }

    public static string Name(JsonNode? person) =>
        person == null ? "" : (Text(person, "nombre") + " " + Text(person, "apellido")).Trim();

    public static string UiStatus(string status) =>
        status switch
        {
            "En Preparación" => "En preparación",
            "Despachado" => "Enviado",
            "Cancelada" => "Cancelado",
            _ => status,
        };

    public static string DbStatus(string status) =>
        status switch
        {
            "En preparación" => "En Preparación",
            "Enviado" => "Despachado",
            "Cancelado" => "Cancelada",
            _ => status,
        };
}
