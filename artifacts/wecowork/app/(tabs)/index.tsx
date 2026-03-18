import { Feather, Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useCallback } from "react";
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";

const QuickTile = ({
  icon,
  label,
  color,
  onPress,
}: {
  icon: any;
  label: string;
  color: string;
  onPress: () => void;
}) => {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: theme.backgroundCard, borderColor: theme.border, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <View style={[styles.tileIcon, { backgroundColor: color + "20" }]}>
        <Feather name={icon} size={22} color={color} />
      </View>
      <Text style={[styles.tileLabel, { color: theme.text }]}>{label}</Text>
    </Pressable>
  );
};

export default function HomeScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const isWeb = Platform.OS === "web";

  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;

  const { data: pinnedPosts = [], refetch: refetchPosts, isLoading: postsLoading } = useQuery({
    queryKey: ["posts", "pinned"],
    queryFn: () => apiFetch("/posts?pinned=true"),
  });

  const { data: events = [], refetch: refetchEvents } = useQuery({
    queryKey: ["events"],
    queryFn: () => apiFetch("/events"),
  });

  const [refreshing, setRefreshing] = React.useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refetchPosts(), refetchEvents()]);
    setRefreshing(false);
  }, [refetchPosts, refetchEvents]);

  const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "God morgen";
    if (hour < 17) return "God eftermiddag";
    return "God aften";
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString("da-DK", { weekday: "long", day: "numeric", month: "long" });
  };

  const upcomingEvents = events.slice(0, 3);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={{ paddingBottom: bottomPad + 100 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
    >
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: theme.primary }]}>
        <View>
          <Text style={styles.greetingLabel}>{greeting()},</Text>
          <Text style={styles.userName}>{user?.name?.split(" ")[0] ?? "Lejer"}</Text>
          {user?.company ? (
            <Text style={styles.companyLabel}>{user.company}</Text>
          ) : null}
        </View>
        <Pressable style={styles.notifBtn}>
          <Feather name="bell" size={22} color="#FFFFFF" />
        </Pressable>
      </View>

      <View style={styles.content}>
        {/* Quick access */}
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Hurtig adgang</Text>
        <View style={styles.tileGrid}>
          <QuickTile icon="shopping-cart" label="Trustbar" color="#4A90D9" onPress={() => router.push("/(tabs)/trustbar")} />
          <QuickTile icon="calendar" label="Book lokale" color="#10B981" onPress={() => router.push("/(tabs)/booking")} />
          <QuickTile icon="message-square" label="Opslag" color="#F59E0B" onPress={() => router.push("/(tabs)/feed")} />
          <QuickTile icon="briefcase" label="Virksomheder" color="#8B5CF6" onPress={() => router.push("/companies")} />
          <QuickTile icon="mic" label="Podcast" color="#EF4444" onPress={() => router.push("/(tabs)/booking")} />
          <QuickTile icon="file-text" label="Dokumenter" color="#6B7280" onPress={() => router.push("/documents")} />
        </View>

        {/* Pinned posts */}
        {pinnedPosts.length > 0 && (
          <>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Vigtige beskeder</Text>
            {pinnedPosts.map((post: any) => (
              <Pressable
                key={post.id}
                onPress={() => router.push({ pathname: "/post/[id]", params: { id: post.id } })}
                style={({ pressed }) => [
                  styles.pinnedCard,
                  { backgroundColor: theme.primary, opacity: pressed ? 0.9 : 1 },
                ]}
              >
                <View style={styles.pinnedBadge}>
                  <Feather name="pin" size={12} color="#FFFFFF" />
                  <Text style={styles.pinnedBadgeText}>Fastgjort</Text>
                </View>
                <Text style={styles.pinnedTitle}>{post.title}</Text>
                <Text style={styles.pinnedContent} numberOfLines={2}>{post.content}</Text>
                <View style={styles.pinnedMeta}>
                  <Text style={styles.pinnedMetaText}>{post.userName}</Text>
                  <Feather name="chevron-right" size={16} color="rgba(255,255,255,0.7)" />
                </View>
              </Pressable>
            ))}
          </>
        )}

        {/* Events */}
        {upcomingEvents.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Kommende events</Text>
              <Pressable onPress={() => router.push("/events")}>
                <Text style={[styles.seeAll, { color: theme.accent }]}>Se alle</Text>
              </Pressable>
            </View>
            {upcomingEvents.map((event: any) => (
              <Pressable
                key={event.id}
                onPress={() => router.push("/events")}
                style={({ pressed }) => [
                  styles.eventCard,
                  { backgroundColor: theme.backgroundCard, borderColor: theme.border, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <View style={[styles.eventDateBox, { backgroundColor: theme.accentLight }]}>
                  <Text style={[styles.eventDateNum, { color: theme.accent }]}>
                    {new Date(event.date).getDate()}
                  </Text>
                  <Text style={[styles.eventDateMonth, { color: theme.accent }]}>
                    {new Date(event.date).toLocaleString("da-DK", { month: "short" }).toUpperCase()}
                  </Text>
                </View>
                <View style={styles.eventInfo}>
                  <Text style={[styles.eventTitle, { color: theme.text }]} numberOfLines={1}>{event.title}</Text>
                  {event.location && (
                    <View style={styles.eventLocation}>
                      <Feather name="map-pin" size={12} color={theme.textMuted} />
                      <Text style={[styles.eventLocationText, { color: theme.textMuted }]}>{event.location}</Text>
                    </View>
                  )}
                  <Text style={[styles.eventRsvp, { color: theme.textSecondary }]}>
                    {event.rsvpCount} {event.rsvpCount === 1 ? "tilmeldt" : "tilmeldte"}
                  </Text>
                </View>
                {event.hasRsvp && (
                  <View style={[styles.rsvpBadge, { backgroundColor: "#10B981" + "20" }]}>
                    <Feather name="check" size={14} color="#10B981" />
                  </View>
                )}
              </Pressable>
            ))}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 24,
    paddingBottom: 28,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  greetingLabel: { fontSize: 14, color: "rgba(255,255,255,0.7)", fontFamily: "Inter_400Regular" },
  userName: { fontSize: 26, color: "#FFFFFF", fontFamily: "Inter_700Bold", marginTop: 2 },
  companyLabel: { fontSize: 13, color: "rgba(255,255,255,0.6)", fontFamily: "Inter_400Regular", marginTop: 2 },
  notifBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  content: { paddingHorizontal: 20, paddingTop: 24, gap: 0 },
  sectionTitle: { fontSize: 18, fontFamily: "Inter_700Bold", marginBottom: 14, marginTop: 8 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14, marginTop: 8 },
  seeAll: { fontSize: 14, fontFamily: "Inter_500Medium" },
  tileGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 24 },
  tile: {
    width: "30%",
    flex: 1,
    minWidth: 90,
    aspectRatio: 1,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  tileIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  tileLabel: { fontSize: 12, fontFamily: "Inter_500Medium", textAlign: "center" },
  pinnedCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#1A2744",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  },
  pinnedBadge: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 8 },
  pinnedBadgeText: { fontSize: 11, color: "rgba(255,255,255,0.8)", fontFamily: "Inter_500Medium", textTransform: "uppercase", letterSpacing: 0.5 },
  pinnedTitle: { fontSize: 17, color: "#FFFFFF", fontFamily: "Inter_700Bold", marginBottom: 6 },
  pinnedContent: { fontSize: 14, color: "rgba(255,255,255,0.8)", fontFamily: "Inter_400Regular", lineHeight: 20, marginBottom: 12 },
  pinnedMeta: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  pinnedMetaText: { fontSize: 13, color: "rgba(255,255,255,0.6)", fontFamily: "Inter_400Regular" },
  eventCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  eventDateBox: {
    width: 48,
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  eventDateNum: { fontSize: 20, fontFamily: "Inter_700Bold", lineHeight: 24 },
  eventDateMonth: { fontSize: 10, fontFamily: "Inter_600SemiBold", letterSpacing: 0.5 },
  eventInfo: { flex: 1 },
  eventTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold", marginBottom: 4 },
  eventLocation: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 2 },
  eventLocationText: { fontSize: 12, fontFamily: "Inter_400Regular" },
  eventRsvp: { fontSize: 12, fontFamily: "Inter_400Regular" },
  rsvpBadge: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
});
