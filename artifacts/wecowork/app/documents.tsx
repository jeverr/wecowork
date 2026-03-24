"use no memo";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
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

const CATEGORIES = ["Praktisk", "Regler", "Kontakt"];

const categoryIcons: Record<string, any> = {
  "Praktisk": "settings",
  "Regler": "shield",
  "Kontakt": "phone",
};

const categoryColors: Record<string, string> = {
  "Praktisk": "#4A90D9",
  "Regler": "#EF4444",
  "Kontakt": "#10B981",
};

export default function DocumentsScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const queryClient = useQueryClient();

  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editCategory, setEditCategory] = useState("");

  const { data: documents = [], isLoading, refetch } = useQuery({
    queryKey: ["documents"],
    queryFn: () => apiFetch("/documents"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, title, content, category }: { id: number; title: string; content: string; category: string }) =>
      apiFetch(`/documents/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ title, content, category }),
      }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      setSelectedDoc(updated);
      setEditing(false);
    },
  });

  const openDoc = (doc: any) => {
    setSelectedDoc(doc);
    setEditing(false);
  };

  const startEdit = () => {
    setEditTitle(selectedDoc.title);
    setEditContent(selectedDoc.content);
    setEditCategory(selectedDoc.category);
    setEditing(true);
  };

  const saveEdit = () => {
    if (!editTitle.trim() || !editContent.trim()) return;
    updateMutation.mutate({
      id: selectedDoc.id,
      title: editTitle.trim(),
      content: editContent.trim(),
      category: editCategory,
    });
  };

  const startEditImmediate = (doc: any) => {
    setSelectedDoc(doc);
    setEditTitle(doc.title);
    setEditContent(doc.content);
    setEditCategory(doc.category);
    setEditing(true);
  };

  const grouped: Record<string, any[]> = documents.reduce((acc: any, doc: any) => {
    if (!acc[doc.category]) acc[doc.category] = [];
    acc[doc.category].push(doc);
    return acc;
  }, {});

  const sections = Object.entries(grouped);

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
                onPress={() => openDoc(doc)}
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
                <View style={styles.docRight}>
                  {isAdmin && (
                    <Pressable
                      onPress={(e) => { e.stopPropagation(); openDoc(doc); startEditImmediate(doc); }}
                      style={[styles.editBtn, { backgroundColor: theme.backgroundSecondary }]}
                      hitSlop={8}
                    >
                      <Feather name="edit-2" size={14} color={theme.accent} />
                    </Pressable>
                  )}
                  <Feather name="chevron-right" size={18} color={theme.textMuted} />
                </View>
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>

      {/* Document viewer / editor */}
      <Modal
        visible={!!selectedDoc}
        transparent
        animationType="slide"
        onRequestClose={() => { setSelectedDoc(null); setEditing(false); }}
      >
        <View style={styles.docOverlay}>
          <View style={[styles.docSheet, { backgroundColor: theme.backgroundCard }]}>
            {/* Modal header */}
            <View style={[styles.docHeader, { borderBottomColor: theme.border }]}>
              {editing ? (
                <TextInput
                  style={[styles.titleInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundSecondary }]}
                  value={editTitle}
                  onChangeText={setEditTitle}
                  placeholder="Titel"
                  placeholderTextColor={theme.textMuted}
                />
              ) : (
                <Text style={[styles.docHeaderTitle, { color: theme.text }]}>{selectedDoc?.title}</Text>
              )}
              <View style={styles.headerActions}>
                {isAdmin && !editing && (
                  <Pressable onPress={startEdit} style={[styles.iconBtn, { backgroundColor: theme.accent + "15" }]}>
                    <Feather name="edit-2" size={18} color={theme.accent} />
                  </Pressable>
                )}
                <Pressable onPress={() => { setSelectedDoc(null); setEditing(false); }} style={styles.closeBtn}>
                  <Feather name="x" size={22} color={theme.text} />
                </Pressable>
              </View>
            </View>

            {/* Category picker (edit mode) */}
            {editing && (
              <View style={[styles.catPicker, { borderBottomColor: theme.border }]}>
                <Text style={[styles.catLabel, { color: theme.textMuted }]}>Kategori</Text>
                <View style={styles.catOptions}>
                  {CATEGORIES.map(cat => (
                    <Pressable
                      key={cat}
                      onPress={() => setEditCategory(cat)}
                      style={[
                        styles.catChip,
                        {
                          backgroundColor: editCategory === cat ? (categoryColors[cat] ?? theme.accent) : theme.backgroundSecondary,
                          borderColor: editCategory === cat ? (categoryColors[cat] ?? theme.accent) : theme.border,
                        },
                      ]}
                    >
                      <Text style={[styles.catChipText, { color: editCategory === cat ? "#fff" : theme.textSecondary }]}>
                        {cat}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {/* Content */}
            {editing ? (
              <TextInput
                style={[styles.contentInput, { color: theme.text, backgroundColor: theme.backgroundSecondary }]}
                value={editContent}
                onChangeText={setEditContent}
                multiline
                placeholder="Indhold..."
                placeholderTextColor={theme.textMuted}
                textAlignVertical="top"
              />
            ) : (
              <ScrollView
                style={styles.docContent}
                contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 20 }}
                showsVerticalScrollIndicator={false}
              >
                <Text style={[styles.docText, { color: theme.textSecondary }]}>
                  {selectedDoc?.content}
                </Text>
              </ScrollView>
            )}

            {/* Edit actions */}
            {editing && (
              <View style={[styles.editActions, { borderTopColor: theme.border, paddingBottom: bottomPad + 16 }]}>
                <WecoButton
                  title="Annuller"
                  variant="ghost"
                  onPress={() => setEditing(false)}
                  style={{ flex: 1 }}
                />
                <WecoButton
                  title={updateMutation.isPending ? "Gemmer..." : "Gem ændringer"}
                  onPress={saveEdit}
                  disabled={updateMutation.isPending || !editTitle.trim() || !editContent.trim()}
                  style={{ flex: 1 }}
                />
              </View>
            )}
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
  docRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  editBtn: { width: 30, height: 30, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  docOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  docSheet: {
    height: "90%",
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
    gap: 10,
  },
  docHeaderTitle: { fontSize: 19, fontFamily: "Inter_700Bold", flex: 1 },
  titleInput: {
    flex: 1,
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    height: 44,
  },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  iconBtn: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  closeBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  catPicker: { paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, gap: 8 },
  catLabel: { fontSize: 12, fontFamily: "Inter_500Medium" },
  catOptions: { flexDirection: "row", gap: 8 },
  catChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1 },
  catChipText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  docContent: { flex: 1 },
  docText: { fontSize: 15, fontFamily: "Inter_400Regular", lineHeight: 24 },
  contentInput: {
    flex: 1,
    margin: 16,
    padding: 14,
    borderRadius: 14,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    lineHeight: 22,
  },
  editActions: {
    flexDirection: "row",
    gap: 10,
    padding: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
});
