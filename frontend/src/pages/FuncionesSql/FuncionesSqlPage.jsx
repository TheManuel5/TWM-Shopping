import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  ListSubheader,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import PlayArrowOutlined from '@mui/icons-material/PlayArrowOutlined'
import { fetchApi } from '../../services/api'

const USED_KEY = 'twm:sql-helpers-triggers-used-v2'
const HELPER_EXAMPLES = {
  fn_dv_rut: ['10000001'],
  fn_rut_desde_numero: ['10000001'],
  fn_rut_valido: ['10000001-6'],
  fn_correo_valido: ['olga.demo@example.com'],
  fn_auditar_ruts: ['false'],
}

function readUsed() {
  try {
    const saved = JSON.parse(localStorage.getItem(USED_KEY) || '[]')
    return new Set(Array.isArray(saved) ? saved : [])
  } catch {
    return new Set()
  }
}

function initialValue(functionInfo, parameter) {
  const example = HELPER_EXAMPLES[functionInfo?.name]
  if (example && example[functionInfo.parameters.indexOf(parameter)] !== undefined) {
    return example[functionInfo.parameters.indexOf(parameter)]
  }
  if (parameter.type === 'json' || parameter.type === 'jsonb') return '{}'
  if (parameter.type.endsWith('[]')) return '[]'
  if (parameter.optional) return ''
  if (parameter.type === 'boolean') return 'false'
  if (parameter.type === 'integer' || parameter.type === 'bigint' || parameter.type === 'numeric') return '1'
  return ''
}

function parameterValue(value, parameter) {
  if (value === '' && parameter.optional) return null
  if (parameter.type === 'json' || parameter.type === 'jsonb' || parameter.type.endsWith('[]')) {
    return value === '' ? null : JSON.parse(value)
  }
  if (parameter.type === 'boolean') return value === 'true'
  return value === '' ? null : value
}

function helperKey(item) {
  return `helper:${item.name}`
}

function triggerKey(item, binding) {
  return `trigger:${item.id}:${binding.trigger}:${binding.table}`
}

function formatJson(value) {
  return JSON.stringify(value ?? {}, null, 2)
}

