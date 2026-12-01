import { useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Header, Message, Page } from '@/components/shopping/ui';
import { AuthGuard } from '@/features/auth/AuthGuard';
import { useCatalog } from '@/features/catalog/CatalogProvider';
import type { Category, CategoryTree } from '@/features/catalog/types';
import { commitStateTransaction } from '@/features/purchases/services/purchasesApi';
import { colors as c } from '@/theme/shopping';

type Edit = { kind: 'add'; parent: string | null } | { kind: 'rename' | 'delete'; id: string };

function rows(tree: CategoryTree) {
  const result: { node: Category; depth: number }[] = [];
  const seen = new Set<string>();
  function visit(nodes: Category[], depth = 0) {
    for (const node of nodes) {
      const id = String(node.id);
      if (seen.has(id)) continue;
      seen.add(id);
      result.push({ node, depth });
      visit(node.children ?? [], depth + 1);
    }
  }
  Object.values(tree).forEach((nodes) => visit(nodes));
  return result;
}

function CategoriesContent() {
  const { snapshot, refresh, loading, error } = useCatalog();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [edit, setEdit] = useState<Edit>();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const tree = snapshot?.collections.categories;
  const entries = tree ? rows(tree) : [];
  const selected = edit && entries.find(({ node }) =>
    String(node.id) === (edit.kind === 'add' ? edit.parent : edit.id),
  )?.node;

  function start(operation: Edit, initial = '') {
    setEdit(operation);
    setName(initial);
    setMessage('');
    scroll.current?.scrollTo({ y: 0, animated: true });
  }

  async function submit() {
    if (!tree || !snapshot || !edit || saving) return;
    if ((edit.kind !== 'add' || edit.parent !== null) && !selected) {
      setMessage('Esta categoría ya no está disponible.');
      return;
    }
    const trimmed = name.trim();
    if (edit.kind !== 'delete' && trimmed.length < 3) {
      setMessage('Escribe un nombre de al menos 3 caracteres.');
      return;
    }
    if (edit.kind !== 'delete' && entries.some(({ node }) =>
      (edit.kind !== 'rename' || String(node.id) !== edit.id) &&
      node.name.toLocaleLowerCase('es-CL') === trimmed.toLocaleLowerCase('es-CL'),
    )) {
      setMessage('Ya existe una categoría con ese nombre.');
      return;
    }
    if (edit.kind === 'delete' && (selected?.children?.length ||
      snapshot.collections.catalog.some((item) => String(item.categoryId) === edit.id))) {
      setMessage('Reasigna las publicaciones y subcategorías antes de eliminar esta categoría.');
      return;
    }

    const newNode: Category = { id: `cat-${Date.now()}`, name: trimmed, children: [] };
    let added = false;
    function update(nodes: Category[]): Category[] {
      return nodes.flatMap((node) => {
        const id = String(node.id);
        if (edit?.kind === 'delete' && id === edit.id) return [];
        const children = update(node.children ?? []);
        if (edit?.kind === 'add' && edit.parent === id && !added) {
          children.push(newNode);
          added = true;
        }
        return [{
          ...node,
          name: edit?.kind === 'rename' && id === edit.id ? trimmed : node.name,
          children,
        }];
      });
    }
    const categories = Object.fromEntries(Object.entries(tree).map(([key, nodes]) => [key, update(nodes)]));
    if (edit.kind === 'add' && edit.parent === null) {
      categories.Productos = [...(categories.Productos ?? []), newNode];
    }

    setSaving(true);
    setMessage('');
    try {
      await commitStateTransaction(snapshot.revision, { categories });
      setEdit(undefined);
      await refresh();
      setMessage('Cambios guardados.');
    } catch (cause) {
      await refresh();
      setMessage(cause instanceof Error ? cause.message : 'No se pudo guardar la categoría.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Page>
      <Header title="Administrar categorías" back />
      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {error ? <Message title="No pudimos cargar las categorías" detail={error} action="Reintentar" onPress={refresh} /> : null}
        {loading && !tree ? <Message title="Cargando categorías…" busy /> : null}
        {tree && (
          <>
            <Button title="Agregar categoría" disabled={saving} onPress={() => start({ kind: 'add', parent: null })} />
            {edit && (
              <View style={styles.card}>
                <Text accessibilityRole="header" style={styles.title}>
                  {edit.kind === 'delete' ? `¿Eliminar «${selected?.name ?? ''}»?` :
                    edit.kind === 'rename' ? 'Editar categoría' :
                    selected ? `Subcategoría de ${selected.name}` : 'Nueva categoría'}
                </Text>
                {edit.kind !== 'delete' && (
                  <TextInput accessibilityLabel="Nombre de la categoría" placeholder="Nombre"
                    placeholderTextColor={c.muted} value={name} onChangeText={setName}
                    maxLength={100} editable={!saving} style={styles.input} />
                )}
                <Button title={saving ? 'Guardando…' : edit.kind === 'delete' ? 'Confirmar eliminación' : 'Guardar'}
                  disabled={saving || loading} onPress={() => void submit()} />
                <Button outline title="Cancelar" disabled={saving} onPress={() => { setEdit(undefined); setMessage(''); }} />
              </View>
            )}
            {message ? <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text> : null}
            {entries.map(({ node, depth }) => (
              <View key={node.id} style={[styles.card, { marginLeft: Math.min(depth, 5) * 8 }]}>
                <Text style={styles.title}>{node.name}</Text>
                <View style={styles.actions}>
                  <Button outline title="Editar" disabled={saving} onPress={() => start({ kind: 'rename', id: String(node.id) }, node.name)} />
                  <Button outline title="Agregar subcategoría" disabled={saving} onPress={() => start({ kind: 'add', parent: String(node.id) })} />
                  {!node.children?.length && (
                    <Button outline title="Eliminar" disabled={saving} onPress={() => start({ kind: 'delete', id: String(node.id) })} />
                  )}
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </Page>
  );
}

export default function AdminCategoriesRoute() {
  return <AuthGuard requireAdmin screenTitle="Administrar categorías"><CategoriesContent /></AuthGuard>;
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 700, alignSelf: 'center', padding: 16, gap: 10, paddingBottom: 28 },
  card: { borderWidth: 1, borderColor: c.border, borderRadius: 14, padding: 12, gap: 9 },
  title: { fontWeight: '800', color: c.ink, fontSize: 16 },
  input: { minHeight: 44, borderWidth: 1, borderColor: c.border, borderRadius: 10, color: c.ink, paddingHorizontal: 12 },
  message: { color: c.ink },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
