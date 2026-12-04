using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using Npgsql;
using TWM.API.Dtos;
using static TWM.API.Services.StateService;

namespace TWM.API.Services;

public sealed class AccountService(DatabaseService database)
{
    public static string Rut(string value)
    {
        var clean = value.Replace(".", "").Replace("-", "").Trim().ToUpperInvariant();
        if (clean.Length is < 8 or > 9 || !clean[..^1].All(char.IsAsciiDigit))
            throw new ArgumentException("RUT inválido.");
        int sum = 0,
            m = 2;
        foreach (var digit in clean[..^1].Reverse())
        {
            sum += (digit - '0') * m;
            m = m == 7 ? 2 : m + 1;
        }
        var n = 11 - sum % 11;
        var dv =
            n == 11 ? "0"
            : n == 10 ? "K"
            : n.ToString();
        if (clean[^1].ToString() != dv)
            throw new ArgumentException("RUT inválido.");
        return clean[..^1] + "-" + dv;
    }

    public async Task<JsonObject?> Profile(string rut, CancellationToken ct)
    {
        await using var c = await database.Open(ct);
        var rows = await RelationalStore.Query(
            c,
            null,
            """
            SELECT jsonb_build_object('rut',coalesce(c.run,e.run),'run',coalesce(c.run,e.run),'nombre',coalesce(c.nombre,e.nombre)||' '||coalesce(c.apellido,e.apellido),'fechaNacimiento',coalesce(c.fechanac,e.fechanac),'role',CASE WHEN e.run IS NOT NULL AND (p.allowed_roles IS NULL OR p.allowed_roles ? 'Emprendedor') THEN 'Vendedor' ELSE 'Comprador' END,'canBuy',c.run IS NOT NULL AND (p.allowed_roles IS NULL OR p.allowed_roles ? 'Cliente'),'canSell',e.run IS NOT NULL AND (p.allowed_roles IS NULL OR p.allowed_roles ? 'Emprendedor'),'canAdmin',coalesce(p.admin,false),'active',coalesce(p.active,true),'authVersion',coalesce(p.auth_version,''),'email',coalesce((SELECT correo FROM public.correo WHERE cliente_id=c.run ORDER BY correo LIMIT 1),(SELECT correo FROM public.correo WHERE emprendedor_id=e.run ORDER BY correo LIMIT 1),''),'telefono',coalesce((SELECT telefono::text FROM public.telefono WHERE cliente_id=c.run ORDER BY telefono LIMIT 1),(SELECT telefono::text FROM public.telefono WHERE emprendedor_id=e.run ORDER BY telefono LIMIT 1),''),'direccion',coalesce((SELECT d.calle||' '||d.numero FROM public.registrar r JOIN public.direccion d ON d.cpostal=r.direccion_id WHERE r.cliente_id=c.run ORDER BY d.cpostal LIMIT 1),(SELECT d.calle||' '||d.numero FROM public.direccion d WHERE d.emprendedor_id=e.run ORDER BY d.cpostal LIMIT 1),''))::text
            FROM public.cliente c FULL JOIN public.emprendedor e ON c.run=e.run LEFT JOIN shopping_ui.principals p ON p.rut=coalesce(c.run,e.run) WHERE coalesce(c.run,e.run)=@rut
            """,
            ct,
            ("rut", rut)
        );
        return rows.FirstOrDefault()?.AsObject();
    }

