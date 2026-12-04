import { useMemo } from 'react'
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Switch,
  TextField,
} from '@mui/material'
import useCollection from '../../../../hooks/useCollection'
import { normalizeGeography, sameGeographyId } from '../../../../utils/geography'

export default function AddressDialog({ open, address, editing, onChange, onClose, onSave }) {
  const [rawGeography] = useCollection('geography', { regions: [], provinces: [], communes: [] })
  const geography = useMemo(() => normalizeGeography(rawGeography), [rawGeography])

  const selectedAddressCommune = geography.communes.find(commune =>
    sameGeographyId(commune.id, address.communeId))
  const selectedAddressProvince = geography.provinces.find(province =>
    sameGeographyId(province.id, selectedAddressCommune?.id_provincia))
    ?? geography.provinces.find(province => province.nombre === address.province
      && sameGeographyId(province.id_region,
        geography.regions.find(region => region.nombre === address.region)?.id))
  const selectedRegion = geography.regions.find(region =>
    sameGeographyId(region.id, selectedAddressProvince?.id_region))
    ?? geography.regions.find(region => region.nombre === address.region)
  const provincesForRegion = geography.provinces.filter(province =>
    sameGeographyId(province.id_region, selectedRegion?.id))
  const selectedProvince = provincesForRegion.find(province =>
    sameGeographyId(province.id, selectedAddressProvince?.id))
    ?? provincesForRegion.find(province => province.nombre === address.province)
  const communesForProvince = geography.communes.filter(commune =>
    sameGeographyId(commune.id_provincia, selectedProvince?.id))
  const selectedCommune = communesForProvince.find(commune =>
    sameGeographyId(commune.id, address.communeId))
    ?? communesForProvince.find(commune => commune.nombre === address.commune)

  const formComplete = Boolean(
    address.name.trim() && selectedRegion && selectedProvince && selectedCommune
    && address.street.trim() && String(address.number).trim(),
  )

  const selectRegion = value => {
    const region = geography.regions.find(item => sameGeographyId(item.id, value))
    if (!region) return
    const province = geography.provinces.find(item => sameGeographyId(item.id_region, region.id))
    const commune = geography.communes.find(item => sameGeographyId(item.id_provincia, province?.id))
    onChange({
      ...address,
      region: region.nombre,
      province: province?.nombre ?? '',
      commune: commune?.nombre ?? '',
      communeId: commune?.id ?? null,
    })
  }

  const selectProvince = value => {
    const province = provincesForRegion.find(item => sameGeographyId(item.id, value))
    if (!province) return
    const commune = geography.communes.find(item => sameGeographyId(item.id_provincia, province.id))
    onChange({
      ...address,
      province: province.nombre,
      commune: commune?.nombre ?? '',
      communeId: commune?.id ?? null,
    })
  }

  const updateField = (field, value) => onChange({ ...address, [field]: value })

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{editing ? 'Editar dirección' : 'Agregar dirección'}</DialogTitle>
      <DialogContent
        sx={{
          pt: '12px !important',
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
          gap: 2,
        }}
      >
        <TextField label="Etiqueta" placeholder="Casa u oficina" value={address.name} onChange={event => updateField('name', event.target.value)} required />
        <TextField
          select
          label="Región"
          value={selectedRegion?.id ?? ''}
          onChange={event => selectRegion(event.target.value)}
          required
        >
          {geography.regions.map(region => <MenuItem key={region.id} value={region.id}>{region.nombre}</MenuItem>)}
        </TextField>
        <TextField
          select
          label="Provincia"
          value={selectedProvince?.id ?? ''}
          onChange={event => selectProvince(event.target.value)}
          disabled={!selectedRegion || provincesForRegion.length === 0}
          required
        >
          {provincesForRegion.map(province => <MenuItem key={province.id} value={province.id}>{province.nombre}</MenuItem>)}
        </TextField>
        <TextField
          select
          label="Comuna"
          value={selectedCommune?.id ?? ''}
          onChange={event => {
            const commune = communesForProvince.find(item => sameGeographyId(item.id, event.target.value))
            if (commune) onChange({ ...address, commune: commune.nombre, communeId: commune.id })
          }}
          disabled={!selectedProvince || communesForProvince.length === 0}
          required
        >
          {communesForProvince.map(commune => <MenuItem key={commune.id} value={commune.id}>{commune.nombre}</MenuItem>)}
        </TextField>
        <TextField label="Calle" value={address.street} onChange={event => updateField('street', event.target.value)} required />
        <TextField label="Número" value={address.number} onChange={event => updateField('number', event.target.value)} required />
        <TextField label="Departamento (opcional)" value={address.department} onChange={event => updateField('department', event.target.value)} />
        <TextField label="Referencia" value={address.reference} onChange={event => updateField('reference', event.target.value)} />
        <FormControlLabel
          control={<Switch checked={address.primary} onChange={event => updateField('primary', event.target.checked)} />}
          label="Usar como dirección principal"
          sx={{ gridColumn: { sm: '1 / -1' } }}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose}>Cancelar</Button>
        <Button
          variant="contained"
          onClick={() => onSave({
            communeId: selectedCommune.id,
            commune: selectedCommune.nombre,
            province: selectedProvince.nombre,
            region: selectedRegion.nombre,
          })}
          disabled={!formComplete}
        >
          Guardar dirección
        </Button>
      </DialogActions>
    </Dialog>
  )
}