export default function FuncionesSqlPage() {
  const [functions, setFunctions] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [values, setValues] = useState([])
  const [bindingIndex, setBindingIndex] = useState(0)
  const [sample, setSample] = useState(null)
  const [keyText, setKeyText] = useState('{}')
  const [dataText, setDataText] = useState('{}')
  const [result, setResult] = useState(null)
  const [used, setUsed] = useState(readUsed)
  const [loading, setLoading] = useState(true)
  const [sampleLoading, setSampleLoading] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')

  useEffect(() => {
    let active = true
    fetchApi('/admin/database/functions')
      .then((items) => {
        if (!active) return
        setFunctions(items)
        const firstHelper = items.find((item) => !item.triggerOnly)
        if (firstHelper) {
          setSelectedId(firstHelper.id)
          setValues((firstHelper.parameters || []).map((parameter) => initialValue(firstHelper, parameter)))
        } else if (items[0]) {
          setSelectedId(items[0].id)
        }
      })
      .catch((requestError) => active && setError(requestError.message))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [])

  const helpers = functions.filter((item) => !item.triggerOnly)
  const triggerFunctions = functions.filter((item) => item.triggerOnly)
  const selected = functions.find((item) => item.id === selectedId)
  const bindings = selected?.triggerBindings || []
  const binding = bindings[bindingIndex] || bindings[0]
  const parameters = selected?.parameters || []

  const usedHelperCount = helpers.filter((item) => used.has(helperKey(item))).length
  const allBindings = triggerFunctions.flatMap((item) =>
    (item.triggerBindings || []).map((triggerBinding) => ({ item, binding: triggerBinding })),
  )
  const usedTriggerCount = allBindings.filter(({ item, binding: triggerBinding }) =>
    used.has(triggerKey(item, triggerBinding)),
  ).length

  const visibleHelpers = useMemo(() => {
    const query = filter.trim().toLocaleLowerCase()
    return functions.filter((item) => !item.triggerOnly && `${item.name} ${item.description}`.toLocaleLowerCase().includes(query))
  }, [filter, functions])
  const visibleTriggers = useMemo(() => {
    const query = filter.trim().toLocaleLowerCase()
    return functions.filter((item) => item.triggerOnly &&
      `${item.name} ${item.description} ${(item.triggerBindings || []).map((entry) => `${entry.trigger} ${entry.table}`).join(' ')}`
        .toLocaleLowerCase().includes(query),
    )
  }, [filter, functions])

  const storeUsage = (next) => {
    setUsed(next)
    localStorage.setItem(USED_KEY, JSON.stringify([...next]))
  }

  const loadSample = async (item, targetBinding, index) => {
    setBindingIndex(index)
    setSample(null)
    setResult(null)
    setError('')
    if (!item?.triggerOnly || !targetBinding) return
    setSampleLoading(true)
    try {
      const params = new URLSearchParams({ trigger: targetBinding.trigger, table: targetBinding.table })
      const nextSample = await fetchApi(`/admin/database/functions/${item.id}/trigger-sample?${params}`)
      setSample(nextSample)
      setKeyText(formatJson(nextSample.key))
      setDataText(formatJson(nextSample.data))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSampleLoading(false)
    }
  }

  const chooseFunction = (id) => {
    const next = functions.find((item) => item.id === id)
    setSelectedId(id)
    setResult(null)
    setError('')
    setSample(null)
    if (next?.triggerOnly) {
      const firstBinding = next.triggerBindings?.[0]
      loadSample(next, firstBinding, 0)
    } else {
      setValues((next?.parameters || []).map((parameter) => initialValue(next, parameter)))
    }
  }

  const runHelper = async () => {
    if (!selected || selected.triggerOnly) return
    setRunning(true)
    setError('')
    setResult(null)
    try {
      const args = parameters.map((parameter, index) => parameterValue(values[index] ?? '', parameter))
      const response = await fetchApi(`/admin/database/functions/${selected.id}`, {
        method: 'POST',
        body: JSON.stringify(args),
      })
      setResult(response)
      storeUsage(new Set(used).add(helperKey(selected)))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setRunning(false)
    }
  }

  const runTrigger = async () => {
    if (!selected?.triggerOnly || !binding || !sample?.available) return
    setRunning(true)
    setError('')
    setResult(null)
    try {
      const key = JSON.parse(keyText)
      const data = JSON.parse(dataText)
      const params = new URLSearchParams({ trigger: binding.trigger, table: binding.table })
      const response = await fetchApi(`/admin/database/functions/${selected.id}/trigger-demo?${params}`, {
        method: 'POST',
        body: JSON.stringify({ key, data }),
      })
      setResult(response)
      storeUsage(new Set(used).add(triggerKey(selected, binding)))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setRunning(false)
    }
  }

  return (
    <Box sx={{ maxWidth: 1000, mx: 'auto' }}>
      <Typography variant="h4">Funciones Olga</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        Funciones auxiliares y triggers de la base de datos.
      </Typography>

      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 2 }}>
        <Chip label={`${helpers.length} funciones auxiliares`} />
        <Chip color="success" label={`${usedHelperCount}/${helpers.length} probadas`} />
        <Chip color={usedTriggerCount === allBindings.length ? 'success' : 'default'} variant="outlined"
          label={`${usedTriggerCount}/${allBindings.length} triggers probados`} />
      </Stack>

      <Alert severity="info" sx={{ mb: 2 }}>
        Las demostraciones que podrían modificar datos se ejecutan en una transacción que se revierte al terminar.
      </Alert>

      <Card sx={{ p: { xs: 2, sm: 3 } }}>
        {loading ? (
          <Stack alignItems="center" sx={{ py: 5 }}><CircularProgress /></Stack>
        ) : (
          <Stack spacing={2}>
            <TextField label="Buscar" value={filter} onChange={(event) => setFilter(event.target.value)} fullWidth />
            <TextField select label="Función o trigger" value={selectedId} onChange={(event) => chooseFunction(event.target.value)} fullWidth>
              <ListSubheader>Funciones auxiliares</ListSubheader>
              {visibleHelpers.map((item) => (
                <MenuItem key={item.id} value={item.id}>
                  {item.name}{used.has(helperKey(item)) ? ' · probada' : ''}
                </MenuItem>
              ))}
              <ListSubheader>Triggers</ListSubheader>
              {visibleTriggers.map((item) => (
                <MenuItem key={item.id} value={item.id}>
                  {item.name}{usedTriggerCount > 0 && (item.triggerBindings || []).every((entry) => used.has(triggerKey(item, entry))) ? ' · probada' : ''}
                </MenuItem>
              ))}
            </TextField>

            {selected && (
              <>
                <Box>
                  <Typography variant="h6">{selected.name}</Typography>
                  <Typography color="text.secondary">{selected.description}</Typography>
                </Box>

                {!selected.triggerOnly ? (
                  <>
                    {parameters.map((parameter, index) => (
                      <TextField
                        key={`${parameter.name}-${index}`}
                        label={parameter.name}
                        helperText={parameter.optional ? 'Opcional' : ''}
                        value={values[index] ?? initialValue(selected, parameter)}
                        onChange={(event) => setValues((current) => current.map((value, itemIndex) =>
                          itemIndex === index ? event.target.value : value,
                        ))}
                        fullWidth
                      />
                    ))}
                    <Button variant="contained" startIcon={running ? <CircularProgress size={18} color="inherit" /> : <PlayArrowOutlined />}
                      disabled={running} onClick={runHelper} sx={{ alignSelf: 'flex-start' }}>
                      Ejecutar y ver respuesta
                    </Button>
                  </>
                ) : (
                  <Stack spacing={1.5}>
                    <TextField select label="Trigger asociado" value={bindingIndex}
                      onChange={(event) => loadSample(selected, bindings[Number(event.target.value)], Number(event.target.value))} fullWidth>
                      {bindings.map((entry, index) => (
                        <MenuItem key={`${entry.trigger}-${entry.table}`} value={index}>
                          {entry.trigger} · {entry.table} · {(entry.events || []).join(', ')}
                        </MenuItem>
                      ))}
                    </TextField>
                    {sampleLoading ? <CircularProgress size={24} /> : sample && (
                      sample.available ? (
                        <>
                          <Typography variant="body2" color="text.secondary">
                            Ejemplo preparado: operación {sample.operation} en {sample.table}.
                          </Typography>
                          <TextField label="Clave de ejemplo" value={keyText} onChange={(event) => setKeyText(event.target.value)} multiline minRows={2} fullWidth />
                          <TextField label="Datos de ejemplo" value={dataText} onChange={(event) => setDataText(event.target.value)} multiline minRows={3} fullWidth />
                          <Button variant="contained" startIcon={running ? <CircularProgress size={18} color="inherit" /> : <PlayArrowOutlined />}
                            disabled={running || !sample.available} onClick={runTrigger} sx={{ alignSelf: 'flex-start' }}>
                            Probar trigger y ver respuesta
                          </Button>
                        </>
                      ) : <Alert severity="warning">{sample.message}</Alert>
                    )}
                  </Stack>
                )}
              </>
            )}

            {!loading && functions.length === 0 && <Alert severity="warning">No se encontraron funciones auxiliares ni triggers.</Alert>}
            {error && <Alert severity="error">{error}</Alert>}
            {result !== null && (
              <Box component="section" aria-label="Respuesta">
                <Typography variant="h6" sx={{ mb: 1 }}>Respuesta</Typography>
                <Box component="pre" sx={{ m: 0, p: 2, overflow: 'auto', bgcolor: 'action.hover', borderRadius: 1, fontSize: 13 }}>
                  {JSON.stringify(result, null, 2)}
                </Box>
              </Box>
            )}
          </Stack>
        )}
      </Card>
    </Box>
  )
}
