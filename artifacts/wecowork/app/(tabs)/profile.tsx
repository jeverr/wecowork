import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  Alert,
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
import { useAuth } from "@/context/AuthContext";
import { apiFetch, API_BASE } from "@/lib/api";
import { WecoButton } from "@/components/ui/WecoButton";

export default function ProfileScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;
  const { user, logout, updateUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [saving, setSaving] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const [showAddCompany, setShowAddCompany] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState("");
  const [newCompanyIndustry, setNewCompanyIndustry] = useState("");
  const [newCompanyDesc, setNewCompanyDesc] = useState("");

  const queryClient = useQueryClient();

  const createCompanyMutation = useMutation({
    mutationFn: (data: { name: string; industry?: string; description?: string }) =>
      fetch(`${API_BASE}/companies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      }).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      setShowAddCompany(false);
      setNewCompanyName("");
      setNewCompanyIndustry("");
      setNewCompanyDesc("");
    },
  });

  const { data: purchases = [], refetch: refetchPurchases } = useQuery({
    queryKey: ["purchases"],
    queryFn: () => apiFetch("/purchases"),
  });

  const initials = user?.name?.split(" ").map(n => n[0]).slice(0, 2).join("").toUpperCase() ?? "?";

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiFetch(`/users/${user?.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name, phone }),
      });
      updateUser({ name, phone });
      setEditing(false);
    } catch (e: any) {
      Alert.alert("Fejl", e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddCompany = () => {
    if (!newCompanyName.trim()) return;
    createCompanyMutation.mutate({
      name: newCompanyName.trim(),
      industry: newCompanyIndustry.trim() || undefined,
      description: newCompanyDesc.trim() || undefined,
    });
  };

  const totalSpent = purchases.reduce((sum: number, p: any) => sum + (p.totalAmount ?? 0), 0);
  const thisMonth = new Date().getMonth();
  const monthlySpent = purchases
    .filter((p: any) => new Date(p.createdAt).getMonth() === thisMonth)
    .reduce((sum: number, p: any) => sum + (p.totalAmount ?? 0), 0);

  const InfoRow = ({ icon, label, value }: { icon: any; label: string; value: string }) => (
    <View style={[styles.infoRow, { borderBottomColor: theme.borderLight }]}>
      <View style={[styles.infoIcon, { backgroundColor: theme.accentLight }]}>
        <Feather name={icon} size={16} color={theme.accent} />
      </View>
      <View style={styles.infoContent}>
        <Text style={[styles.infoLabel, { color: theme.textMuted }]}>{label}</Text>
        <Text style={[styles.infoValue, { color: theme.text }]}>{value || "–"}</Text>
      </View>
    </View>
  );

  const MenuRow = ({ icon, label, onPress, danger }: { icon: any; label: string; onPress: () => void; danger?: boolean }) => (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        { backgroundColor: theme.backgroundCard, borderColor: theme.border, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Feather name={icon} size={18} color={danger ? "#EF4444" : theme.textSecondary} />
      <Text style={[styles.menuLabel, { color: danger ? "#EF4444" : theme.text }]}>{label}</Text>
      {!danger && <Feather name="chevron-right" size={16} color={theme.textMuted} />}
    </Pressable>
  );

  return (
    <View style={[styles.outerContainer, { backgroundColor: theme.background }]}>
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={{ paddingBottom: bottomPad + 100 }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={false} onRefresh={refetchPurchases} tintColor={theme.accent} />}
    >
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: theme.primary }]}>
        <View style={styles.avatarLarge}>
          <Text style={styles.avatarLargeText}>{initials}</Text>
        </View>
        <Text style={styles.headerName}>{user?.name}</Text>
        <View style={[styles.roleBadge, { backgroundColor: user?.role === "admin" ? "#F59E0B20" : "rgba(255,255,255,0.15)" }]}>
          <Text style={[styles.roleText, { color: user?.role === "admin" ? "#F59E0B" : "rgba(255,255,255,0.9)" }]}>
            {user?.role === "admin" ? "Administrator" : "Lejer"}
          </Text>
        </View>
        {user?.backendId && (
          <Text style={styles.backendId}>ID: {user.backendId}</Text>
        )}
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        <View style={[styles.statBox, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
          <Text style={[styles.statNum, { color: theme.text }]}>{monthlySpent.toFixed(0)}</Text>
          <Text style={[styles.statLabel, { color: theme.textMuted }]}>kr. denne måned</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
          <Text style={[styles.statNum, { color: theme.text }]}>{purchases.length}</Text>
          <Text style={[styles.statLabel, { color: theme.textMuted }]}>køb i alt</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
          <Text style={[styles.statNum, { color: theme.text }]}>{totalSpent.toFixed(0)}</Text>
          <Text style={[styles.statLabel, { color: theme.textMuted }]}>kr. i alt</Text>
        </View>
      </View>

      <View style={styles.content}>
        {/* Profile info */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Profil</Text>
          <Pressable onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setEditing(!editing);
            if (!editing) {
              setName(user?.name ?? "");
              setPhone(user?.phone ?? "");
            }
          }}>
            <Feather name={editing ? "x" : "edit-2"} size={18} color={theme.accent} />
          </Pressable>
        </View>

        <View style={[styles.card, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
          {editing ? (
            <View style={styles.editForm}>
              <View style={styles.editField}>
                <Text style={[styles.editLabel, { color: theme.textMuted }]}>Navn</Text>
                <TextInput
                  style={[styles.editInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
                  value={name}
                  onChangeText={setName}
                />
              </View>
              <View style={styles.editField}>
                <Text style={[styles.editLabel, { color: theme.textMuted }]}>Telefon</Text>
                <TextInput
                  style={[styles.editInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                />
              </View>
              <View style={styles.editField}>
                <Text style={[styles.editLabel, { color: theme.textMuted }]}>Virksomhed</Text>
                <View style={[styles.editReadOnly, { borderColor: theme.border, backgroundColor: theme.borderLight }]}>
                  <Text style={[styles.editReadOnlyText, { color: theme.textSecondary }]}>
                    {user?.company || "–"}
                  </Text>
                  <Feather name="lock" size={13} color={theme.textMuted} />
                </View>
              </View>
              <WecoButton title="Gem ændringer" onPress={handleSave} loading={saving} fullWidth />
            </View>
          ) : (
            <>
              <InfoRow icon="user" label="Navn" value={user?.name ?? ""} />
              <InfoRow icon="mail" label="E-mail" value={user?.email ?? ""} />
              <InfoRow icon="phone" label="Telefon" value={user?.phone ?? ""} />
              <InfoRow icon="briefcase" label="Virksomhed" value={user?.company ?? ""} />
            </>
          )}
        </View>

        {/* Recent purchases */}
        {purchases.length > 0 && (
          <>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Seneste køb</Text>
            <View style={[styles.card, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
              {purchases.slice(0, 3).map((p: any) => (
                <View key={p.id} style={[styles.purchaseRow, { borderBottomColor: theme.borderLight }]}>
                  <View>
                    <Text style={[styles.purchaseItems, { color: theme.text }]}>
                      {p.items.map((i: any) => `${i.productName} x${i.quantity}`).join(", ")}
                    </Text>
                    <Text style={[styles.purchaseDate, { color: theme.textMuted }]}>
                      {new Date(p.createdAt).toLocaleDateString("da-DK")}
                    </Text>
                  </View>
                  <Text style={[styles.purchaseAmount, { color: theme.accent }]}>
                    {Number(p.totalAmount).toFixed(2)} kr.
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Menu */}
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Mere</Text>
        <View style={styles.menuList}>
          <MenuRow icon="building" label="Virksomheder" onPress={() => router.push("/companies")} />
          <MenuRow icon="plus-circle" label="Opret ny virksomhed" onPress={() => { setNewCompanyName(""); setNewCompanyIndustry(""); setNewCompanyDesc(""); setShowAddCompany(true); }} />
          <MenuRow icon="calendar" label="Mine bookinger" onPress={() => router.push("/(tabs)/booking")} />
          <MenuRow icon="file-text" label="Dokumenter" onPress={() => router.push("/documents")} />
        </View>

        <WecoButton
          title="Log ud"
          onPress={() => setConfirmLogout(true)}
          variant="ghost"
          fullWidth
          style={{ marginTop: 8 }}
          textStyle={{ color: "#EF4444" }}
        />

      </View>
    </ScrollView>

      {/* Logout confirmation modal */}
      <Modal
        visible={confirmLogout}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmLogout(false)}
      >
        <Pressable
          style={styles.logoutOverlay}
          onPress={() => setConfirmLogout(false)}
        >
          <Pressable
            style={[styles.logoutDialog, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}
            onPress={e => e.stopPropagation()}
          >
            <Text style={[styles.logoutTitle, { color: theme.text }]}>Log ud</Text>
            <Text style={[styles.logoutMsg, { color: theme.textSecondary }]}>
              Er du sikker på at du vil logge ud?
            </Text>
            <View style={styles.logoutActions}>
              <Pressable
                onPress={() => setConfirmLogout(false)}
                style={[styles.logoutCancelBtn, { borderColor: theme.border }]}
              >
                <Text style={[styles.logoutCancelText, { color: theme.textSecondary }]}>Annuller</Text>
              </Pressable>
              <Pressable
                onPress={logout}
                style={styles.logoutConfirmBtn}
              >
                <Text style={styles.logoutConfirmText}>Log ud</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      {/* Create company modal */}
      <Modal visible={showAddCompany} transparent animationType="slide" onRequestClose={() => setShowAddCompany(false)}>
        <Pressable style={styles.sheetOverlay} onPress={() => setShowAddCompany(false)}>
          <Pressable style={[styles.addCompanySheet, { backgroundColor: theme.backgroundCard }]} onPress={e => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Opret ny virksomhed</Text>
            <Text style={[styles.sheetSub, { color: theme.textSecondary }]}>
              Virksomheden vil blive synlig for alle i appen under Virksomheder.
            </Text>

            <View style={styles.addCompanyField}>
              <Text style={[styles.addCompanyLabel, { color: theme.textMuted }]}>Virksomhedsnavn *</Text>
              <View style={[styles.addCompanyInput, { backgroundColor: theme.background, borderColor: theme.border }]}>
                <Feather name="briefcase" size={16} color={theme.textMuted} />
                <TextInput
                  style={[styles.addCompanyTextInput, { color: theme.text }]}
                  placeholder="Fx Acme ApS"
                  placeholderTextColor={theme.textMuted}
                  value={newCompanyName}
                  onChangeText={setNewCompanyName}
                  autoCapitalize="words"
                  autoCorrect={false}
                />
              </View>
            </View>

            <View style={styles.addCompanyField}>
              <Text style={[styles.addCompanyLabel, { color: theme.textMuted }]}>Branche (valgfrit)</Text>
              <View style={[styles.addCompanyInput, { backgroundColor: theme.background, borderColor: theme.border }]}>
                <Feather name="tag" size={16} color={theme.textMuted} />
                <TextInput
                  style={[styles.addCompanyTextInput, { color: theme.text }]}
                  placeholder="Fx Software, Design, Jura..."
                  placeholderTextColor={theme.textMuted}
                  value={newCompanyIndustry}
                  onChangeText={setNewCompanyIndustry}
                  autoCapitalize="words"
                  autoCorrect={false}
                />
              </View>
            </View>

            <View style={styles.addCompanyField}>
              <Text style={[styles.addCompanyLabel, { color: theme.textMuted }]}>Beskrivelse (valgfrit)</Text>
              <View style={[styles.addCompanyTextArea, { backgroundColor: theme.background, borderColor: theme.border }]}>
                <TextInput
                  style={[styles.addCompanyTextInput, { color: theme.text }]}
                  placeholder="Fortæl kort om jeres virksomhed..."
                  placeholderTextColor={theme.textMuted}
                  value={newCompanyDesc}
                  onChangeText={setNewCompanyDesc}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  autoCorrect={false}
                />
              </View>
            </View>

            <WecoButton title="Opret virksomhed" onPress={handleAddCompany} loading={createCompanyMutation.isPending} fullWidth size="lg" style={{ marginTop: 4 }} />
            <WecoButton title="Annuller" onPress={() => setShowAddCompany(false)} variant="ghost" fullWidth style={{ marginTop: 4 }} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  outerContainer: { flex: 1 },
  container: { flex: 1 },
  header: {
    paddingHorizontal: 24,
    paddingBottom: 32,
    alignItems: "center",
    gap: 8,
  },
  avatarLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.4)",
  },
  avatarLargeText: { color: "#FFFFFF", fontSize: 30, fontFamily: "Inter_700Bold" },
  headerName: { color: "#FFFFFF", fontSize: 22, fontFamily: "Inter_700Bold" },
  roleBadge: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20 },
  roleText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  backendId: { fontSize: 12, color: "rgba(255,255,255,0.5)", fontFamily: "Inter_400Regular" },
  statsRow: { flexDirection: "row", gap: 10, paddingHorizontal: 20, marginTop: -18 },
  statBox: {
    flex: 1,
    borderRadius: 14,
    padding: 14,
    alignItems: "center",
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  statNum: { fontSize: 20, fontFamily: "Inter_700Bold" },
  statLabel: { fontSize: 11, fontFamily: "Inter_400Regular", textAlign: "center", marginTop: 2 },
  content: { paddingHorizontal: 20, paddingTop: 24, gap: 16 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },
  card: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderBottomWidth: 1,
  },
  infoIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  infoContent: { flex: 1 },
  infoLabel: { fontSize: 12, fontFamily: "Inter_400Regular" },
  infoValue: { fontSize: 15, fontFamily: "Inter_500Medium", marginTop: 1 },
  editForm: { padding: 16, gap: 12 },
  editField: { gap: 4 },
  editLabel: { fontSize: 12, fontFamily: "Inter_500Medium" },
  editInput: { borderRadius: 10, borderWidth: 1, padding: 12, fontSize: 15, fontFamily: "Inter_400Regular" },
  purchaseRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 14,
    borderBottomWidth: 1,
  },
  purchaseItems: { fontSize: 13, fontFamily: "Inter_500Medium", flex: 1, marginRight: 8 },
  purchaseDate: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  purchaseAmount: { fontSize: 14, fontFamily: "Inter_700Bold" },
  menuList: { gap: 8 },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  menuLabel: { flex: 1, fontSize: 15, fontFamily: "Inter_500Medium" },
  logoutOverlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.4)",
    paddingHorizontal: 32,
  },
  logoutDialog: {
    width: "100%",
    borderRadius: 18,
    borderWidth: 1,
    padding: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 10,
  },
  logoutTitle: { fontSize: 18, fontFamily: "Inter_700Bold", marginBottom: 8 },
  logoutMsg: { fontSize: 15, fontFamily: "Inter_400Regular", lineHeight: 22, marginBottom: 20 },
  logoutActions: { flexDirection: "row", gap: 10 },
  logoutCancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
  },
  logoutCancelText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  logoutConfirmBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: "#EF4444",
    alignItems: "center",
  },
  logoutConfirmText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#FFFFFF" },
  editReadOnly: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  editReadOnlyText: { fontSize: 15, fontFamily: "Inter_400Regular" },
  addCompanySheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingTop: 12,
    gap: 12,
  },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#D1D5DB", alignSelf: "center", marginBottom: 8 },
  sheetTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },
  sheetSub: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },
  addCompanyField: { gap: 6 },
  addCompanyLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  addCompanyInput: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  addCompanyTextInput: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular" },
  addCompanyTextArea: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    minHeight: 80,
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.5)",
  },
});
