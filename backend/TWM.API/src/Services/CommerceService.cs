using System.Security.Claims;
using System.Text.Json.Nodes;
using Npgsql;
using TWM.API.Dtos;
using TWM.API.Models;
using static TWM.API.Services.StateService;

namespace TWM.API.Services;

public sealed class CommerceService(DatabaseService database, StateService state)
{
    sealed record Plan(
        string Seller,
        int? AddressId,
        JsonArray Lines,
        decimal Width,
        decimal Height,
        decimal Depth,
        decimal Weight,
        bool FixedShipping,
        JsonObject Totals
    );

    async Task<Plan> Calculate(
        NpgsqlConnection c,
        NpgsqlTransaction? tx,
        CheckoutRequest request,
        ClaimsPrincipal user,
        CancellationToken ct
    )
    {
        if (!user.IsInRole(Roles.Buyer))
            throw new ForbiddenException();
        var rut = Rut(user);
        if (
            request.Items.Count is < 1 or > 100
            || request.DeliveryMode is not ("Despacho" or "Retiro")
        )
            throw new ArgumentException("Compra inválida.");
        var client = await RelationalStore.Query(
            c,
            tx,
            "SELECT jsonb_build_object('age',extract(year from age(CURRENT_DATE,fechanac)))::text FROM public.cliente WHERE run=@rut",
            ct,
            ("rut", rut)
        );
        if (client.Count == 0)
            throw new ArgumentException("Esta cuenta necesita un perfil de cliente para comprar.");
        int? addressId = null;
        if (request.Address != null && int.TryParse(request.Address.Id, out var aid))
        {
            var found = await RelationalStore.Query(
                c,
                tx,
                "SELECT jsonb_build_object('id',direccion_id)::text FROM public.registrar WHERE cliente_id=@rut AND direccion_id=@id",
                ct,
                ("rut", rut),
                ("id", aid)
            );
            if (found.Count > 0)
                addressId = aid;
        }
        if (request.DeliveryMode == "Despacho" && addressId == null)
            throw new ArgumentException("Selecciona una dirección real de tu cuenta.");
        string? seller = null;
        var lines = new JsonArray();
        decimal netBase = 0,
            width = 0,
            height = 0,
            depth = 0,
            weight = 0;
        foreach (var line in request.Items)
        {
            var parts = line.Id.Split('-');
            if (
                parts.Length < 4
                || parts[0] is not ("P" or "S")
                || !int.TryParse(parts[1], out var item)
            )
                throw new ArgumentException("El artículo no pertenece al catálogo cargado.");
            var owner = string.Join('-', parts.Skip(2));
            var retired = await RelationalStore.Query(
                c,
                tx,
                "SELECT jsonb_build_object('id',id)::text FROM shopping_ui.listing_state WHERE id=@id AND NOT active",
                ct,
                ("id", line.Id)
            );
            if (retired.Count > 0)
                throw new ArgumentException("La publicación fue retirada por el vendedor.");
            seller ??= owner;
            if (owner != seller)
                throw new ArgumentException("Cada compra corresponde a un vendedor.");
            var qty = line.Qty;
            if (qty < 1 || qty % 1 != 0 || qty > 100000)
                throw new ArgumentException("Cantidad inválida.");
            var service = parts[0] == "S";
            JsonArray found;
            int variant = 0;
            if (service)
                found = await RelationalStore.Query(
                    c,
                    tx,
                    "SELECT jsonb_build_object('net',fn_precio_servicio(s.id,o.emprendedor_id),'age',s.edadminima,'mode',s.\"descripción\"->>'Modalidad','name',s.nombre,'seller',coalesce(e.nombre,r.nombre||' '||r.apellido))::text FROM public.servicio s JOIN public.ofrecers o ON o.servicio_id=s.id JOIN public.emprendedor r ON r.run=o.emprendedor_id LEFT JOIN public.empresa e ON e.rut=r.empresa_id WHERE s.id=@id AND o.emprendedor_id=@seller AND s.activo AND NOT s.ocultoporinactividad",
                    ct,
                    ("id", item),
                    ("seller", owner)
                );
            else
            {
                if (!int.TryParse(line.Sku, out variant))
                    throw new ArgumentException("Selecciona una variante real.");
                found = await RelationalStore.Query(
                    c,
                    tx,
                    "SELECT jsonb_build_object('net',fn_precio_producto(p.id,o.emprendedor_id,o.caracteristicas_id),'age',p.edadminima,'stock',o.stock,'width',p.descripción->'Ancho','height',p.descripción->'Alto','depth',p.descripción->'Fondo','weight',ch.peso,'name',p.nombre,'seller',coalesce(e.nombre,r.nombre||' '||r.apellido))::text FROM public.producto p JOIN public.ofrecerp o ON o.producto_id=p.id JOIN public.caracteristicas ch ON ch.id=o.caracteristicas_id JOIN public.emprendedor r ON r.run=o.emprendedor_id LEFT JOIN public.empresa e ON e.rut=r.empresa_id WHERE p.id=@id AND o.emprendedor_id=@seller AND o.caracteristicas_id=@variant AND p.activo AND NOT p.ocultoporinactividad",
                    ct,
                    ("id", item),
                    ("seller", owner),
                    ("variant", variant)
                );
            }
            var product = found.FirstOrDefault()
                ?? throw new ArgumentException("Artículo no disponible.");
            if (product["net"] == null)
                throw new ArgumentException("La oferta del vendedor no está vigente.");
            if (Text(product, "seller") != request.Vendor)
                throw new ArgumentException("El vendedor seleccionado cambió.");
            if (Number(client[0], "age") < Number(product, "age"))
                throw new ArgumentException("No cumples la edad mínima del artículo.");
            if (service && Text(product, "mode") == "Presencial" && addressId == null)
                throw new ArgumentException(
                    "El servicio presencial requiere una dirección de tu cuenta."
                );
            var needed = request
                .Items.Where(x => x.Id == line.Id && (x.Sku ?? "") == (line.Sku ?? ""))
                .Sum(x => x.Qty);
            if (!service && Number(product, "stock") < needed)
                throw new ArgumentException("Stock insuficiente.");
            var price = Number(product, "net");
            if (!string.IsNullOrEmpty(line.QuoteId))
            {
                var quoted = await RelationalStore.Query(
                    c,
                    tx,
                    "SELECT jsonb_build_object('net',(d->>'precio_unitario')::numeric,'qty',(d->>'cantidad')::int)::text FROM public.cotizacion q CROSS JOIN LATERAL jsonb_array_elements(q.detalle) d WHERE q.id=@quote AND q.cliente_id=@rut AND q.emprendedor_id=@seller AND q.estado='Aceptada por el cliente' AND CURRENT_DATE<=q.fecha+15 AND ((@service AND (d->>'servicio_id')::int=@item) OR (NOT @service AND (d->>'producto_id')::int=@item AND (d->>'caracteristicas_id')::int=@variant)) AND NOT EXISTS(SELECT 1 FROM shopping_ui.used_quotes u WHERE u.quote_id=q.id)",
                    ct,
                    (
                        "quote",
                        int.TryParse(line.QuoteId, out var quoteId)
                            ? quoteId
                            : throw new ArgumentException(
                                "Cotización inválida, utilizada o vencida."
                            )
                    ),
                    ("rut", rut),
                    ("seller", owner),
                    ("item", item),
                    ("variant", variant),
                    ("service", service)
                );
                if (quoted.Count == 0 || needed > Number(quoted[0], "qty"))
                    throw new ArgumentException("Cotización inválida, utilizada o vencida.");
                price = Number(quoted[0], "net");
            }
            if (RelationalStore.Gross(price) != line.Price)
                throw new ArgumentException("El precio cambió. Actualiza el carrito.");
            netBase += price * qty;
            if (!service)
            {
                width = Math.Max(width, Number(product, "width"));
                depth = Math.Max(depth, Number(product, "depth"));
                height += Number(product, "height") * qty;
                weight += Number(product, "weight") * qty;
            }
            lines.Add(
                new JsonObject
                {
                    ["id"] = line.Id,
                    ["type"] = service ? "Servicio" : "Producto",
                    ["dbId"] = item,
                    ["variant"] = variant,
                    ["qty"] = qty,
                    ["age"] = Number(product, "age"),
                    ["net"] = price,
                    ["quoteId"] = line.QuoteId ?? "",
                }
            );
        }
        var discounts = await RelationalStore.Query(
            c,
            tx,
            "SELECT jsonb_build_object('frequent',count(*) FILTER(WHERE fecha>=date_trunc('month',CURRENT_DATE))>5,'inactive',max(fecha) IS NOT NULL AND CURRENT_DATE BETWEEN (max(fecha)+interval '6 months')::date AND (max(fecha)+interval '6 months 45 days')::date)::text FROM public.venta WHERE cliente_id=@rut AND estado IN ('Entregado','Recibido')",
            ct,
            ("rut", rut)
        );
        var percent =
            discounts[0]?["frequent"]?.GetValue<bool>() == true ? 10
            : discounts[0]?["inactive"]?.GetValue<bool>() == true ? 5
            : 0;
        var discount = Math.Round(netBase * percent / 100m, MidpointRounding.AwayFromZero);
        var net = netBase - discount;
        var iva = Math.Round(net * .19m, MidpointRounding.AwayFromZero);
        var hasShippingDimensions = weight > 0 && width > 0 && depth > 0 && height > 0;
        var shipping = request.DeliveryMode == "Despacho" && hasShippingDimensions
            ? Math.Round(2000 + width * depth * height * .25m, MidpointRounding.AwayFromZero)
            : 0;
        var fixedShipping = false;
        var custom = await RelationalStore.Query(
            c,
            tx,
            "SELECT payload::text FROM shopping_ui.documents WHERE id='global:zones'",
            ct
        );
        var method = await RelationalStore.Query(
            c,
            tx,
            "SELECT payload::text FROM shopping_ui.documents WHERE id=@id",
            ct,
            ("id", Key("shippingMethod", seller!))
        );
        if (
            request.DeliveryMode == "Despacho"
            && method.FirstOrDefault()?.ToString() == "zona"
            && addressId != null
        )
        {
            var destination = await RelationalStore.Query(
                c,
                tx,
                "SELECT jsonb_build_object('comuna',co.nombre,'communeId',co.id,'provincia',pr.nombre,'region',re.nombre)::text FROM public.direccion d JOIN public.comuna co ON co.id=d.comuna_id JOIN public.provincia pr ON pr.id=co.provincia_id JOIN public.region re ON re.id=pr.region_id WHERE d.id=@id",
                ct,
                ("id", addressId.Value)
            );
            var zone = Rows(custom.FirstOrDefault())
                .FirstOrDefault(z =>
                    Text(z, "ownerRut") == seller
                    && (
                        Number(z, "communeId") > 0
                            ? Number(z, "communeId") == Number(destination.FirstOrDefault(), "communeId")
                            : Text(z, "comuna") == Text(destination.FirstOrDefault(), "comuna")
                                && Text(z, "provincia") == Text(destination.FirstOrDefault(), "provincia")
                                && Text(z, "region") == Text(destination.FirstOrDefault(), "region")
                    )
                );
            if (zone == null)
                throw new ArgumentException("El vendedor no tiene una tarifa para esta comuna.");
            shipping = Number(zone, "rate");
            fixedShipping = true;
        }
        if (request.DeliveryMode == "Despacho" && !fixedShipping && !hasShippingDimensions)
            throw new ArgumentException(
                "No se puede calcular el despacho: configura una tarifa para la comuna o completa el peso y las dimensiones del artículo."
            );
        return new(
            seller!,
            addressId,
            lines,
            width,
            height,
            depth,
            weight,
            fixedShipping,
            new()
            {
                ["subtotal"] = RelationalStore.Gross(netBase),
                ["discount"] = RelationalStore.Gross(netBase) - net - iva,
                ["net"] = net,
                ["iva"] = iva,
                ["shipping"] = shipping,
                ["total"] = net + iva + shipping,
            }
        );
    }

