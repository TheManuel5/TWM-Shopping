import useCollection from './useCollection'
import { buildGeographyTree } from '../utils/geography'

export default function useGeography() {
  const [data] = useCollection('geography', { regions: [], provinces: [], communes: [] })
  return buildGeographyTree(data)
}
