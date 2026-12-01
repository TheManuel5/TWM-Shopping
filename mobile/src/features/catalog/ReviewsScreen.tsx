import { useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams } from "expo-router";
import {
  Button,
  Chip,
  Header,
  Message,
  Page,
  s,
} from "@/components/shopping/ui";
import { colors as c } from "@/theme/shopping";
import { useAuth } from "@/features/auth/AuthProvider";
import { useCatalog } from "./CatalogProvider";
import { ApiError, writeFeedback } from "./gateway";
import type { Question, Review } from "./types";

export default function ReviewsScreen() {
  const { id, tab: initialTab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const { snapshot, loading, error, refresh } = useCatalog();
  const { user } = useAuth();
  const [tab, setTab] = useState(initialTab === "questions" ? "questions" : "reviews");
  const [visibleCount, setVisibleCount] = useState(20);
  const [form, setForm] = useState(false);
  const [answering, setAnswering] = useState<Question | null>(null);
  const [text, setText] = useState("");
  const [rating, setRating] = useState(5);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const item = snapshot?.collections.catalog.find((row) => row.id === id);
  const reviews = (snapshot?.collections[`reviews:${id}`] || []) as Review[];
  const questions = (snapshot?.collections[`questions:${id}`] ||
    []) as Question[];
  const average = reviews.length
    ? reviews.reduce((sum, row) => sum + row.rating, 0) / reviews.length
    : 0;
  const isReview = tab === "reviews";
  const min = answering ? 3 : 5;
  const max = answering || isReview ? 2000 : 1000;
  const canAnswer = Boolean(user && user.rut === item?.ownerRut);

  function openForm(question: Question | null = null) {
    setAnswering(question);
    setText("");
    setFeedback("");
    setForm(true);
  }

  async function submit() {
    const value = text.trim();
    if (saving || !snapshot || value.length < min || value.length > max) return;
    if (answering && !canAnswer) return;
    setSaving(true);
    setFeedback("");
    try {
      await writeFeedback(
        snapshot.revision,
        `${isReview && !answering ? "reviews" : "questions"}:${id}`,
        answering ? { id: answering.id, answer: value } : {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          createdAt: new Date().toISOString(),
          date: new Date().toISOString(),
          ...(isReview
            ? { rating, sellerRating: rating, comment: value }
            : { question: value, answer: null }),
        },
      );
      setForm(false);
      setText("");
      await refresh();
      setFeedback(answering ? "Tu respuesta se publicó." : isReview ? "Tu reseña se publicó." : "Tu pregunta se envió.");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        await refresh();
        setFeedback("La tienda cambió. Revisa tu mensaje y vuelve a enviarlo.");
      } else
        setFeedback(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }
  if (!item)
    return (
      <Page>
        <Header title="Reseñas y preguntas" back />
        <Message
          busy={loading}
          title={loading ? "Cargando opiniones" : "Publicación no disponible"}
          detail={error || undefined}
          action="Reintentar"
          onPress={refresh}
        />
      </Page>
    );
  return (
    <Page>
      <Header title="Reseñas y preguntas" subtitle={item.nombre} back />
      <View style={styles.tabs}>
        <Chip
          title={`Reseñas (${reviews.length})`}
          active={isReview}
          onPress={() => {
            setTab("reviews");
            setFeedback("");
          }}
        />
        <Chip
          title={`Preguntas (${questions.length})`}
          active={!isReview}
          onPress={() => {
            setTab("questions");
            setFeedback("");
          }}
        />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {!!feedback && (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {feedback}
          </Text>
        )}
        {isReview ? (
          <>
            <View style={styles.summary}>
              <View style={{ alignItems: "center", gap: 8 }}>
                <Text style={styles.average}>
                  {average ? average.toFixed(1) : "—"}
                </Text>
                <Text style={{ color: c.primary }}>
                  {average
                    ? "★".repeat(Math.round(average)) +
                      "☆".repeat(5 - Math.round(average))
                    : "☆☆☆☆☆"}
                </Text>
                <Text style={styles.meta}>{reviews.length} reseñas</Text>
              </View>
              <View style={{ flex: 1, gap: 8 }}>
                {[5, 4, 3, 2, 1].map((stars) => {
                  const count = reviews.filter(
                    (row) => row.rating === stars,
                  ).length;
                  return (
                    <View key={stars} style={styles.barRow}>
                      <Text style={styles.meta}>{stars} ★</Text>
                      <View style={styles.bar}>
                        <View
                          style={[
                            styles.fill,
                            {
                              width: `${reviews.length ? (count / reviews.length) * 100 : 0}%`,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.meta}>{count}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
            <Text style={s.h2}>Opiniones de clientes</Text>
            {reviews.slice(0, visibleCount).map((row) => (
              <View key={row.id} style={styles.card}>
                <Text style={styles.author}>{row.author || "Cliente"}</Text>
                <Text style={{ color: "#986000" }}>
                  {"★".repeat(Math.max(0, Math.min(5, Math.round(row.rating))))}
                </Text>
                {row.verified && (
                  <Text style={styles.verified}>Compra verificada</Text>
                )}
                <Text style={s.body}>{row.comment}</Text>
                <Text style={styles.meta}>{formatDate(row.date)}</Text>
              </View>
            ))}
            {visibleCount < reviews.length && (
              <Button
                outline
                title={`Ver más (${Math.min(20, reviews.length - visibleCount)} restantes)`}
                onPress={() => setVisibleCount((n) => n + 20)}
              />
            )}
            {!reviews.length && (
              <Message
                title="Todavía no hay reseñas"
                detail="Las opiniones de compras entregadas aparecerán aquí."
              />
            )}
          </>
        ) : (
          <>
            {questions.slice(0, visibleCount).map((row) => (
              <View key={row.id} style={styles.card}>
                <Text style={styles.author}>{row.user || "Cliente"}</Text>
                <Text style={s.body}>{row.question}</Text>
                <Text style={styles.meta}>{formatDate(row.date)}</Text>
                <View style={styles.answer}>
                  <Text style={styles.author}>
                    {row.answer
                      ? "Respuesta del vendedor"
                      : "Pendiente de respuesta"}
                  </Text>
                  {!!row.answer && <Text style={s.body}>{row.answer}</Text>}
                </View>
                {canAnswer && !row.answer && (
                  <Button outline title="Responder" onPress={() => openForm(row)} />
                )}
              </View>
            ))}
            {visibleCount < questions.length && (
              <Button
                outline
                title={`Ver más (${Math.min(20, questions.length - visibleCount)} restantes)`}
                onPress={() => setVisibleCount((n) => n + 20)}
              />
            )}
            {!questions.length && (
              <Message
                title="Aún no hay preguntas"
                detail="Consulta al vendedor sobre esta publicación."
              />
            )}
          </>
        )}
        {!snapshot?.isAuthenticated && (
          <Text style={styles.notice}>
            Inicia sesión desde Mi cuenta para publicar. Para escribir una
            reseña necesitas una compra entregada.
          </Text>
        )}
      </ScrollView>
      <View style={styles.bottom}>
        <Button
          title={isReview ? "Escribir reseña" : "Hacer una pregunta"}
          disabled={!snapshot?.isAuthenticated}
          onPress={() => openForm()}
        />
      </View>
      <Modal
        visible={form}
        animationType="slide"
        onRequestClose={() => {
          if (!saving) setForm(false);
        }}
      >
        <Page>
          <Header
            title={answering ? "Responder pregunta" : isReview ? "Escribe tu reseña" : "Pregunta al vendedor"}
          />
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
          >
            <Text style={s.h2}>{item.nombre}</Text>
            {answering && <Text style={s.body}>{answering.question}</Text>}
            {!answering && isReview && (
              <>
                <Text style={s.body}>
                  Solo puedes reseñar artículos de una compra entregada. El
                  servidor verificará tu compra.
                </Text>
                <View style={styles.tabs}>
                  {[1, 2, 3, 4, 5].map((value) => (
                    <Chip
                      key={value}
                      title={`${value} ★`}
                      active={rating === value}
                      onPress={() => setRating(value)}
                    />
                  ))}
                </View>
              </>
            )}
            <TextInput
              accessibilityLabel={answering ? "Tu respuesta" : isReview ? "Tu reseña" : "Tu pregunta"}
              placeholder={
                answering ? "Escribe tu respuesta…" : isReview
                  ? "Cuéntanos cómo fue tu compra…"
                  : "¿Qué te gustaría saber?"
              }
              value={text}
              onChangeText={setText}
              maxLength={max}
              multiline
              style={styles.input}
              textAlignVertical="top"
            />
            <Text style={styles.meta}>
              {text.length}/{max} · mínimo {min} caracteres
            </Text>
            {!!feedback && (
              <Text accessibilityLiveRegion="polite" style={styles.notice}>
                {feedback}
              </Text>
            )}
            <Button
              title={saving ? "Enviando…" : "Publicar"}
              disabled={saving || text.trim().length < min}
              onPress={submit}
            />
            <Button
              outline
              title="Cancelar"
              disabled={saving}
              onPress={() => setForm(false)}
            />
          </ScrollView>
        </Page>
      </Modal>
    </Page>
  );
}
function formatDate(date: string) {
  const value = new Date(date);
  return Number.isNaN(value.getTime()) ? "" : value.toLocaleDateString("es-CL");
}
const styles = StyleSheet.create({
  tabs: { padding: 16, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  content: { padding: 18, gap: 16 },
  summary: {
    flexDirection: "row",
    padding: 18,
    gap: 24,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 16,
  },
  average: { color: c.ink, fontWeight: "900", fontSize: 42 },
  barRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  bar: { height: 6, flex: 1, borderRadius: 6, backgroundColor: c.primarySoft },
  fill: { height: "100%", backgroundColor: c.primary, borderRadius: 6 },
  card: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 14,
    padding: 16,
    gap: 9,
  },
  author: { color: c.ink, fontWeight: "700", fontSize: 13 },
  meta: { color: c.muted, fontSize: 11 },
  verified: { color: c.success, fontSize: 11 },
  answer: {
    backgroundColor: c.background,
    padding: 12,
    borderRadius: 10,
    gap: 8,
  },
  bottom: { padding: 14, borderTopWidth: 1, borderColor: c.border },
  input: {
    minHeight: 160,
    padding: 16,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 14,
    color: c.ink,
    fontSize: 15,
  },
  notice: { color: c.primary, fontSize: 13, lineHeight: 21 },
});
