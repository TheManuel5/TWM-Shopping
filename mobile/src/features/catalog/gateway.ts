import { ApiError, apiRequest } from "@/services/api";
import type { Snapshot } from "./types";
export { ApiError } from "@/services/api";

// Adaptador del catálogo: Samuel puede registrar aquí su cliente común sin cambiar las pantallas.
export type CatalogTransport = <T>(
  path: string,
  options?: RequestInit,
) => Promise<T>;
let transport: CatalogTransport = apiRequest;
export function configureCatalogTransport(client: CatalogTransport) {
  transport = client;
}
export async function readCatalog(): Promise<Snapshot> {
  const state = await transport<Snapshot>("/state");
  if (
    !Array.isArray(state.collections?.catalog) ||
    !state.collections?.categories
  ) {
    throw new ApiError("El servidor devolvió un catálogo incompleto.");
  }
  return state;
}
export const writeFeedback = (
  revision: number,
  key: string,
  row: Record<string, unknown>,
) =>
  transport<Snapshot>("/state/transaction", {
    method: "PUT",
    body: JSON.stringify({ revision, delta: true, changes: { [key]: [row] } }),
  });
