"use no memo";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState, useMemo } from "react";
import {
  FlatList,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { apiFetch } from "@/lib/api";

interface Person {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  company: string | null;
}

export default function PersonsScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;

  const [search, setSearch] = useState("");

  const { data: persons = [], isLoading, refetch } = useQuery<Person[]>({
    queryKey: ["persons"],
    queryFn: () => apiFetch("/users"),
  });

  const filtered = useMemo(
    () =>
      persons.filter(
        p =>
          p.name.toLowerCase().includes(search.toLowerCase()) ||
          p.email.toLowerCase().includes(search.toLowerCase()) ||
          (p.company ?? "").toLowerCase().includes(search.toLowerCase())
      ),
    [persons, search]
  );

  const getInitials = (name: string) =>
    name.split(" ").map(n => n[0]).slice(0, 2).join("").toUpperCase();

  const avatarColors = ["#4A90D9", "#8B5CF6", "#10B981", "#F59E0B", "#EF4444", "#1A2744"];
  const getColor = (id: number) => avatarColors[id % avatarColors.length];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: theme.backgroundCard, borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={24} color={theme.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Personer</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Søgefelt */}
      <View style={[styles.searchWrap, { backgroundColor: theme.backgroundCard, borderBottomColor: theme.border }]}>
        <View style={[styles.searchBox, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
          <Feather name="search" size={16} color={theme.textMuted} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Søg efter navn, mail eller virksomhed..."
            placeholderTextColor={theme.textMuted}
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
            autoCapitalize="none"
          />
          {search.length > 0 && (
            <Pressable onPress={() => setSearch("")}>
              <Feather name="x" size={16} color={theme.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={p => String(p.id)}
        contentContainerStyle={{ padding: 16, paddingBottom: bottomPad + 100, gap: 10 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={theme.accent} />
        }
        ListEmptyComponent={() => (
          <View style={[styles.empty, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
            <Feather name="users" size={40} color={theme.textMuted} />
            <Text style={[styles.emptyText, { color: theme.textMuted }]}>
              {search ? "Ingen resultater" : "Ingen brugere fundet"}
            </Text>
          </View>
        )}
        renderItem={({ item }) => {
          const color = getColor(item.id);
          const initials = getInitials(item.name);
          return (
            <View style={[styles.card, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
              <View style={[styles.avatar, { backgroundColor: color + "20" }]}>
                <Text style={[styles.avatarText, { color }]}>{initials}</Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.name, { color: theme.text }]}>{item.name}</Text>
                <Pressable onPress={() => Linking.openURL(`mailto:${item.email}`)}>
                  <Text style={[styles.contact, { color: theme.accent }]}>{item.email}</Text>
                </Pressable>
                {item.phone ? (
                  <Pressable onPress={() => Linking.openURL(`tel:${item.phone}`)}>
                    <Text style={[styles.contact, { color: theme.textSecondary }]}>{item.phone}</Text>
                  </Pressable>
                ) : null}
                {item.company ? (
                  <Text style={[styles.company, { color: theme.textMuted }]} numberOfLines={1}>
                    {(() => {
                      try {
                        const parsed = JSON.parse(item.company!);
                        return Array.isArray(parsed) ? parsed.join(", ") : item.company;
                      } catch {
                        return item.company;
                      }
                    })()}
                  </Text>
                ) : null}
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
  searchWrap: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular" },
  empty: {
    alignItems: "center",
    gap: 10,
    padding: 40,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 20,
  },
  emptyText: { fontSize: 15, fontFamily: "Inter_500Medium" },
  card: {
    flexDirection: "row",
    alignItems: "center",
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
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 18, fontFamily: "Inter_700Bold" },
  name: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  contact: { fontSize: 13, fontFamily: "Inter_400Regular" },
  company: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
});
