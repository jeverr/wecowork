import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import {
  FlatList,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { apiFetch } from "@/lib/api";

export default function CompaniesScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;

  const { data: companies = [], isLoading, refetch } = useQuery({
    queryKey: ["companies"],
    queryFn: () => apiFetch("/companies"),
  });

  const industryColors: Record<string, string> = {
    "Design & Marketing": "#8B5CF6",
    "Software": "#4A90D9",
    "Bæredygtighed": "#10B981",
    "Medier": "#F59E0B",
    "Jura": "#1A2744",
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: theme.backgroundCard, borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={24} color={theme.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Virksomheder</Text>
        <View style={{ width: 40 }} />
      </View>

      <FlatList
        data={companies}
        keyExtractor={(c: any) => String(c.id)}
        contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 100, gap: 12 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={theme.accent} />}
        ListEmptyComponent={() => (
          <View style={[styles.empty, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
            <Feather name="building" size={40} color={theme.textMuted} />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>Ingen virksomheder registreret</Text>
          </View>
        )}
        renderItem={({ item }: { item: any }) => {
          const initials = item.name.split(" ").map((n: string) => n[0]).slice(0, 2).join("").toUpperCase();
          const color = industryColors[item.industry] ?? theme.accent;
          return (
            <View style={[styles.companyCard, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
              <View style={[styles.companyLogo, { backgroundColor: color + "20" }]}>
                <Text style={[styles.companyLogoText, { color }]}>{initials}</Text>
              </View>
              <View style={styles.companyInfo}>
                <Text style={[styles.companyName, { color: theme.text }]}>{item.name}</Text>
                {item.industry && (
                  <View style={[styles.industryTag, { backgroundColor: color + "20" }]}>
                    <Text style={[styles.industryText, { color }]}>{item.industry}</Text>
                  </View>
                )}
                {item.description && (
                  <Text style={[styles.companyDesc, { color: theme.textSecondary }]} numberOfLines={2}>
                    {item.description}
                  </Text>
                )}
                <View style={styles.companyMeta}>
                  {item.memberCount && (
                    <View style={styles.metaItem}>
                      <Feather name="users" size={12} color={theme.textMuted} />
                      <Text style={[styles.metaText, { color: theme.textMuted }]}>{item.memberCount} medl.</Text>
                    </View>
                  )}
                  {item.website && (
                    <Pressable onPress={() => Linking.openURL(item.website)} style={styles.metaItem}>
                      <Feather name="globe" size={12} color={theme.accent} />
                      <Text style={[styles.metaText, { color: theme.accent }]}>Webside</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </View>
          );
        }}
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
  companyCard: {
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
  companyLogo: { width: 52, height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  companyLogoText: { fontSize: 18, fontFamily: "Inter_700Bold" },
  companyInfo: { flex: 1, gap: 6 },
  companyName: { fontSize: 16, fontFamily: "Inter_700Bold" },
  industryTag: { alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  industryText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  companyDesc: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 19 },
  companyMeta: { flexDirection: "row", gap: 14, flexWrap: "wrap" },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 12, fontFamily: "Inter_400Regular" },
});
