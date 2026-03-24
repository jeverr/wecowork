import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  FlatList,
  Linking,
  Modal,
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
import { apiFetch } from "@/lib/api";

export default function CompaniesScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;

  const [selectedCompany, setSelectedCompany] = useState<any | null>(null);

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

  const getInitials = (name: string) =>
    name.split(" ").map((n: string) => n[0]).slice(0, 2).join("").toUpperCase();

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
          const initials = getInitials(item.name);
          const color = industryColors[item.industry] ?? theme.accent;
          return (
            <Pressable
              onPress={() => setSelectedCompany(item)}
              style={[styles.companyCard, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}
            >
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
                    <View style={styles.metaItem}>
                      <Feather name="globe" size={12} color={theme.accent} />
                      <Text style={[styles.metaText, { color: theme.accent }]}>Tryk for at se mere</Text>
                    </View>
                  )}
                </View>
              </View>
              <Feather name="chevron-right" size={16} color={theme.textMuted} style={{ alignSelf: "center" }} />
            </Pressable>
          );
        }}
      />

      {/* Company detail modal */}
      <Modal
        visible={!!selectedCompany}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedCompany(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setSelectedCompany(null)}>
          <Pressable style={[styles.modalSheet, { backgroundColor: theme.backgroundCard }]} onPress={e => e.stopPropagation()}>
            {selectedCompany && (() => {
              const color = industryColors[selectedCompany.industry] ?? theme.accent;
              const initials = getInitials(selectedCompany.name);
              return (
                <>
                  <View style={styles.handle} />
                  <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: bottomPad + 24 }}>
                    {/* Logo + navn */}
                    <View style={styles.modalHeader}>
                      <View style={[styles.modalLogo, { backgroundColor: color + "20" }]}>
                        <Text style={[styles.modalLogoText, { color }]}>{initials}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.modalName, { color: theme.text }]}>{selectedCompany.name}</Text>
                        {selectedCompany.industry && (
                          <View style={[styles.industryTag, { backgroundColor: color + "20", marginTop: 4 }]}>
                            <Text style={[styles.industryText, { color }]}>{selectedCompany.industry}</Text>
                          </View>
                        )}
                      </View>
                    </View>

                    {/* Beskrivelse */}
                    {selectedCompany.description && (
                      <View style={styles.section}>
                        <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>Om virksomheden</Text>
                        <Text style={[styles.sectionText, { color: theme.text }]}>{selectedCompany.description}</Text>
                      </View>
                    )}

                    {/* Meta */}
                    <View style={[styles.metaBox, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
                      {selectedCompany.memberCount > 0 && (
                        <View style={styles.metaRow}>
                          <Feather name="users" size={15} color={theme.textMuted} />
                          <Text style={[styles.metaRowText, { color: theme.textSecondary }]}>
                            {selectedCompany.memberCount} {selectedCompany.memberCount === 1 ? "medarbejder" : "medarbejdere"}
                          </Text>
                        </View>
                      )}
                      {selectedCompany.website && (
                        <Pressable
                          style={styles.metaRow}
                          onPress={() => Linking.openURL(selectedCompany.website)}
                        >
                          <Feather name="globe" size={15} color={theme.accent} />
                          <Text style={[styles.metaRowText, { color: theme.accent }]}>{selectedCompany.website}</Text>
                        </Pressable>
                      )}
                    </View>
                  </ScrollView>

                  <Pressable
                    onPress={() => setSelectedCompany(null)}
                    style={[styles.closeBtn, { borderColor: theme.border }]}
                  >
                    <Text style={[styles.closeBtnText, { color: theme.textSecondary }]}>Luk</Text>
                  </Pressable>
                </>
              );
            })()}
          </Pressable>
        </Pressable>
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
  empty: { alignItems: "center", gap: 8, padding: 40, borderRadius: 16, borderWidth: 1 },
  emptyTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  companyCard: {
    flexDirection: "row",
    gap: 14,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    alignItems: "flex-start",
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
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: "85%",
  },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: "#CBD5E1", alignSelf: "center", marginBottom: 20 },
  modalHeader: { flexDirection: "row", gap: 16, alignItems: "flex-start", marginBottom: 20 },
  modalLogo: { width: 64, height: 64, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  modalLogoText: { fontSize: 22, fontFamily: "Inter_700Bold" },
  modalName: { fontSize: 20, fontFamily: "Inter_700Bold" },
  section: { marginBottom: 20 },
  sectionLabel: { fontSize: 12, fontFamily: "Inter_500Medium", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 },
  sectionText: { fontSize: 15, fontFamily: "Inter_400Regular", lineHeight: 23 },
  metaBox: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 12, marginBottom: 16 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  metaRowText: { fontSize: 14, fontFamily: "Inter_400Regular", flex: 1 },
  closeBtn: { borderWidth: 1, borderRadius: 14, paddingVertical: 14, alignItems: "center", marginBottom: 8 },
  closeBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
