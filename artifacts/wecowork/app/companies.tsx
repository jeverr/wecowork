"use no memo";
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
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { WecoButton } from "@/components/ui/WecoButton";

export default function CompaniesScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedCompany, setSelectedCompany] = useState<any | null>(null);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editIndustry, setEditIndustry] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editWebsite, setEditWebsite] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const { data: companies = [], isLoading, refetch } = useQuery({
    queryKey: ["companies"],
    queryFn: () => apiFetch("/companies"),
  });

  const { data: members = [], isLoading: membersLoading } = useQuery({
    queryKey: ["company-members", selectedCompany?.id],
    queryFn: () => apiFetch(`/companies/${selectedCompany!.id}/members`),
    enabled: !!selectedCompany,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, ...data }: { id: number; name: string; industry?: string; description?: string; website?: string }) =>
      apiFetch(`/companies/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    onSuccess: (updated: any) => {
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      setSelectedCompany(updated);
      setEditing(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/companies/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      setSelectedCompany(null);
      setEditing(false);
      setShowDeleteConfirm(false);
    },
  });

  const handleEdit = () => {
    setEditName(selectedCompany.name ?? "");
    setEditIndustry(selectedCompany.industry ?? "");
    setEditDesc(selectedCompany.description ?? "");
    setEditWebsite(selectedCompany.website ?? "");
    setShowDeleteConfirm(false);
    setEditing(true);
  };

  const handleSave = () => {
    if (!editName.trim() || !selectedCompany) return;
    updateMutation.mutate({
      id: selectedCompany.id,
      name: editName.trim(),
      industry: editIndustry.trim() || undefined,
      description: editDesc.trim() || undefined,
      website: editWebsite.trim() || undefined,
    });
  };

  const industryColors: Record<string, string> = {
    "Design & Marketing": "#8B5CF6",
    "Software": "#4A90D9",
    "Bæredygtighed": "#10B981",
    "Medier": "#F59E0B",
    "Jura": "#1A2744",
  };

  const getInitials = (name: string) =>
    name.split(" ").map((n: string) => n[0]).slice(0, 2).join("").toUpperCase();

  const canEdit = (company: any) =>
    user && (user.id === company.createdByUserId || user.role === "admin");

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
              onPress={() => { setSelectedCompany(item); setEditing(false); }}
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

      {/* Company detail / edit modal */}
      <Modal
        visible={!!selectedCompany}
        transparent
        animationType="slide"
        onRequestClose={() => { setSelectedCompany(null); setEditing(false); }}
      >
        <Pressable style={styles.modalOverlay} onPress={() => { setSelectedCompany(null); setEditing(false); }}>
          <Pressable style={[styles.modalSheet, { backgroundColor: theme.backgroundCard }]} onPress={e => e.stopPropagation()}>
            {selectedCompany && (() => {
              const color = industryColors[selectedCompany.industry] ?? theme.accent;
              const initials = getInitials(selectedCompany.name);
              return (
                <>
                  <View style={styles.handle} />

                  {editing ? (
                    /* ── EDIT VIEW ── */
                    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: bottomPad + 24 }}>
                      <Text style={[styles.editTitle, { color: theme.text }]}>Rediger virksomhed</Text>

                      <View style={styles.fieldGroup}>
                        <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Virksomhedsnavn *</Text>
                        <View style={[styles.fieldInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
                          <Feather name="briefcase" size={16} color={theme.textMuted} />
                          <TextInput
                            style={[styles.fieldText, { color: theme.text }]}
                            value={editName}
                            onChangeText={setEditName}
                            placeholder="Fx Acme ApS"
                            placeholderTextColor={theme.textMuted}
                            autoCapitalize="words"
                            autoCorrect={false}
                          />
                        </View>
                      </View>

                      <View style={styles.fieldGroup}>
                        <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Branche (valgfrit)</Text>
                        <View style={[styles.fieldInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
                          <Feather name="tag" size={16} color={theme.textMuted} />
                          <TextInput
                            style={[styles.fieldText, { color: theme.text }]}
                            value={editIndustry}
                            onChangeText={setEditIndustry}
                            placeholder="Fx Software, Design, Jura..."
                            placeholderTextColor={theme.textMuted}
                            autoCapitalize="words"
                            autoCorrect={false}
                          />
                        </View>
                      </View>

                      <View style={styles.fieldGroup}>
                        <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Beskrivelse (valgfrit)</Text>
                        <View style={[styles.fieldTextArea, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
                          <TextInput
                            style={[styles.fieldText, { color: theme.text }]}
                            value={editDesc}
                            onChangeText={setEditDesc}
                            placeholder="Fortæl kort om jeres virksomhed..."
                            placeholderTextColor={theme.textMuted}
                            multiline
                            numberOfLines={3}
                            textAlignVertical="top"
                            autoCorrect={false}
                          />
                        </View>
                      </View>

                      <View style={styles.fieldGroup}>
                        <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>Hjemmeside (valgfrit)</Text>
                        <View style={[styles.fieldInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
                          <Feather name="globe" size={16} color={theme.textMuted} />
                          <TextInput
                            style={[styles.fieldText, { color: theme.text }]}
                            value={editWebsite}
                            onChangeText={setEditWebsite}
                            placeholder="https://www.eksempel.dk"
                            placeholderTextColor={theme.textMuted}
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="url"
                          />
                        </View>
                      </View>

                      <WecoButton
                        title="Gem ændringer"
                        onPress={handleSave}
                        loading={updateMutation.isPending}
                        fullWidth
                        size="lg"
                        style={{ marginTop: 8 }}
                      />
                      <WecoButton
                        title="Annuller"
                        onPress={() => { setEditing(false); setShowDeleteConfirm(false); }}
                        variant="ghost"
                        fullWidth
                        style={{ marginTop: 4 }}
                      />

                      {/* Slet-sektion */}
                      {!showDeleteConfirm ? (
                        <Pressable
                          onPress={() => setShowDeleteConfirm(true)}
                          style={[styles.deleteRow, { borderColor: "#FCA5A5" }]}
                        >
                          <Feather name="trash-2" size={16} color="#EF4444" />
                          <Text style={styles.deleteRowText}>Slet virksomhed</Text>
                        </Pressable>
                      ) : (
                        <View style={[styles.confirmBox, { backgroundColor: "#FEF2F2", borderColor: "#FCA5A5" }]}>
                          <Text style={styles.confirmText}>Er du sikker? Dette kan ikke fortrydes.</Text>
                          <View style={styles.confirmBtns}>
                            <WecoButton
                              title="Ja, slet"
                              onPress={() => selectedCompany && deleteMutation.mutate(selectedCompany.id)}
                              loading={deleteMutation.isPending}
                              variant="danger"
                              size="sm"
                              style={{ flex: 1 }}
                            />
                            <WecoButton
                              title="Fortryd"
                              onPress={() => setShowDeleteConfirm(false)}
                              variant="ghost"
                              size="sm"
                              style={{ flex: 1 }}
                            />
                          </View>
                        </View>
                      )}
                    </ScrollView>
                  ) : (
                    /* ── DETAIL VIEW ── */
                    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: bottomPad + 24 }}>
                      {/* Logo + navn + edit knap */}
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
                        {canEdit(selectedCompany) && (
                          <Pressable
                            onPress={handleEdit}
                            style={[styles.editBtn, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
                          >
                            <Feather name="edit-2" size={16} color={theme.accent} />
                            <Text style={[styles.editBtnText, { color: theme.accent }]}>Rediger</Text>
                          </Pressable>
                        )}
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

                      {/* Medlemmer */}
                      <View style={styles.section}>
                        <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
                          Medlemmer {members.length > 0 ? `(${members.length})` : ""}
                        </Text>
                        {membersLoading ? (
                          <Text style={[styles.membersEmpty, { color: theme.textMuted }]}>Henter...</Text>
                        ) : members.length === 0 ? (
                          <Text style={[styles.membersEmpty, { color: theme.textMuted }]}>Ingen registrerede medlemmer</Text>
                        ) : (
                          <View style={styles.membersList}>
                            {(members as any[]).map((m: any) => (
                              <View key={m.id} style={[styles.memberCard, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
                                <View style={[styles.memberAvatar, { backgroundColor: color + "20" }]}>
                                  <Text style={[styles.memberAvatarText, { color }]}>
                                    {m.name.split(" ").map((n: string) => n[0]).slice(0, 2).join("").toUpperCase()}
                                  </Text>
                                </View>
                                <View style={{ flex: 1, gap: 3 }}>
                                  <Text style={[styles.memberName, { color: theme.text }]}>{m.name}</Text>
                                  <Pressable onPress={() => Linking.openURL(`mailto:${m.email}`)}>
                                    <Text style={[styles.memberContact, { color: theme.accent }]}>{m.email}</Text>
                                  </Pressable>
                                  {m.phone && (
                                    <Pressable onPress={() => Linking.openURL(`tel:${m.phone}`)}>
                                      <Text style={[styles.memberContact, { color: theme.textSecondary }]}>{m.phone}</Text>
                                    </Pressable>
                                  )}
                                </View>
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    </ScrollView>
                  )}

                  {!editing && (
                    <Pressable
                      onPress={() => { setSelectedCompany(null); setEditing(false); }}
                      style={[styles.closeBtn, { borderColor: theme.border }]}
                    >
                      <Text style={[styles.closeBtnText, { color: theme.textSecondary }]}>Luk</Text>
                    </Pressable>
                  )}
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
  editBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    alignSelf: "flex-start",
  },
  editBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  section: { marginBottom: 20 },
  sectionLabel: { fontSize: 12, fontFamily: "Inter_500Medium", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 },
  sectionText: { fontSize: 15, fontFamily: "Inter_400Regular", lineHeight: 23 },
  metaBox: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 12, marginBottom: 16 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  metaRowText: { fontSize: 14, fontFamily: "Inter_400Regular", flex: 1 },
  closeBtn: { borderWidth: 1, borderRadius: 14, paddingVertical: 14, alignItems: "center", marginBottom: 8 },
  closeBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  editTitle: { fontSize: 20, fontFamily: "Inter_700Bold", marginBottom: 20 },
  fieldGroup: { marginBottom: 16 },
  fieldLabel: { fontSize: 12, fontFamily: "Inter_500Medium", marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.4 },
  fieldInput: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 48,
  },
  fieldTextArea: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    minHeight: 80,
  },
  fieldText: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular" },
  deleteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 20,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: "center",
  },
  deleteRowText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#EF4444" },
  confirmBox: {
    marginTop: 20,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  confirmText: { fontSize: 14, fontFamily: "Inter_500Medium", color: "#B91C1C", textAlign: "center" },
  confirmBtns: { flexDirection: "row", gap: 8 },
  membersEmpty: { fontSize: 14, fontFamily: "Inter_400Regular", fontStyle: "italic" },
  membersList: { gap: 10 },
  memberCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  memberAvatar: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  memberAvatarText: { fontSize: 15, fontFamily: "Inter_700Bold" },
  memberName: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  memberContact: { fontSize: 13, fontFamily: "Inter_400Regular" },
});
