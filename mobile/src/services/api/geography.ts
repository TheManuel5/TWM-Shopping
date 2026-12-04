import type { GeographyCollection } from './types';

type GeoRow = Record<string, unknown>;

function rows(value: unknown): GeoRow[] {
  return Array.isArray(value)
    ? value.filter((row): row is GeoRow => Boolean(row) && typeof row === 'object')
    : [];
}

function numericId(value: unknown): number {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

export function sameGeographyId(left: unknown, right: unknown): boolean {
  return left !== null && left !== undefined
    && right !== null && right !== undefined
    && String(left) === String(right);
}

export function normalizeGeography(value: unknown): GeographyCollection {
  const data = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const regions = rows(data.regions)
    .map((row) => ({ ...row, id: numericId(row.id), nombre: String(row.nombre ?? '') }))
    .filter((row) => row.id > 0 && row.nombre.trim());
  const provinces = rows(data.provinces)
    .map((row) => ({
      ...row,
      id: numericId(row.id),
      id_region: numericId(row.id_region ?? row.region_id),
      nombre: String(row.nombre ?? ''),
    }))
    .filter((row) => row.id > 0 && row.id_region > 0 && row.nombre.trim());
  const communes = rows(data.communes)
    .map((row) => ({
      ...row,
      id: numericId(row.id),
      id_provincia: numericId(row.id_provincia ?? row.provincia_id),
      nombre: String(row.nombre ?? ''),
    }))
    .filter((row) => row.id > 0 && row.id_provincia > 0 && row.nombre.trim());

  return {
    regions: regions as GeographyCollection['regions'],
    provinces: provinces as GeographyCollection['provinces'],
    communes: communes as GeographyCollection['communes'],
  };
}

export function buildGeographyTree(value: unknown): Record<string, Record<string, string[]>> {
  const geography = normalizeGeography(value);
  const regionById = new Map(geography.regions.map((region) => [region.id, region.nombre]));
  const provinceById = new Map(geography.provinces.map((province) => [
    province.id,
    { name: province.nombre, regionId: province.id_region },
  ]));
  const tree: Record<string, Record<string, string[]>> = {};

  for (const region of geography.regions) tree[region.nombre] = {};
  for (const province of geography.provinces) {
    const regionName = regionById.get(province.id_region);
    if (regionName) tree[regionName][province.nombre] = [];
  }
  for (const commune of geography.communes) {
    const province = provinceById.get(commune.id_provincia);
    const regionName = province ? regionById.get(province.regionId) : undefined;
    if (regionName && province) {
      tree[regionName][province.name] ??= [];
      tree[regionName][province.name].push(commune.nombre);
    }
  }
  return tree;
}