    public async Task<CheckoutPreviewResponse> Preview(
        CheckoutRequest request,
        ClaimsPrincipal user,
        CancellationToken ct
    )
    {
        await using var c = await database.Open(ct);
        var p = await Calculate(c, null, request, user, ct);
        return CheckoutPreviewResponse.From(p.Totals);
    }

    public async Task<CheckoutResponse> Checkout(
        CheckoutRequest request,
        ClaimsPrincipal user,
        CancellationToken ct
    )
    {
        if (!Guid.TryParse(request.RequestId, out _))
            throw new ArgumentException("Identificador de operación inválido.");
        var rut = Rut(user);
        await using var c = await database.Open(ct);
        await using var tx = await c.BeginTransactionAsync(ct);
        await state.Lock(c, tx, ct);
        var existing = await RelationalStore.Query(
            c,
            tx,
            "SELECT jsonb_build_object('id',order_id)::text FROM shopping_ui.checkout_requests WHERE owner=@rut AND request_id=@request",
            ct,
            ("rut", rut),
            ("request", request.RequestId)
        );
        if (existing.Count > 0)
        {
            var snapshot = await state.Load(c, tx, ct);
            return new CheckoutResponse(
                List(snapshot, "orders").FirstOrDefault(o => Id(o) == Id(existing[0]))?.DeepClone(),
                state.Snapshot(snapshot, await state.Revision(c, tx, ct), user)
            );
        }
        var plan = await Calculate(c, tx, request, user, ct);
        if (
            request.Payment is not ("Tarjeta" or "Transferencia")
            || request.Payment == "Tarjeta"
                && !System.Text.RegularExpressions.Regex.IsMatch(
                    request.CardLast4 ?? "",
                    @"^\d{4}$"
                )
            || request.Payment == "Transferencia"
                && (request.TransferCode ?? "").Length is < 5 or > 80
        )
            throw new ArgumentException("Medio de pago inválido.");
        var quotes = plan
            .Lines.Select(x => Text(x, "quoteId"))
            .Where(x => x != "")
            .Distinct()
            .ToArray();
        if (quotes.Length > 1)
            throw new ArgumentException("Usa una cotización por compra.");
        if (quotes.Length == 1)
            await RelationalStore.Exec(
                c,
                tx,
                "SELECT set_config('shopping.quote_id',@quote,true)",
                ct,
                ("quote", quotes[0])
            );
        int? shippingId = null;
        if (
            request.DeliveryMode == "Despacho"
            && (Number(plan.Totals, "shipping") > 0 || plan.FixedShipping)
        )
        {
            shippingId = await RelationalStore.Next(c, tx, "envio", "seguimiento", ct);
            var shipping = new JsonObject
            {
                ["seguimiento"] = shippingId.Value,
                ["cliente_id"] = rut,
                ["direccion_id"] = plan.AddressId!.Value,
                ["empresa"] = "Por asignar",
                ["fechasalida"] = DateTime.Today.ToString("yyyy-MM-dd"),
                ["fechallegada"] = null,
                ["valor"] = Number(plan.Totals, "shipping"),
            };
            if (!plan.FixedShipping)
            {
                shipping["peso"] = plan.Weight;
                shipping["altura"] = plan.Height;
                shipping["ancho"] = plan.Width;
                shipping["fondo"] = plan.Depth;
            }
            await RelationalStore.Insert(
                c,
                tx,
                "envio",
                shipping,
                ct
            );
        }
        var orderId = await RelationalStore.Next(c, tx, "venta", "id", ct);
        await RelationalStore.Insert(
            c,
            tx,
            "venta",
            new JsonObject
            {
                ["id"] = orderId,
                ["cliente_id"] = rut,
                ["emprendedor_id"] = plan.Seller,
                ["fecha"] = DateTime.Today.ToString("yyyy-MM-dd"),
                ["fechahora"] = DateTime.Now,
                ["valorbruto"] = (int)Math.Round(Number(plan.Totals, "subtotal") / 1.19m),
                ["iva"] = 19,
                ["descuento"] = (int)Math.Round(Number(plan.Totals, "discount") / 1.19m),
                ["descuentomanual"] = 0,
                ["porcentajedescuento"] = 0,
                ["totalneto"] = (int)Number(plan.Totals, "net"),
                ["montoiva"] = (int)Number(plan.Totals, "iva"),
                ["total"] = (int)Number(plan.Totals, "total"),
                ["despacho"] = shippingId.HasValue,
                ["envio_id"] = shippingId,
                ["estado"] = "En Preparación",
                ["descripcion"] = "Venta registrada desde Shopping",
            },
            ct
        );
        foreach (var line in plan.Lines.GroupBy(x => (Id(x), Text(x, "variant"))))
        {
            var row = line.First()!;
            var service = Text(row, "type") == "Servicio";
            var qty = (int)line.Sum(x => Number(x, "qty"));
            if (service)
                await RelationalStore.Insert(
                    c,
                    tx,
                    "contratar",
                    new JsonObject
                    {
                        ["servicio_id"] = (int)Number(row, "dbId"),
                        ["venta_id"] = orderId,
                        ["cliente_id"] = rut,
                        ["emprendedor_id"] = plan.Seller,
                        ["cantidad"] = qty,
                        ["preciounitario"] = (int)Number(row, "net"),
                        ["edadminimaaplicada"] = (int)Number(row, "age"),
                        ["direccion_id"] = plan.AddressId,
                    },
                    ct
                );
            else
            {
                await RelationalStore.Insert(
                    c,
                    tx,
                    "comprar",
                    new JsonObject
                    {
                        ["producto_id"] = (int)Number(row, "dbId"),
                        ["caracteristicas_id"] = (int)Number(row, "variant"),
                        ["venta_id"] = orderId,
                        ["cliente_id"] = rut,
                        ["emprendedor_id"] = plan.Seller,
                        ["cantidad"] = qty,
                        ["preciounitario"] = (int)Number(row, "net"),
                        ["edadminimaaplicada"] = (int)Number(row, "age"),
                    },
                    ct
                );
                if (
                    !await RelationalStore.HasTriggerFunction(
                        c,
                        tx,
                        "comprar",
                        "tg_descuento_stock",
                        ct
                    )
                )
                    await RelationalStore.MoveStock(
                        c,
                        tx,
                        (int)Number(row, "dbId"),
                        plan.Seller,
                        (int)Number(row, "variant"),
                        qty,
                        ct
                    );
            }
        }
        var total = await RelationalStore.Query(
            c,
            tx,
            "SELECT jsonb_build_object('total',total)::text FROM public.venta WHERE id=@id",
            ct,
            ("id", orderId)
        );
        var paymentId = await RelationalStore.Next(c, tx, "mediopago", "id", ct);
        await RelationalStore.Insert(
            c,
            tx,
            "mediopago",
            new JsonObject
            {
                ["id"] = paymentId,
                ["cliente_id"] = rut,
                ["tipo"] = request.Payment,
                ["marca"] = request.Payment == "Tarjeta" ? "Tarjeta" : "",
                ["digitos"] = request.Payment == "Tarjeta" ? request.CardLast4 : null,
                ["codigotransferencia"] = request.TransferCode ?? "",
            },
            ct
        );
        await RelationalStore.Insert(
            c,
            tx,
            "vender",
            new JsonObject
            {
                ["venta_id"] = orderId,
                ["mediopago_id"] = paymentId,
                ["fecha"] = DateTime.Today.ToString("yyyy-MM-dd"),
                ["monto"] = (int)Number(total[0], "total"),
            },
            ct
        );
        await RelationalStore.Exec(
            c,
            tx,
            "INSERT INTO shopping_ui.order_events(order_id,status) VALUES(@id,'En preparación')",
            ct,
            ("id", orderId)
        );
        await RelationalStore.Exec(
            c,
            tx,
            "INSERT INTO shopping_ui.checkout_requests VALUES(@rut,@request,@order)",
            ct,
            ("rut", rut),
            ("request", request.RequestId),
            ("order", orderId.ToString())
        );
        foreach (var quote in quotes)
            await RelationalStore.Exec(
                c,
                tx,
                "INSERT INTO shopping_ui.used_quotes VALUES(@quote,@order)",
                ct,
                ("quote", int.Parse(quote)),
                ("order", orderId)
            );
        var savedCart = await RelationalStore.Query(
            c,
            tx,
            "SELECT payload::text FROM shopping_ui.documents WHERE id=@id",
            ct,
            ("id", Key("cart", rut))
        );
        var cart = Rows(savedCart.FirstOrDefault());
        await state.Save(
            c,
            tx,
            "cart",
            rut,
            new JsonArray(
                cart.Where(x => Text(x, "seller") != request.Vendor)
                    .Select(x => x?.DeepClone())
                    .ToArray()
            ),
            ct
        );
        await state.Bump(c, tx, ct);
        var data = await state.Load(c, tx, ct);
        var revision = await state.Revision(c, tx, ct);
        await tx.CommitAsync(ct);
        return new CheckoutResponse(
            List(data, "orders").First(o => Id(o) == orderId.ToString())!.DeepClone(),
            state.Snapshot(data, revision, user)
        );
    }
}
