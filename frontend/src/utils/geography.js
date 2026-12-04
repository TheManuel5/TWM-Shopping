const rows = value => Array.isArray(value) ? value : []

export const sameGeographyId = (left, right) =>
  left !== null && left !== undefined && right !== null && right !== undefined && String(left) === String(right)

export function normalizeGeography(value = {}) {
  return {
    regions: rows(value.regions),
    provinces: rows(value.provinces).map(province => ({
      ...province,
      id_region: province.id_region ?? province.region_id,
    })),
    communes: rows(value.communes).map(commune => ({
      ...commune,
      id_provincia: commune.id_provincia ?? commune.provincia_id,
    })),
  }
}

export function buildGeographyTree(value = {}) {
  const geography = normalizeGeography(value)
  return Object.fromEntries(geography.regions.map(region => [
    region.nombre,
    Object.fromEntries(geography.provinces
      .filter(province => sameGeographyId(province.id_region, region.id))
      .map(province => [
        province.nombre,
        geography.communes
          .filter(commune => sameGeographyId(commune.id_provincia, province.id))
          .map(commune => commune.nombre),
      ])),
  ]))
}