    public async Task<JsonObject?> Login(LoginRequest request, CancellationToken ct)
    {
        var rut = Rut(request.Rut);
        if (Encoding.UTF8.GetByteCount(request.Password) > 72)
            return null;
        // Se aceptan ambas formas: el digest del navegador y la contraseña en texto plano.
        var transported = PasswordTransport.Canonical(request.Password);
        var plainSupplied = !PasswordTransport.IsTransportDigest(request.Password);
        await using var c = await database.Open(ct);
        var rows = await RelationalStore.Query(
            c,
            null,
            "SELECT jsonb_build_object('table','cliente','hash',passwd)::text FROM public.cliente WHERE run=@rut UNION ALL SELECT jsonb_build_object('table','emprendedor','hash',passwd)::text FROM public.emprendedor WHERE run=@rut",
            ct,
            ("rut", rut)
        );
        string? matchedTable = null;
        string? matchedHash = null;
        string? verifiedHash = null;
        var upgradeFromPlain = false;
        foreach (var row in rows)
        {
            var table = Text(row, "table");
            var hash = Text(row, "hash");
            if (hash.StartsWith("$2"))
            {
                if (BCrypt.Net.BCrypt.Verify(transported, hash))
                {
                    (matchedTable, matchedHash, verifiedHash) = (table, hash, hash);
                }
                else if (plainSupplied && BCrypt.Net.BCrypt.Verify(request.Password, hash))
                {
                    (matchedTable, matchedHash, upgradeFromPlain) = (table, hash, true);
                }
            }
            else if (
                plainSupplied
                && hash.Length == 64
                && CryptographicOperations.FixedTimeEquals(
                    Encoding.UTF8.GetBytes(hash.ToLowerInvariant()),
                    Encoding.UTF8.GetBytes(
                        Convert.ToHexStringLower(
                            SHA256.HashData(Encoding.UTF8.GetBytes(request.Password))
                        )
                    )
                )
            )
            {
                (matchedTable, matchedHash, upgradeFromPlain) = (table, hash, true);
            }
            else if (
                plainSupplied
                && hash.Length == 32
                && hash.All(Uri.IsHexDigit)
                && CryptographicOperations.FixedTimeEquals(
                    Encoding.ASCII.GetBytes(hash.ToLowerInvariant()),
                    Encoding.ASCII.GetBytes(
                        Convert.ToHexStringLower(MD5.HashData(Encoding.UTF8.GetBytes(request.Password)))
                    )
                )
            )
            {
                (matchedTable, matchedHash, upgradeFromPlain) = (table, hash, true);
            }
            if (matchedTable != null)
                break;
        }
        if (matchedTable == null)
            return null;
        var profile = await Profile(rut, ct);
        if (profile?["active"]?.GetValue<bool>() == false)
            return null;
        // Cuenta antigua que entró con su contraseña original: pasa al formato del navegador.
        if (upgradeFromPlain)
            await UpgradeRow(c, matchedTable, rut, matchedHash!, request.Password, ct);
        profile!["credentialProtection"] = ProtectionEvidence(verifiedHash);
        return profile;
    }

    /// <summary>Cambia el formato de una sola fila (cliente o emprendedor), sin tocar la otra tabla del mismo RUT.</summary>
    static async Task UpgradeRow(
        NpgsqlConnection c,
        string table,
        string rut,
        string oldHash,
        string plain,
        CancellationToken ct
    )
    {
        var hash = BCrypt.Net.BCrypt.HashPassword(PasswordTransport.Canonical(plain), 12);
        // table solo puede ser "cliente" o "emprendedor": viene de la consulta anterior, no de la petición.
        await RelationalStore.Exec(
            c,
            null,
            $"SELECT public.fn_crud_update_{table}_password(@rut::varchar(10),@hash::text,@old::text)",
            ct,
            ("hash", hash),
            ("rut", rut),
            ("old", oldHash)
        );
    }

    static async Task StorePassword(
        NpgsqlConnection c,
        NpgsqlTransaction? tx,
        string rut,
        string password,
        bool revoke,
        CancellationToken ct
    )
    {
        if (Encoding.UTF8.GetByteCount(password) is < 8 or > 72)
            throw new ArgumentException("La contraseña debe tener entre 8 y 72 bytes.");
        var hash = BCrypt.Net.BCrypt.HashPassword(PasswordTransport.Canonical(password), 12);
        //Console.WriteLine(
        //    "[Shopping] Protección generada " + ProtectionEvidence(hash).ToJsonString()
        //);
        await RelationalStore.Exec(
            c,
            tx,
            "SELECT public.fn_crud_update_cliente_password(@rut::varchar(10),@hash::text);SELECT public.fn_crud_update_emprendedor_password(@rut::varchar(10),@hash::text)",
            ct,
            ("hash", hash),
            ("rut", rut)
        );
        if (revoke)
            await RelationalStore.Exec(
                c,
                tx,
                "INSERT INTO shopping_ui.principals(rut,auth_version) VALUES(@rut,@version) ON CONFLICT(rut) DO UPDATE SET auth_version=EXCLUDED.auth_version",
                ct,
                ("rut", rut),
                ("version", Guid.NewGuid().ToString("N"))
            );
    }

