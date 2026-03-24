"use no memo";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { WecoButton } from "@/components/ui/WecoButton";

export default function EventsScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [showCreate, setShowCreate] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [dateError, setDateError] = useState("");

  const parseDanishDate = (str: string): Date | null => {
    const parts = str.trim().split(/[-./]/);
    if (parts.length !== 3) return null;
    const [day, month, year] = parts;
    const d = new Date(`${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`);
    return isNaN(d.getTime()) ? null : d;
  };

  const { data: events = [], isLoading, refetch } = useQuery({
    queryKey: ["events"],
    queryFn: () => apiFetch("/events"),
  });

  const rsvpMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/events/${id}/rsvp`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["events"] }),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const parsed = parseDanishDate(newDate);
      if (!parsed) throw new Error("Ugyldig dato");
      return apiFetch("/events", {
        method: "POST",
        body: JSON.stringify({
          title: newTitle.trim(),
          description: newDesc.trim() || undefined,
          date: parsed.toISOString(),
          location: newLocation.trim() || undefined,
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      setShowCreate(false);
      setNewTitle("");
      setNewDesc("");
      setNewDate("");
      setNewLocation("");
      setDateError("");
    },
    onError: (e: any) => {
      setDateError(e.message ?? "Noget gik galt");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/events/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      setDeleteTarget(null);
    },
  });

  const openCreate = () => {
    setNewTitle("");
    setNewDesc("");
    setNewDate("");
    setNewLocation("");
    setDateError("");
    setShowCreate(true);
  };

  const canCreate = newTitle.trim().length > 0;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: theme.backgroundCard, borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={24} color={theme.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Events</Text>
        {isAdmin ? (
          <Pressable onPress={openCreate} style={[styles.addBtn, { backgroundColor: theme.accent }]}>
            <Feather name="plus" size={20} color="#FFFFFF" />
          </Pressable>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <FlatList
        data={events}
        keyExtractor={(e: any) => String(e.id)}
        contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 100, gap: 14 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={theme.accent} />}
        ListEmptyComponent={() => (
          <View style={[styles.empty, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
            <Feather name="calendar" size={40} color={theme.textMuted} />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>Ingen kommende events</Text>
            {isAdmin && (
              <Text style={[styles.emptyHint, { color: theme.textMuted }]}>Tryk + øverst for at oprette et event</Text>
            )}
          </View>
        )}
        renderItem={({ item }: { item: any }) => (
          <View style={[styles.eventCard, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
            <View style={[styles.dateBadge, { backgroundColor: theme.primary }]}>
              <Text style={styles.dateDay}>{new Date(item.date).getDate()}</Text>
              <Text style={styles.dateMonth}>{new Date(item.date).toLocaleString("da-DK", { month: "short" }).toUpperCase()}</Text>
            </View>
            <View style={styles.eventContent}>
              <View style={styles.titleRow}>
                <Text style={[styles.eventTitle, { color: theme.text }]} numberOfLines={2}>{item.title}</Text>
                {isAdmin && (
                  <Pressable
                    onPress={() => setDeleteTarget(item)}
                    style={[styles.deleteBtn, { backgroundColor: "#EF444415" }]}
                    hitSlop={8}
                  >
                    <Feather name="trash-2" size={14} color="#EF4444" />
                  </Pressable>
                )}
              </View>
              {item.description && (
                <Text style={[styles.eventDesc, { color: theme.textSecondary }]} numberOfLines={2}>{item.description}</Text>
              )}
              {item.location && (
                <View style={styles.locationRow}>
                  <Feather name="map-pin" size={12} color={theme.textMuted} />
                  <Text style={[styles.locationText, { color: theme.textMuted }]}>{item.location}</Text>
                </View>
              )}
              <View style={styles.eventFooter}>
                <Text style={[styles.rsvpCount, { color: theme.textMuted }]}>
                  {item.rsvpCount} tilmeldte
                </Text>
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    rsvpMutation.mutate(item.id);
                  }}
                  style={[styles.rsvpBtn, { backgroundColor: item.hasRsvp ? "#10B981" : theme.primary }]}
                >
                  <Feather name={item.hasRsvp ? "check" : "plus"} size={14} color="#FFFFFF" />
                  <Text style={styles.rsvpBtnText}>{item.hasRsvp ? "Tilmeldt" : "Tilmeld"}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
      />

      {/* Opret event modal */}
      <Modal
        visible={showCreate}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCreate(false)}
      >
        <View style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: theme.backgroundCard }]}>
            <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Nyt event</Text>
              <Pressable onPress={() => setShowCreate(false)} style={styles.closeBtn}>
                <Feather name="x" size={22} color={theme.text} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: bottomPad + 20 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: theme.textMuted }]}>Titel *</Text>
                <TextInput
                  style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundSecondary }]}
                  value={newTitle}
                  onChangeText={setNewTitle}
                  placeholder="Navn på eventet"
                  placeholderTextColor={theme.textMuted}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: theme.textMuted }]}>Dato  (DD-MM-ÅÅÅÅ)</Text>
                <TextInput
                  style={[styles.input, { color: theme.text, borderColor: dateError ? "#EF4444" : theme.border, backgroundColor: theme.backgroundSecondary }]}
                  value={newDate}
                  onChangeText={(v) => { setNewDate(v); setDateError(""); }}
                  placeholder="fx 15-06-2025"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="numbers-and-punctuation"
                />
                {dateError ? (
                  <Text style={{ color: "#EF4444", fontSize: 12, fontFamily: "Inter_400Regular" }}>{dateError}</Text>
                ) : null}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: theme.textMuted }]}>Lokation</Text>
                <TextInput
                  style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundSecondary }]}
                  value={newLocation}
                  onChangeText={setNewLocation}
                  placeholder="fx Mødelokale A"
                  placeholderTextColor={theme.textMuted}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: theme.textMuted }]}>Beskrivelse</Text>
                <TextInput
                  style={[styles.textarea, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundSecondary }]}
                  value={newDesc}
                  onChangeText={setNewDesc}
                  placeholder="Hvad sker der?"
                  placeholderTextColor={theme.textMuted}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />
              </View>

              <WecoButton
                title={createMutation.isPending ? "Opretter..." : "Opret event"}
                onPress={() => createMutation.mutate()}
                disabled={createMutation.isPending || !canCreate}
                fullWidth
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Slet bekræftelse modal */}
      <Modal
        visible={!!deleteTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}
      >
        <View style={styles.overlay}>
          <View style={[styles.confirmBox, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
            <View style={[styles.confirmIcon, { backgroundColor: "#EF444415" }]}>
              <Feather name="trash-2" size={28} color="#EF4444" />
            </View>
            <Text style={[styles.confirmTitle, { color: theme.text }]}>Slet event?</Text>
            <Text style={[styles.confirmText, { color: theme.textMuted }]}>
              "{deleteTarget?.title}" slettes permanent og alle tilmeldinger fjernes.
            </Text>
            <View style={styles.confirmBtns}>
              <WecoButton
                title="Fortryd"
                variant="ghost"
                onPress={() => setDeleteTarget(null)}
                style={{ flex: 1 }}
              />
              <WecoButton
                title={deleteMutation.isPending ? "Sletter..." : "Ja, slet"}
                onPress={() => deleteMutation.mutate(deleteTarget.id)}
                disabled={deleteMutation.isPending}
                style={{ flex: 1, backgroundColor: "#EF4444" }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  backBtn: { width: 40, height: 40, justifyContent: "center" },
  headerTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },
  addBtn: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", gap: 8, padding: 40, borderRadius: 16, borderWidth: 1 },
  emptyTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  emptyHint: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" },
  eventCard: {
    flexDirection: "row",
    gap: 14,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  dateBadge: { width: 52, height: 60, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  dateDay: { color: "#FFFFFF", fontSize: 22, fontFamily: "Inter_700Bold" },
  dateMonth: { color: "rgba(255,255,255,0.8)", fontSize: 10, fontFamily: "Inter_600SemiBold", letterSpacing: 0.5 },
  eventContent: { flex: 1, gap: 4 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  eventTitle: { flex: 1, fontSize: 16, fontFamily: "Inter_700Bold" },
  deleteBtn: { width: 30, height: 30, borderRadius: 8, alignItems: "center", justifyContent: "center", marginTop: 1 },
  eventDesc: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 19 },
  locationRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  locationText: { fontSize: 12, fontFamily: "Inter_400Regular" },
  eventFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 },
  rsvpCount: { fontSize: 12, fontFamily: "Inter_400Regular" },
  rsvpBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20 },
  rsvpBtnText: { color: "#FFFFFF", fontSize: 13, fontFamily: "Inter_600SemiBold" },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "90%" },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    paddingTop: 16,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 19, fontFamily: "Inter_700Bold" },
  closeBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  fieldGroup: { gap: 6 },
  label: { fontSize: 13, fontFamily: "Inter_500Medium" },
  input: {
    height: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  textarea: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingTop: 12,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    minHeight: 100,
  },
  confirmBox: {
    margin: 24,
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    alignSelf: "center",
    width: "90%",
  },
  confirmIcon: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center" },
  confirmTitle: { fontSize: 19, fontFamily: "Inter_700Bold" },
  confirmText: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
  confirmBtns: { flexDirection: "row", gap: 10, width: "100%", marginTop: 4 },
});
