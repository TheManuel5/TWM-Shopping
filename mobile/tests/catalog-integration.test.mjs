import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

// Carga los módulos reales sin requerir el runtime nativo ni escribir archivos compilados.
function runtime() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../src');
  const cache = new Map();
  function load(name, parent = root) {
    if (name === 'expo-constants') return { __esModule: true, default: { expoConfig: { hostUri: '192.168.1.8:8081' } } };
    if (name === 'react-native') return { Platform: { OS: 'android' } };
    if (name.endsWith('.webp')) return 1;
    let path = name.startsWith('@/') ? resolve(root, name.slice(2)) : resolve(parent, name);
    if (existsSync(path + '.ts')) path += '.ts';
    else path = resolve(path, 'index.ts');
    if (cache.has(path)) return cache.get(path).exports;
    const module = { exports: {} }; cache.set(path, module);
    const source = ts.transpileModule(readFileSync(path, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    new Function('require', 'module', 'exports', source)(n => load(n, dirname(path)), module, module.exports);
    return module.exports;
  }
  return { shared: load('@/services/api'), gateway: load('@/features/catalog/gateway'), images: load('@/features/catalog/images') };
}

test('el conflicto de reseñas conserva la clase ApiError del cliente de Samuel', async () => {
  const { shared, gateway } = runtime();
  assert.equal(gateway.ApiError, shared.ApiError);
  gateway.configureCatalogTransport(async () => { throw new shared.ApiError('Conflicto de revisión', 409); });
  await assert.rejects(gateway.writeFeedback(4, 'reviews:P-1-20000001-3', { id: 'review' }),
    error => error instanceof gateway.ApiError && error.status === 409);
});

test('las imágenes relativas siguen al backend configurado y conservan las absolutas', () => {
  const { shared, images } = runtime();
  const item = { imagen: '/catalog/foto.webp', categoria: 'Tecnología' };
  shared.setApiBaseUrl('http://192.168.1.10:5156/api');
  assert.equal(images.gallery(item).sources[0].uri, 'http://192.168.1.10:5156/catalog/foto.webp');
  shared.setApiBaseUrl('http://192.168.1.20:5158/api');
  assert.equal(images.gallery(item).sources[0].uri, 'http://192.168.1.20:5158/catalog/foto.webp');
  assert.equal(images.gallery({ ...item, imagen: 'https://example.com/photo.webp' }).sources[0].uri, 'https://example.com/photo.webp');
});

test('adapta los nombres de claves geográficas de PostgreSQL al formulario móvil', async () => {
  const { shared } = runtime();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.match(String(url), /\/state\/geography$/);
    return new Response(JSON.stringify({
      regions: [{ id: 1, nombre: 'Región' }],
      provinces: [{ id: '12', nombre: 'Provincia', region_id: '1' }],
      communes: [{ id: '123', nombre: 'Comuna', provincia_id: '12' }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const geography = await shared.fetchGeography();
    assert.equal(geography.provinces[0].id_region, 1);
    assert.equal(geography.communes[0].id_provincia, 12);
    assert.equal(geography.provinces[0].id, 12);
    assert.deepEqual(shared.buildGeographyTree(geography), {
      Región: { Provincia: ['Comuna'] },
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('el transporte de catálogo mantiene ruta, revisión y escritura delta al integrar el cliente', async () => {
  const { gateway } = runtime();
  const calls = [];
  gateway.configureCatalogTransport(async (path, options) => {
    calls.push({ path, options });
    return { revision: 9, isAuthenticated: true, collections: { catalog: [], categories: {} } };
  });
  assert.equal((await gateway.readCatalog()).revision, 9);
  await gateway.writeFeedback(9, 'questions:P-1-20000001-3', { id: 'q1', question: '¿Está disponible?' });
  assert.equal(calls[0].path, '/state');
  assert.equal(calls[1].path, '/state/transaction');
  assert.equal(calls[1].options.method, 'PUT');
  assert.deepEqual(JSON.parse(calls[1].options.body), { revision: 9, delta: true, changes: { 'questions:P-1-20000001-3': [{ id: 'q1', question: '¿Está disponible?' }] } });
});
