import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import PlayArrowOutlined from '@mui/icons-material/PlayArrowOutlined'
import { fetchApi } from '../../services/api'

const USED_KEY = 'twm:sql-functions-used'

function readUsedFunctions() {
  try {
    const parsed = JSON.parse(localStorage.getItem(USED_KEY) || '[]')
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch {
    return new Set()
  }
}

function initialValue(parameter) {
  if (parameter.type === 'json' || parameter.type === 'jsonb') return '{}'
  if (parameter.type.endsWith('[]')) return '[]'
  return ''
}

function parameterValue(value, parameter) {
  if (value === '' && parameter.optional) return null
  if (parameter.type === 'json' || parameter.type === 'jsonb' || parameter.type.endsWith('[]')) {
    return value === '' ? null : JSON.parse(value)
  }
  if (parameter.type === 'boolean') {
    if (value === 'true') return true
    if (value === 'false') return false
    return null
  }
  return value === '' ? null : value
}

function sqlName(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

function functionKey(item) {
  return `${item.name}(${item.arguments})`
}

export default function FuncionesSqlPage() {
  const [functions, setFunctions] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [values, setValues] = useState([])
  const [result, setResult] = useState(null)
  const [used, setUsed] = useState(readUsedFunctions)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')

  useEffect(() => {
    let active = true
    fetchApi('/admin/database/functions')
      .then((items) => {
        if (!active) return
        setFunctions(items)
        setSelectedId(items.find((item) => !item.triggerOnly)?.id || items[0]?.id || '')
      })
      .catch((requestError) => active && setError(requestError.message))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [])

  const selected = functions.find((item) => item.id === selectedId)
  const parameters = selected?.parameters || []
  const callable = functions.filter((item) => !item.triggerOnly)
  const triggerFunctions = functions.filter((item) => item.triggerOnly)
  const usedCount = callable.filter((item) => used.has(functionKey(item))).length
  const usedTriggerCount = triggerFunctions.filter((item) => used.has(functionKey(item))).length
  const filteredFunctions = useMemo(() => {
    const query = filter.trim().toLowerCase()
    return functions.filter((item) => !query || `${item.name} ${item.arguments} ${item.returns}`.toLowerCase().includes(query))
  }, [filter, functions])

  const chooseFunction = (id) => {
    const next = functions.find((item) => item.id === id)
    setSelectedId(id)
    setValues((next?.parameters || []).map(initialValue))
    setResult(null)
    setError('')
  }

  const prepareTriggerOperation = (binding, operation) => {
    const table = sqlName(binding.table)
    const target = functions.find((item) => item.name === `fn_crud_${operation.toLowerCase()}_${table}`)
    if (target) chooseFunction(target.id)
  }

  const runFunction = async () => {
    if (!selected || selected.triggerOnly) return
    setRunning(true)
    setError('')
    setResult(null)
    try {
      const args = parameters.map((parameter, index) => parameterValue(values[index] || '', parameter))
      const rows = await fetchApi(`/admin/database/functions/${selected.id}`, {
        method: 'POST',
        body: JSON.stringify(args),
      })
      setResult(rows)
      const next = new Set(used).add(functionKey(selected))
      const crudMatch = selected.name.match(/^fn_crud_(insert|update|delete)_(.+)$/)
      if (crudMatch && rows.length > 0) {
        const [, operation, table] = crudMatch
        functions
          .filter((item) => item.triggerOnly)
          .filter((item) => item.triggerBindings?.some((binding) =>
            sqlName(binding.table) === table && binding.events?.includes(operation.toUpperCase()),
          ))
          .forEach((item) => next.add(functionKey(item)))
      }
      setUsed(next)
      localStorage.setItem(USED_KEY, JSON.stringify([...next]))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setRunning(false)
    }
  }

  return (
    <Box sx={{ maxWidth: 1200, mx: 'auto' }}>
      <Typography variant="h4">Funciones Olga</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        Explora las funciones de PostgreSQL, introduce sus parámetros y consulta el resultado.
      </Typography>

      <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
        <Chip label={`${functions.length} funciones`} />
        <Chip color="success" label={`${usedCount} ejecutadas en este navegador`} />
        <Chip color={usedTriggerCount === triggerFunctions.length ? 'success' : 'default'} variant="outlined" label={`${usedTriggerCount}/${triggerFunctions.length} triggers activados`} />
      </Stack>

      <Alert severity="info" sx={{ mb: 2 }}>
        Las llamadas se ejecutan en una transacción que se revierte al terminar; las escrituras de demostración no se guardan.
      </Alert>

      <Card sx={{ p: { xs: 2, sm: 3 } }}>
        {loading ? (
          <Stack alignItems="center" sx={{ py: 5 }}><CircularProgress /></Stack>
        ) : (
          <Stack spacing={2}>
            <TextField
              label="Buscar función"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              fullWidth
            />
            <TextField
              select
              label="Función"
              value={selectedId}
              onChange={(event) => chooseFunction(event.target.value)}
              fullWidth
            >
              {filteredFunctions.map((item) => (
                <MenuItem key={item.id} value={item.id}>
                  {item.name}{item.triggerOnly ? ' · trigger' : ''}{used.has(functionKey(item)) ? ' · ejecutada' : ''}
                </MenuItem>
              ))}
            </TextField>

            {selected && (
              <>
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{selected.name}</Typography>
                  <Typography variant="body2" color="text.secondary">{selected.arguments || 'Sin parámetros'} → {selected.returns}</Typography>
                  <Typography variant="caption" color="text.secondary">Tipo: {selected.volatility}</Typography>
                </Box>

                {selected.triggerOnly ? (
                  <Stack spacing={1.5}>
                    <Alert severity="warning">
                      Esta función se ejecuta desde un trigger de tabla. Elige una operación disponible para preparar la función CRUD que lo activa; completa datos válidos y la llamada se revierte al terminar.
                      {selected.triggerTables?.length ? ` Tablas asociadas: ${selected.triggerTables.join(', ')}.` : ''}
                    </Alert>
                    {(selected.triggerBindings || []).map((binding) => (
                      <Box key={`${binding.trigger}-${binding.table}`}>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {binding.trigger} · {binding.table}
                        </Typography>
                        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 0.75 }}>
                          {(binding.events || []).map((operation) => {
                            const available = functions.some((item) =>
                              item.name === `fn_crud_${operation.toLowerCase()}_${sqlName(binding.table)}`,
                            )
                            return (
                              <Button
                                key={operation}
                                size="small"
                                variant="outlined"
                                disabled={!available}
                                onClick={() => prepareTriggerOperation(binding, operation)}
                              >
                                Preparar {operation}
                              </Button>
                            )
                          })}
                        </Stack>
                      </Box>
                    ))}
                  </Stack>
                ) : parameters.length > 0 ? (
                  <Stack spacing={1.5}>
                    {parameters.map((parameter, index) => (
                      <TextField
                        key={`${parameter.name}-${index}`}
                        label={`${parameter.name} (${parameter.type})${parameter.optional ? ' · opcional' : ''}`}
                        helperText={parameter.type === 'json' || parameter.type === 'jsonb' || parameter.type.endsWith('[]')
                          ? 'Introduce JSON válido.'
                          : parameter.optional ? 'Déjalo vacío para usar el valor predeterminado.' : 'Parámetro requerido.'}
                        multiline={parameter.type === 'json' || parameter.type === 'jsonb' || parameter.type.endsWith('[]')}
                        minRows={parameter.type === 'json' || parameter.type === 'jsonb' || parameter.type.endsWith('[]') ? 2 : 1}
                        value={values[index] ?? initialValue(parameter)}
                        onChange={(event) => setValues((current) => current.map((value, itemIndex) => itemIndex === index ? event.target.value : value))}
                        fullWidth
                      />
                    ))}
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">Esta función no requiere parámetros.</Typography>
                )}

                <Button
                  variant="contained"
                  startIcon={running ? <CircularProgress size={18} color="inherit" /> : <PlayArrowOutlined />}
                  disabled={running || selected.triggerOnly}
                  onClick={runFunction}
                  sx={{ alignSelf: 'flex-start' }}
                >
                  Ejecutar y ver resultado
                </Button>
              </>
            )}

            {!loading && functions.length === 0 && <Alert severity="warning">No se encontraron funciones disponibles.</Alert>}
            {error && <Alert severity="error">{error}</Alert>}
            {result !== null && (
              <Box component="section" aria-label="Resultado de la función">
                <Typography variant="h6" sx={{ mb: 1 }}>Resultado</Typography>
                {result.length === 0 ? (
                  <Typography color="text.secondary">La función no devolvió filas.</Typography>
                ) : (
                  <Box component="pre" sx={{ m: 0, p: 2, overflow: 'auto', bgcolor: 'action.hover', borderRadius: 1, fontSize: 13 }}>
                    {JSON.stringify(result, null, 2)}
                  </Box>
                )}
              </Box>
            )}
            <Typography variant="caption" color="text.secondary">
              Cobertura de llamadas directas: {usedCount} de {callable.length}. El progreso se guarda solo en este navegador.
            </Typography>
          </Stack>
        )}
      </Card>
    </Box>
  )
}
