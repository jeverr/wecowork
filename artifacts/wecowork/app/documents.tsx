import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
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
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { apiFetch } from "@/lib/api";

const categoryIcons: Record<string, any> = {
  "Praktisk": "settings",
  "Regler": "shield",
  "Kontakt": "phone",
};

export default function DocumentsScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;
  const [selectedDoc, setSelectedDoc] = useState<any>(null);

  const { data: documents = [], isLoading, refetch } = useQuery({
    queryKey: ["documents"],
    queryFn: () => apiFetch("/documents"),
  });

  const grouped: Record<string, any[]> = documents.reduce((acc: any, doc: any) => {
    if (!acc[doc.category]) acc[doc.category] = [];
    acc[doc.category].push(doc);
    return acc;
  }, {});

  const sections = Object.entries(grouped);

  const categoryColors: Record<string, string> = {
    "Praktisk": "#4A90D9",
    "Regler": "#EF4444",
    "Kontakt": "#10B981",
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: theme.backgroundCard, borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={24} color={theme.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Dokumenter</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 100 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={theme.accent} />}
      >
        {sections.map(([category, docs]) => (
          <View key={category} style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={[styles.catIcon, { backgroundColor: (categoryColors[category] ?? theme.accent) + "20" }]}>
                <Feather name={categoryIcons[category] ?? "folder"} size={16} color={categoryColors[category] ?? theme.accent} />
              </View>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>{category}</Text>
            </View>
            {docs.map(doc => (
              <Pressable
                key={doc.id}
                onPress={() => setSelectedDoc(doc)}
                style={({ pressed }) => [
                  styles.docCard,
                  { backgroundColor: theme.backgroundCard, borderColor: theme.border, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Feather name="file-text" size={20} color={categoryColors[category] ?? theme.accent} />
                <View style={styles.docInfo}>
                  <Text style={[styles.docTitle, { color: theme.text }]}>{doc.title}</Text>
                  <Text style={[styles.docDate, { color: theme.textMuted }]}>
                    Opdateret {new Date(doc.updatedAt).toLocaleDateString("da-DK")}
                  </Text>
                </View>
                <Feather name="chevron-right" size={18} color={theme.textMuted} />
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>

      {/* Document viewer */}
      <Modal
        visible={!!selectedDoc}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedDoc(null)}
      >
        <View style={styles.docOverlay}>
          <View style={[styles.docSheet, { backgroundColor: theme.backgroundCard }]}>
            <View style={[styles.docHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.docHeaderTitle, { color: theme.text }]}>{selectedDoc?.title}</Text>
              <Pressable onPress={() => setSelectedDoc(null)} style={styles.closeBtn}>
                <Feather name="x" size={22} color={theme.text} />
              </Pressable>
            </View>
            <ScrollView
              style={styles.docContent}
              contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 20 }}
              showsVerticalScrollIndicator={false}
            >
              <Text style={[styles.docText, { color: theme.textSecondary }]}>
                {selectedDoc?.content}
              </Text>
            </ScrollView>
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
  section: { marginBottom: 24 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  catIcon: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  sectionTitle: { fontSize: 17, fontFamily: "Inter_700Bold" },
  docCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  docInfo: { flex: 1 },
  docTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  docDate: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  docOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  docSheet: {
    height: "85%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  docHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    paddingTop: 16,
    borderBottomWidth: 1,
  },
  docHeaderTitle: { fontSize: 19, fontFamily: "Inter_700Bold", flex: 1, marginRight: 12 },
  closeBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  docContent: { flex: 1 },
  docText: { fontSize: 15, fontFamily: "Inter_400Regular", lineHeight: 24 },
});