    public async Task ChangePassword(
        string rut,
        ChangePasswordRequest request,
        CancellationToken ct
    )
    {
        if (await Login(new(rut, request.Current), ct) == null)
            throw new UnauthorizedAccessException();
        if (request.Current == request.Next)
            throw new ArgumentException("Usa una contraseña diferente.");
        await using var c = await database.Open(ct);
        await using var tx = await c.BeginTransactionAsync(ct);
        await StorePassword(c, tx, rut, request.Next, true, ct);
        await tx.CommitAsync(ct);
    }

    public async Task<JsonObject> Register(RegisterRequest request, CancellationToken ct)
    {
        if (Encoding.UTF8.GetByteCount(request.Password) is < 8 or > 72)
            throw new ArgumentException("La contraseña debe tener entre 8 y 72 bytes.");
        var rut = Rut(request.Rut);
        if (
            request.FechaNacimiento.Year < 1940
            || request.FechaNacimiento > DateOnly.FromDateTime(DateTime.Today)
        )
            throw new ArgumentException("Fecha de nacimiento inválida: desde 1940 hasta hoy.");
        if (
            request.Rol is not ("cliente" or "vendedor")
            || request.Nombre.Trim().Length < 3
            || !System.Net.Mail.MailAddress.TryCreate(request.Email, out _)
            || !System.Text.RegularExpressions.Regex.IsMatch(
                request.Telefono,
                @"^\+?[0-9 ()-]{8,18}$"
            )
        )
            throw new ArgumentException("Datos de registro inválidos.");
        if (await Profile(rut, ct) != null)
            throw new ArgumentException("El RUT ya está registrado.");
        await using var c = await database.Open(ct);
        await using var tx = await c.BeginTransactionAsync(ct);
        await RelationalStore.Exec(c, tx, "SELECT pg_advisory_xact_lock(7281156)", ct);
        var names = request.Nombre.Trim().Split(' ', 2);
        var hash = BCrypt.Net.BCrypt.HashPassword(
            PasswordTransport.Canonical(request.Password),
            12
        );
        var tables =
            request.Rol == "vendedor" ? new[] { "cliente", "emprendedor" } : new[] { "cliente" };
        foreach (var table in tables)
        {
            var fields = new JsonObject
            {
                ["run"] = rut,
                ["nombre"] = names[0],
                ["apellido"] = names.Length > 1 ? names[1] : "",
                ["fechanac"] = request.FechaNacimiento.ToString("yyyy-MM-dd"),
                ["passwd"] = hash,
            };
            if (table == "emprendedor")
            {
                fields["web"] = null;
                fields["empresa_id"] = null;
            }
            await RelationalStore.Insert(
                c,
                tx,
                table,
                fields,
                ct
            );
        }
        await RelationalStore.Contacts(
            c,
            tx,
            "cliente_id",
            rut,
            request.Email,
            new JsonArray(request.Telefono),
            ct
        );
        if (
            request.Address == null
            || request.Address.Number <= 0
            || request.Address.CommuneId <= 0
            || request.Address.Street.Trim().Length < 3
        )
            throw new ArgumentException("Completa calle, número y comuna de la dirección inicial.");
        var addressId = await RelationalStore.Next(c, tx, "direccion", "id", ct);
        await RelationalStore.Insert(
            c,
            tx,
            "direccion",
            new JsonObject
            {
                ["id"] = addressId,
                ["cpostal"] = addressId,
                ["codpostal"] = addressId.ToString(),
                ["calle"] = request.Address.Street.Trim(),
                ["numero"] = request.Address.Number,
                ["pasaje"] = null,
                ["sector"] = null,
                ["comuna_id"] = request.Address.CommuneId,
                ["cliente_id"] = rut,
                ["emprendedor_id"] = request.Rol == "vendedor" ? rut : null,
                ["empresa_id"] = null,
            },
            ct
        );
        await RelationalStore.Insert(
            c,
            tx,
            "registrar",
            new JsonObject { ["cliente_id"] = rut, ["direccion_id"] = addressId },
            ct
        );
        await RelationalStore.Exec(
            c,
            tx,
            "UPDATE shopping_ui.state_version SET revision=revision+1 WHERE id=1",
            ct
        );
        await tx.CommitAsync(ct);
        var created = (await Profile(rut, ct))!;
        created["credentialProtection"] = ProtectionEvidence(hash);
        //Console.WriteLine(
        //    "[Shopping] Registro protegido " + created["credentialProtection"]!.ToJsonString()
        //);
        return created;
    }

