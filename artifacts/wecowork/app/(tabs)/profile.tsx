import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useState, useMemo } from "react";
import {
  Alert,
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
import { useAuth } from "@/context/AuthContext";
import { apiFetch, API_BASE } from "@/lib/api";
import { WecoButton } from "@/components/ui/WecoButton";

interface Company {
  id: number;
  name: string;
  industry?: string;
}

function parseCompanies(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as string[];
    return [raw];
  } catch {
    return raw ? [raw] : [];
  }
}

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

  // Multi-select company picker
  const [selectedCompanies, setSelectedCompanies] = useState<string[]>(() => parseCompanies(user?.company));
  const [showCompanyPicker, setShowCompanyPicker] = useState(false);
  const [companySearch, setCompanySearch] = useState("");

  // Create new company from profile
  const [showAddCompany, setShowAddCompany] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState("");
  const [newCompanyIndustry, setNewCompanyIndustry] = useState("");
  const [newCompanyDesc, setNewCompanyDesc] = useState("");
  const [newCompanyWebsite, setNewCompanyWebsite] = useState("");

  const queryClient = useQueryClient();

  const { data: allCompanies = [] } = useQuery<Company[]>({
    queryKey: ["companies"],
    queryFn: () => apiFetch("/companies"),
  });

  const filteredCompanies = useMemo(() =>
    allCompanies.filter(c => c.name.toLowerCase().includes(companySearch.toLowerCase())),
    [allCompanies, companySearch]
  );

  const createCompanyMutation = useMutation({
    mutationFn: (data: { name: string; industry?: string; description?: string; website?: string }) =>
      apiFetch("/companies", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    onSuccess: (company: Company) => {
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      setSelectedCompanies(prev => prev.includes(company.name) ? prev : [...prev, company.name]);
      setShowAddCompany(false);
      setShowCompanyPicker(false);
      setNewCompanyName("");
      setNewCompanyIndustry("");
      setNewCompanyDesc("");
      setNewCompanyWebsite("");
    },
  });

  const { data: invoices = [], refetch: refetchInvoices } = useQuery<any[]>({
    queryKey: ["invoices"],
    queryFn: () => apiFetch("/invoices"),
    enabled: user?.role !== "admin",
  });

  interface WalkinSession { id: number; roomId: number; userId: number; roomName: string; startedAt: string; endedAt: string | null; }
  const { data: walkinSessions = [] } = useQuery<WalkinSession[]>({
    queryKey: ["walkin"],
    queryFn: () => apiFetch("/walkin"),
    refetchInterval: 30000,
  });
  const myActiveWalkin = walkinSessions.find(ws => ws.userId === user?.id && ws.endedAt === null) ?? null;
  const endWalkinMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/walkin/${id}`, { method: "DELETE" }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["walkin"] }); },
  });

  const initials = user?.name?.split(" ").map(n => n[0]).slice(0, 2).join("").toUpperCase() ?? "?";

  const handleSave = async () => {
    setSaving(true);
    try {
      const companyValue = selectedCompanies.length > 0 ? JSON.stringify(selectedCompanies) : "";
      await apiFetch(`/users/${user?.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name, phone, company: companyValue }),
      });
      updateUser({ name, phone, company: companyValue });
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
      website: newCompanyWebsite.trim() || undefined,
    });
  };

  const toggleCompany = (name: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedCompanies(prev =>
      prev.includes(name) ? prev.filter(c => c !== name) : [...prev, name]
    );
  };

  const companyDisplayValue = parseCompanies(user?.company).join(", ") || "–";

  const trustbarUnpaid = invoices.filter((inv: any) => inv.type === "trustbar" && inv.status === "pending").length;
  const trustbarPaid = invoices.filter((inv: any) => inv.type === "trustbar" && inv.status === "approved").length;
  const podcastUnpaid = invoices.filter((inv: any) => inv.type === "booking" && inv.status === "unpaid").length;
  const podcastPaid = invoices.filter((inv: any) => inv.type === "booking" && inv.status === "paid").length;
  const totalSpent = invoices.reduce((sum: number, inv: any) => sum + (inv.amount ?? 0), 0);
  const thisMonth = new Date().getMonth();
  const monthlySpent = invoices
    .filter((inv: any) => new Date(inv.date).getMonth() === thisMonth)
    .reduce((sum: number, inv: any) => sum + (inv.amount ?? 0), 0);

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
        { backgroundColor: theme.backgroundCard, borderColor: colorScheme === "dark" ? "#424A57" : "#D1D5DB", opacity: pressed ? 0.8 : 1 },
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
      refreshControl={<RefreshControl refreshing={false} onRefresh={refetchInvoices} tintColor={theme.accent} />}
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
          <Text style={[styles.statNum, { color: theme.text }]}>{invoices.length}</Text>
          <Text style={[styles.statLabel, { color: theme.textMuted }]}>regninger</Text>
        </View>
        <View style={[styles.statBox, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
          <Text style={[styles.statNum, { color: theme.text }]}>{totalSpent.toFixed(0)}</Text>
          <Text style={[styles.statLabel, { color: theme.textMuted }]}>kr. i alt</Text>
        </View>
      </View>

      <View style={styles.content}>
        {/* Active drop-in card */}
        {myActiveWalkin !== null && (
          <View style={{
            backgroundColor: "#ECFDF5",
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "#A7F3D0",
            padding: 16,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            marginBottom: 16,
          }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#10B981" }} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#065F46" }}>
                Drop-in aktiv · {myActiveWalkin.roomName}
              </Text>
              <Text style={{ fontSize: 12, fontFamily: "Inter_400Regular", color: "#059669" }}>
                {`Startet kl. ${new Date(myActiveWalkin.startedAt).getHours().toString().padStart(2, "0")}:${new Date(myActiveWalkin.startedAt).getMinutes().toString().padStart(2, "0")}`}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                endWalkinMutation.mutate(myActiveWalkin.id);
              }}
              disabled={endWalkinMutation.isPending}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                backgroundColor: "#10B981",
                borderRadius: 20,
              }}
            >
              <Text style={{ fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#FFFFFF" }}>
                {endWalkinMutation.isPending ? "..." : "Afslut"}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Profile info */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Profil</Text>
          <Pressable onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setEditing(!editing);
            if (!editing) {
              setName(user?.name ?? "");
              setPhone(user?.phone ?? "");
              setSelectedCompanies(parseCompanies(user?.company));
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
                <Text style={[styles.editLabel, { color: theme.textMuted }]}>Virksomheder</Text>
                <Pressable
                  onPress={() => { setCompanySearch(""); setShowCompanyPicker(true); }}
                  style={[styles.companyPickerBtn, { borderColor: theme.border, backgroundColor: theme.background }]}
                >
                  <Feather name="briefcase" size={15} color={theme.textMuted} />
                  <Text style={[styles.companyPickerText, { color: selectedCompanies.length > 0 ? theme.text : theme.textMuted }]} numberOfLines={1}>
                    {selectedCompanies.length > 0 ? selectedCompanies.join(", ") : "Vælg virksomheder..."}
                  </Text>
                  {selectedCompanies.length > 0 && (
                    <View style={[styles.companyCountBadge, { backgroundColor: theme.accentLight }]}>
                      <Text style={[styles.companyCountText, { color: theme.accent }]}>{selectedCompanies.length}</Text>
                    </View>
                  )}
                  <Feather name="chevron-down" size={15} color={theme.textMuted} />
                </Pressable>
              </View>
              <WecoButton title="Gem ændringer" onPress={handleSave} loading={saving} fullWidth />
            </View>
          ) : (
            <>
              <InfoRow icon="user" label="Navn" value={user?.name ?? ""} />
              <InfoRow icon="mail" label="E-mail" value={user?.email ?? ""} />
              <InfoRow icon="phone" label="Telefon" value={user?.phone ?? ""} />
              <InfoRow icon="briefcase" label="Virksomhed" value={companyDisplayValue} />
            </>
          )}
        </View>

        {/* Regninger */}
        {user?.role !== "admin" && (
          <>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Regninger</Text>
            <View style={[styles.card, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
              <Pressable
                onPress={() => router.push({ pathname: "/regninger", params: { tab: "trustbar" } })}
                style={({ pressed }) => [styles.invoiceCategoryRow, { borderBottomWidth: 1, borderBottomColor: theme.borderLight }, pressed && { opacity: 0.7 }]}
              >
                <Feather name="shopping-bag" size={16} color={theme.textMuted} style={{ marginRight: 8 }} />
                <Text style={[styles.invoiceCategoryName, { color: theme.text }]}>Trustbar</Text>
                <View style={styles.invoicePills}>
                  {trustbarUnpaid > 0 && (
                    <View style={[styles.invoicePill, { backgroundColor: "#FEF2F2" }]}>
                      <Text style={[styles.invoicePillText, { color: "#EF4444" }]}>{trustbarUnpaid} ubetalt</Text>
                    </View>
                  )}
                  {trustbarPaid > 0 && (
                    <View style={[styles.invoicePill, { backgroundColor: "#ECFDF5" }]}>
                      <Text style={[styles.invoicePillText, { color: "#10B981" }]}>{trustbarPaid} betalt</Text>
                    </View>
                  )}
                  {trustbarUnpaid === 0 && trustbarPaid === 0 && (
                    <Text style={[styles.invoicePillText, { color: theme.textMuted }]}>Ingen</Text>
                  )}
                  <Feather name="chevron-right" size={14} color={theme.textMuted} />
                </View>
              </Pressable>
              <Pressable
                onPress={() => router.push({ pathname: "/regninger", params: { tab: "podcast" } })}
                style={({ pressed }) => [styles.invoiceCategoryRow, pressed && { opacity: 0.7 }]}
              >
                <Feather name="mic" size={16} color={theme.textMuted} style={{ marginRight: 8 }} />
                <Text style={[styles.invoiceCategoryName, { color: theme.text }]}>Podcast</Text>
                <View style={styles.invoicePills}>
                  {podcastUnpaid > 0 && (
                    <View style={[styles.invoicePill, { backgroundColor: "#FEF2F2" }]}>
                      <Text style={[styles.invoicePillText, { color: "#EF4444" }]}>{podcastUnpaid} ubetalt</Text>
                    </View>
                  )}
                  {podcastPaid > 0 && (
                    <View style={[styles.invoicePill, { backgroundColor: "#ECFDF5" }]}>
                      <Text style={[styles.invoicePillText, { color: "#10B981" }]}>{podcastPaid} betalt</Text>
                    </View>
                  )}
                  {podcastUnpaid === 0 && podcastPaid === 0 && (
                    <Text style={[styles.invoicePillText, { color: theme.textMuted }]}>Ingen</Text>
                  )}
                  <Feather name="chevron-right" size={14} color={theme.textMuted} />
                </View>
              </Pressable>
              <Pressable
                onPress={() => router.push("/regninger")}
                style={({ pressed }) => [styles.seeAllRow, { borderTopColor: theme.borderLight }, pressed && { opacity: 0.7 }]}
              >
                <Text style={[styles.seeAllRowText, { color: theme.accent }]}>Se alle regninger</Text>
                <Feather name="chevron-right" size={15} color={theme.accent} />
              </Pressable>
            </View>
          </>
        )}

        {/* Menu */}
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Mere</Text>
        <View style={styles.menuList}>
          <MenuRow icon="users" label="Personer" onPress={() => router.push("/persons")} />
          <MenuRow icon="building" label="Virksomheder" onPress={() => router.push("/companies")} />
          {user?.role !== "admin" && <MenuRow icon="calendar" label="Mine bookinger" onPress={() => router.push("/(tabs)/booking")} />}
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
      <Modal visible={confirmLogout} transparent animationType="fade" onRequestClose={() => setConfirmLogout(false)}>
        <Pressable style={styles.logoutOverlay} onPress={() => setConfirmLogout(false)}>
          <Pressable style={[styles.logoutDialog, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]} onPress={e => e.stopPropagation()}>
            <Text style={[styles.logoutTitle, { color: theme.text }]}>Log ud</Text>
            <Text style={[styles.logoutMsg, { color: theme.textSecondary }]}>Er du sikker på at du vil logge ud?</Text>
            <View style={styles.logoutActions}>
              <Pressable onPress={() => setConfirmLogout(false)} style={[styles.logoutCancelBtn, { borderColor: theme.border }]}>
                <Text style={[styles.logoutCancelText, { color: theme.textSecondary }]}>Annuller</Text>
              </Pressable>
              <Pressable onPress={logout} style={styles.logoutConfirmBtn}>
                <Text style={styles.logoutConfirmText}>Log ud</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>


      {/* Company multi-select picker modal */}
      <Modal visible={showCompanyPicker} transparent animationType="slide" onRequestClose={() => setShowCompanyPicker(false)}>
        <Pressable style={styles.sheetOverlay} onPress={() => setShowCompanyPicker(false)}>
          <Pressable style={[styles.pickerSheet, { backgroundColor: theme.backgroundCard }]} onPress={e => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Vælg virksomheder</Text>
            <Text style={[styles.sheetSub, { color: theme.textSecondary }]}>
              Du kan vælge en eller flere virksomheder.
            </Text>

            {/* Search */}
            <View style={[styles.searchBox, { backgroundColor: theme.background, borderColor: theme.border }]}>
              <Feather name="search" size={16} color={theme.textMuted} />
              <TextInput
                style={[styles.searchInput, { color: theme.text }]}
                placeholder="Søg virksomhed..."
                placeholderTextColor={theme.textMuted}
                value={companySearch}
                onChangeText={setCompanySearch}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {companySearch.length > 0 && (
                <Pressable onPress={() => setCompanySearch("")}>
                  <Feather name="x" size={16} color={theme.textMuted} />
                </Pressable>
              )}
            </View>

            {/* Company list */}
            <FlatList
              data={filteredCompanies}
              keyExtractor={c => String(c.id)}
              style={styles.pickerList}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={() => (
                <Text style={[styles.emptyListText, { color: theme.textMuted }]}>
                  {companySearch ? `Ingen resultater for "${companySearch}"` : "Ingen virksomheder endnu"}
                </Text>
              )}
              renderItem={({ item }) => {
                const isSelected = selectedCompanies.includes(item.name);
                return (
                  <Pressable
                    onPress={() => toggleCompany(item.name)}
                    style={({ pressed }) => [
                      styles.pickerRow,
                      { borderBottomColor: theme.borderLight, backgroundColor: pressed ? theme.borderLight : "transparent" },
                    ]}
                  >
                    <View style={[styles.pickerRowIcon, { backgroundColor: isSelected ? theme.accentLight : theme.borderLight }]}>
                      <Text style={[styles.pickerRowInitial, { color: isSelected ? theme.accent : theme.textMuted }]}>
                        {item.name[0].toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.pickerRowInfo}>
                      <Text style={[styles.pickerRowName, { color: theme.text }]}>{item.name}</Text>
                      {item.industry && (
                        <Text style={[styles.pickerRowSub, { color: theme.textMuted }]}>{item.industry}</Text>
                      )}
                    </View>
                    <View style={[
                      styles.checkbox,
                      {
                        backgroundColor: isSelected ? theme.accent : "transparent",
                        borderColor: isSelected ? theme.accent : theme.border,
                      }
                    ]}>
                      {isSelected && <Feather name="check" size={12} color="#FFFFFF" />}
                    </View>
                  </Pressable>
                );
              }}
            />

            {/* Add new company */}
            <Pressable
              onPress={() => setShowAddCompany(true)}
              style={[styles.addCompanyRowBtn, { backgroundColor: theme.accentLight }]}
            >
              <Feather name="plus" size={18} color={theme.accent} />
              <Text style={[styles.addCompanyRowText, { color: theme.accent }]}>Opret ny virksomhed</Text>
            </Pressable>

            {/* Done button */}
            <WecoButton
              title={selectedCompanies.length > 0 ? `Vælg (${selectedCompanies.length})` : "Færdig"}
              onPress={() => setShowCompanyPicker(false)}
              fullWidth
              size="lg"
              style={{ marginTop: 8 }}
            />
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

            <View style={styles.addCompanyField}>
              <Text style={[styles.addCompanyLabel, { color: theme.textMuted }]}>Hjemmeside (valgfrit)</Text>
              <View style={[styles.addCompanyInput, { backgroundColor: theme.background, borderColor: theme.border }]}>
                <Feather name="globe" size={16} color={theme.textMuted} />
                <TextInput
                  style={[styles.addCompanyTextInput, { color: theme.text }]}
                  placeholder="https://www.eksempel.dk"
                  placeholderTextColor={theme.textMuted}
                  value={newCompanyWebsite}
                  onChangeText={setNewCompanyWebsite}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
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
  header: { paddingHorizontal: 24, paddingBottom: 32, alignItems: "center", gap: 8 },
  avatarLarge: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center",
    marginBottom: 4, borderWidth: 3, borderColor: "rgba(255,255,255,0.4)",
  },
  avatarLargeText: { color: "#FFFFFF", fontSize: 30, fontFamily: "Inter_700Bold" },
  headerName: { color: "#FFFFFF", fontSize: 22, fontFamily: "Inter_700Bold" },
  roleBadge: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 20 },
  roleText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  backendId: { fontSize: 12, color: "rgba(255,255,255,0.5)", fontFamily: "Inter_400Regular" },
  statsRow: { flexDirection: "row", gap: 10, paddingHorizontal: 20, marginTop: -18 },
  statBox: {
    flex: 1, borderRadius: 14, padding: 14, alignItems: "center", borderWidth: 1,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 3,
  },
  statNum: { fontSize: 20, fontFamily: "Inter_700Bold" },
  statLabel: { fontSize: 11, fontFamily: "Inter_400Regular", textAlign: "center", marginTop: 2 },
  content: { paddingHorizontal: 20, paddingTop: 24, gap: 16 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },
  card: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  infoRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderBottomWidth: 1 },
  infoIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  infoContent: { flex: 1 },
  infoLabel: { fontSize: 12, fontFamily: "Inter_400Regular" },
  infoValue: { fontSize: 15, fontFamily: "Inter_500Medium", marginTop: 1 },
  editForm: { padding: 16, gap: 12 },
  editField: { gap: 4 },
  editLabel: { fontSize: 12, fontFamily: "Inter_500Medium" },
  editInput: { borderRadius: 10, borderWidth: 1, padding: 12, fontSize: 15, fontFamily: "Inter_400Regular" },
  companyPickerBtn: {
    flexDirection: "row", alignItems: "center", gap: 8,
    borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 12,
  },
  companyPickerText: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular" },
  companyCountBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12 },
  companyCountText: { fontSize: 12, fontFamily: "Inter_700Bold" },
  purchaseRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 14, borderBottomWidth: 1 },
  purchaseItems: { fontSize: 13, fontFamily: "Inter_500Medium", flex: 1, marginRight: 8 },
  purchaseDate: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  purchaseAmount: { fontSize: 14, fontFamily: "Inter_700Bold" },
  menuList: { gap: 8 },
  menuRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 14, borderWidth: 1 },
  menuLabel: { flex: 1, fontSize: 15, fontFamily: "Inter_500Medium" },
  logoutOverlay: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(0,0,0,0.4)", paddingHorizontal: 32 },
  logoutDialog: { width: "100%", borderRadius: 18, borderWidth: 1, padding: 24, shadowColor: "#000", shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.18, shadowRadius: 24, elevation: 10 },
  logoutTitle: { fontSize: 18, fontFamily: "Inter_700Bold", marginBottom: 8 },
  logoutMsg: { fontSize: 15, fontFamily: "Inter_400Regular", lineHeight: 22, marginBottom: 20 },
  logoutActions: { flexDirection: "row", gap: 10 },
  logoutCancelBtn: { flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1, alignItems: "center" },
  logoutCancelText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  logoutConfirmBtn: { flex: 1, paddingVertical: 13, borderRadius: 12, backgroundColor: "#EF4444", alignItems: "center" },
  logoutConfirmText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#FFFFFF" },
  sheetOverlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" },
  payHistSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingTop: 12, height: "80%", flex: 0 },
  pickerSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingTop: 12, maxHeight: "85%" },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#D1D5DB", alignSelf: "center", marginBottom: 16 },
  sheetTitle: { fontSize: 20, fontFamily: "Inter_700Bold", marginBottom: 4 },
  sheetSub: { fontSize: 14, fontFamily: "Inter_400Regular", marginBottom: 12 },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 8 },
  searchInput: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular" },
  pickerList: { maxHeight: 300, marginBottom: 8 },
  pickerRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, paddingHorizontal: 2 },
  pickerRowIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  pickerRowInitial: { fontSize: 15, fontFamily: "Inter_700Bold" },
  pickerRowInfo: { flex: 1 },
  pickerRowName: { fontSize: 15, fontFamily: "Inter_500Medium" },
  pickerRowSub: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 1 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  emptyListText: { textAlign: "center", fontSize: 14, fontFamily: "Inter_400Regular", paddingVertical: 20 },
  addCompanyRowBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 12, borderRadius: 12, marginBottom: 4 },
  addCompanyRowText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  addCompanySheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingTop: 12, gap: 12 },
  addCompanyField: { gap: 6 },
  addCompanyLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  addCompanyInput: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 12 },
  addCompanyTextInput: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular" },
  addCompanyTextArea: { borderRadius: 12, borderWidth: 1, padding: 12, minHeight: 80 },
  payHistRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderBottomWidth: 1 },
  payHistIcon: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  payHistInfo: { flex: 1 },
  payHistWeek: { fontSize: 14, fontFamily: "Inter_500Medium" },
  payHistStatus: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 1 },
  payHistAmount: { fontSize: 15, fontFamily: "Inter_700Bold" },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  seeAllText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  seeAllRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 12, borderTopWidth: 1 },
  seeAllRowText: { fontSize: 13, fontFamily: "Inter_500Medium" },

  invoiceCategoryRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  invoiceCategoryName: { fontSize: 14, fontFamily: "Inter_600SemiBold", flex: 1 },
  invoicePills: { flexDirection: "row", gap: 6, alignItems: "center" },
  invoicePill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  invoicePillText: { fontSize: 12, fontFamily: "Inter_500Medium" },
});
