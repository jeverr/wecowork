import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import React from "react";
import {
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { apiFetch } from "@/lib/api";

export default function EventsScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;
  const queryClient = useQueryClient();

  const { data: events = [], isLoading, refetch } = useQuery({
    queryKey: ["events"],
    queryFn: () => apiFetch("/events"),
  });

  const rsvpMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/events/${id}/rsvp`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["events"] }),
  });

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: theme.backgroundCard, borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={24} color={theme.text} />
        </Pressable>
        <View>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Events</Text>
        </View>
        <View style={{ width: 40 }} />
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
          </View>
        )}
        renderItem={({ item }: { item: any }) => (
          <View style={[styles.eventCard, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
            <View style={[styles.dateBadge, { backgroundColor: theme.primary }]}>
              <Text style={styles.dateDay}>{new Date(item.date).getDate()}</Text>
              <Text style={styles.dateMonth}>{new Date(item.date).toLocaleString("da-DK", { month: "short" }).toUpperCase()}</Text>
            </View>
            <View style={styles.eventContent}>
              <Text style={[styles.eventTitle, { color: theme.text }]}>{item.title}</Text>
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
                  style={[
                    styles.rsvpBtn,
                    { backgroundColor: item.hasRsvp ? "#10B981" : theme.primary },
                  ]}
                >
                  <Feather name={item.hasRsvp ? "check" : "plus"} size={14} color="#FFFFFF" />
                  <Text style={styles.rsvpBtnText}>{item.hasRsvp ? "Tilmeldt" : "Tilmeld"}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
      />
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
  empty: { alignItems: "center", gap: 8, padding: 40, borderRadius: 16, borderWidth: 1 },
  emptyTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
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
  eventTitle: { fontSize: 16, fontFamily: "Inter_700Bold" },
  eventDesc: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 19 },
  locationRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  locationText: { fontSize: 12, fontFamily: "Inter_400Regular" },
  eventFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 },
  rsvpCount: { fontSize: 12, fontFamily: "Inter_400Regular" },
  rsvpBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20 },
  rsvpBtnText: { color: "#FFFFFF", fontSize: 13, fontFamily: "Inter_600SemiBold" },
});