    public async Task UpdateProfile(
        NpgsqlConnection c,
        NpgsqlTransaction tx,
        string rut,
        JsonObject profile,
        CancellationToken ct
    )
    {
        if (
            Text(profile, "fullName").Trim().Length < 3
            || !System.Net.Mail.MailAddress.TryCreate(Text(profile, "email"), out _)
        )
            throw new ArgumentException("Nombre o correo inválidos.");
        var months = new[]
        {
            "Enero",
            "Febrero",
            "Marzo",
            "Abril",
            "Mayo",
            "Junio",
            "Julio",
            "Agosto",
            "Septiembre",
            "Octubre",
            "Noviembre",
            "Diciembre",
        };
        var month = Array.IndexOf(months, Text(profile, "birthMonth")) + 1;
        if (
            !DateOnly.TryParse(
                $"{Text(profile, "birthYear")}-{month:D2}-{Number(profile, "birthDay"):00}",
                out var birth
            )
            || birth.Year < 1940
            || birth > DateOnly.FromDateTime(DateTime.Today)
        )
            throw new ArgumentException("Fecha inválida.");
        var names = Text(profile, "fullName").Trim().Split(' ', 2);
        var isClient = await RelationalStore.Query(
            c,
            tx,
            "SELECT jsonb_build_object('run',run)::text FROM public.cliente WHERE run=@rut",
            ct,
            ("rut", rut)
        );
        var profileFields = new JsonObject
        {
            ["nombre"] = names[0],
            ["apellido"] = names.Length > 1 ? names[1] : "",
            ["fechanac"] = birth.ToString("yyyy-MM-dd"),
        };
        if (isClient.Count > 0)
            await RelationalStore.UpdateClientPartial(
                c,
                tx,
                rut,
                profileFields,
                ct
            );
        else
            await RelationalStore.Update(
                c,
                tx,
                "emprendedor",
                new JsonObject { ["run"] = rut },
                profileFields,
                ct
            );
        await RelationalStore.Contacts(
            c,
            tx,
            isClient.Count > 0 ? "cliente_id" : "emprendedor_id",
            rut,
            Text(profile, "email"),
            new JsonArray(
                Rows(profile["phones"])
                    .Select(p => (JsonNode?)JsonValue.Create(Text(p, "number")))
                    .ToArray()
            ),
            ct
        );
    }

    public async Task ResetPassword(string rut, string password, CancellationToken ct)
    {
        rut = Rut(rut);
        if (await Profile(rut, ct) == null)
            throw new ArgumentException("El RUT no existe en la base cargada.");
        await using var c = await database.Open(ct);
        await using var tx = await c.BeginTransactionAsync(ct);
        await StorePassword(c, tx, rut, password, true, ct);
        await tx.CommitAsync(ct);
    }

    static JsonObject ProtectionEvidence(string? encoded = null)
    {
        var parts = encoded?.Split('$');
        var cost =
            parts is { Length: >= 3 } && int.TryParse(parts[2], out var parsed) ? parsed : 12;
        var prefix = parts is { Length: >= 3 } ? "$" + parts[1] + "$" + parts[2] + "$" : "$2a$12$";
        return new JsonObject
        {
            ["algorithm"] = "bcrypt",
            ["cost"] = cost,
            ["format"] = prefix + "[contenido oculto]",
            ["valueExposed"] = false,
        };
    }

    public async Task SetAdministrator(string rut, CancellationToken ct)
    {
        rut = Rut(rut);
        if (await Profile(rut, ct) == null)
            throw new ArgumentException("El RUT no existe en public.cliente/emprendedor.");
        await using var c = await database.Open(ct);
        await RelationalStore.Exec(
            c,
            null,
            "INSERT INTO shopping_ui.principals(rut,admin) VALUES(@rut,true) ON CONFLICT(rut) DO UPDATE SET admin=true,active=true",
            ct,
            ("rut", rut)
        );
    }
}
