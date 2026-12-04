using System.Security.Cryptography;
using System.Text;
using Npgsql;

namespace TWM.API.Services;

public sealed class DatabaseMigrationService(DatabaseService database)
{
    public async Task<IReadOnlyList<string>> Apply(CancellationToken ct = default)
    {
        var folder = Path.Combine(AppContext.BaseDirectory, "database", "migrations");
        if (!Directory.Exists(folder))
            throw new DirectoryNotFoundException($"No se encontró la carpeta de migraciones: {folder}");

        await using var c = await database.Open(ct);
        await using (var setup = new NpgsqlCommand(
            "CREATE SCHEMA IF NOT EXISTS twm_meta; CREATE TABLE IF NOT EXISTS twm_meta.schema_migrations (version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())",
            c
        ))
            await setup.ExecuteNonQueryAsync(ct);

        var appliedNow = new List<string>();
        foreach (var path in Directory.GetFiles(folder, "*.sql").Order(StringComparer.Ordinal))
        {
            var version = Path.GetFileNameWithoutExtension(path);
            var sql = await File.ReadAllTextAsync(path, ct);
            var checksum = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(sql)));

            await using var tx = await c.BeginTransactionAsync(ct);
            await using (var current = new NpgsqlCommand(
                "SELECT checksum FROM twm_meta.schema_migrations WHERE version=@version",
                c,
                tx
            ))
            {
                current.Parameters.AddWithValue("version", version);
                var existing = await current.ExecuteScalarAsync(ct) as string;
                if (existing != null)
                {
                    if (!CryptographicOperations.FixedTimeEquals(
                        Encoding.ASCII.GetBytes(existing),
                        Encoding.ASCII.GetBytes(checksum)
                    ))
                        throw new InvalidOperationException(
                            $"La migración {version} cambió después de aplicarse. Crea una migración nueva."
                        );
                    await tx.RollbackAsync(ct);
                    continue;
                }
            }

            await using (var command = new NpgsqlCommand(sql, c, tx))
                await command.ExecuteNonQueryAsync(ct);
            await using (var record = new NpgsqlCommand(
                "INSERT INTO twm_meta.schema_migrations(version,checksum) VALUES(@version,@checksum)",
                c,
                tx
            ))
            {
                record.Parameters.AddWithValue("version", version);
                record.Parameters.AddWithValue("checksum", checksum);
                await record.ExecuteNonQueryAsync(ct);
            }
            await tx.CommitAsync(ct);
            appliedNow.Add(version);
        }
        return appliedNow;
    }
}
