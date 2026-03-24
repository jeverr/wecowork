import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState, useMemo } from "react";
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { WecoButton } from "@/components/ui/WecoButton";
import Colors from "@/constants/colors";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import { API_BASE } from "@/lib/api";

interface Company {
  id: number;
  name: string;
  industry?: string;
}

interface InputFieldProps {
  icon: React.ComponentProps<typeof Feather>["name"];
  placeholder: string;
  value: string;
  onChangeText: (v: string) => void;
  keyboardType?: any;
  autoCapitalize?: any;
  secureTextEntry?: boolean;
  textMuted: string;
  text: string;
  backgroundSecondary: string;
  border: string;
}

function InputField({ icon, placeholder, value, onChangeText, keyboardType, autoCapitalize, secureTextEntry, textMuted, text, backgroundSecondary, border }: InputFieldProps) {
  return (
    <View style={[styles.inputContainer, { backgroundColor: backgroundSecondary, borderColor: border }]}>
      <Feather name={icon} size={18} color={textMuted} style={styles.inputIcon} />
      <TextInput
        style={[styles.input, { color: text }]}
        placeholder={placeholder}
        placeholderTextColor={textMuted}
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType ?? "default"}
        autoCapitalize={autoCapitalize ?? "sentences"}
        secureTextEntry={secureTextEntry ?? false}
        autoCorrect={false}
      />
    </View>
  );
}

async function publicFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers as Record<string, string>) },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `API error ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export default function RegisterScreen() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [search, setSearch] = useState("");

  const [showAddCompany, setShowAddCompany] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState("");
  const [newCompanyIndustry, setNewCompanyIndustry] = useState("");
  const [newCompanyDesc, setNewCompanyDesc] = useState("");
  const [newCompanyWebsite, setNewCompanyWebsite] = useState("");

  const { register } = useAuth();
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const { data: companies = [] } = useQuery<Company[]>({
    queryKey: ["companies-public"],
    queryFn: () => publicFetch("/companies"),
    staleTime: 30000,
  });

  const createCompanyMutation = useMutation({
    mutationFn: (data: { name: string; industry?: string; description?: string; website?: string }) =>
      publicFetch("/companies", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: (company: Company) => {
      queryClient.invalidateQueries({ queryKey: ["companies-public"] });
      queryClient.invalidateQueries({ queryKey: ["companies"] });
      setSelectedCompany(company);
      setShowAddCompany(false);
      setShowPicker(false);
      setNewCompanyName("");
      setNewCompanyIndustry("");
      setNewCompanyDesc("");
      setNewCompanyWebsite("");
    },
  });

  const filteredCompanies = useMemo(() =>
    companies.filter(c => c.name.toLowerCase().includes(search.toLowerCase())),
    [companies, search]
  );

  const handleRegister = async () => {
    if (!name || !email || !password) {
      setError("Udfyld venligst navn, e-mail og adgangskode");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await register(
        name.trim(),
        email.trim(),
        password,
        phone.trim() || undefined,
        selectedCompany?.name || undefined
      );
      router.replace("/(tabs)");
    } catch (e: any) {
      setError(e.message || "Registrering mislykkedes");
    } finally {
      setLoading(false);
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

  const inputProps = {
    textMuted: theme.textMuted,
    text: theme.text,
    backgroundSecondary: theme.backgroundSecondary,
    border: theme.border,
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 40 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Feather name="arrow-left" size={24} color={theme.text} />
        </Pressable>

        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]}>Opret konto</Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            Bliv en del af Wecowork-fællesskabet
          </Text>
        </View>

        <View style={styles.form}>
          {error ? (
            <View style={[styles.errorBox, { backgroundColor: "#FEE2E2" }]}>
              <Feather name="alert-circle" size={16} color="#EF4444" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Fulde navn *</Text>
            <InputField {...inputProps} icon="user" placeholder="Dit navn" value={name} onChangeText={setName} />
          </View>

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>E-mail *</Text>
            <InputField {...inputProps} icon="mail" placeholder="din@email.dk" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          </View>

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Adgangskode *</Text>
            <InputField {...inputProps} icon="lock" placeholder="Mindst 6 tegn" value={password} onChangeText={setPassword} secureTextEntry={true} />
          </View>

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Telefon</Text>
            <InputField {...inputProps} icon="phone" placeholder="+45 12 34 56 78" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoCapitalize="none" />
          </View>

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Virksomhed</Text>
            <Pressable
              onPress={() => { setSearch(""); setShowAddCompany(false); setShowPicker(true); }}
              style={[styles.inputContainer, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
            >
              <Feather name="briefcase" size={18} color={theme.textMuted} style={styles.inputIcon} />
              <Text style={[styles.pickerText, { color: selectedCompany ? theme.text : theme.textMuted }]}>
                {selectedCompany ? selectedCompany.name : "Vælg eller opret virksomhed"}
              </Text>
              <Feather name="chevron-down" size={16} color={theme.textMuted} />
            </Pressable>
          </View>

          <WecoButton
            title="Opret konto"
            onPress={handleRegister}
            loading={loading}
            fullWidth
            size="lg"
            style={{ marginTop: 8 }}
          />

          <Pressable onPress={() => router.back()} style={styles.loginLink}>
            <Text style={[styles.loginText, { color: theme.textSecondary }]}>
              Har du allerede en konto?{" "}
              <Text style={[styles.loginTextBold, { color: theme.accent }]}>Log ind</Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Single modal — switches between picker and add-company views */}
      <Modal
        visible={showPicker}
        transparent
        animationType="slide"
        onRequestClose={() => { Keyboard.dismiss(); setShowAddCompany(false); setShowPicker(false); }}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={styles.modalOverlay}
            onPress={() => { Keyboard.dismiss(); setShowAddCompany(false); setShowPicker(false); }}
          >
            <Pressable
              style={[showAddCompany ? styles.addSheet : styles.pickerSheet, { backgroundColor: theme.backgroundCard }]}
              onPress={e => { e.stopPropagation(); Keyboard.dismiss(); }}
            >
              <View style={styles.sheetHandle} />

              {showAddCompany ? (
                <ScrollView
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  bounces={false}
                  contentContainerStyle={styles.addSheetScroll}
                >
                  <Text style={[styles.sheetTitle, { color: theme.text }]}>Tilføj virksomhed</Text>
                  <Text style={[styles.sheetSub, { color: theme.textSecondary }]}>
                    Virksomheden vil blive synlig under Virksomheder i appen.
                  </Text>

                  <View style={styles.inputGroup}>
                    <Text style={[styles.label, { color: theme.textSecondary }]}>Virksomhedsnavn *</Text>
                    <View style={[styles.inputContainer, { backgroundColor: theme.background, borderColor: theme.border }]}>
                      <Feather name="briefcase" size={18} color={theme.textMuted} style={styles.inputIcon} />
                      <TextInput
                        style={[styles.input, { color: theme.text }]}
                        placeholder="Fx Acme ApS"
                        placeholderTextColor={theme.textMuted}
                        value={newCompanyName}
                        onChangeText={setNewCompanyName}
                        autoCapitalize="words"
                        autoCorrect={false}
                        returnKeyType="next"
                      />
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={[styles.label, { color: theme.textSecondary }]}>Branche (valgfrit)</Text>
                    <View style={[styles.inputContainer, { backgroundColor: theme.background, borderColor: theme.border }]}>
                      <Feather name="tag" size={18} color={theme.textMuted} style={styles.inputIcon} />
                      <TextInput
                        style={[styles.input, { color: theme.text }]}
                        placeholder="Fx Software, Design, Jura..."
                        placeholderTextColor={theme.textMuted}
                        value={newCompanyIndustry}
                        onChangeText={setNewCompanyIndustry}
                        autoCapitalize="words"
                        autoCorrect={false}
                        returnKeyType="next"
                      />
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={[styles.label, { color: theme.textSecondary }]}>Beskrivelse (valgfrit)</Text>
                    <View style={[styles.textAreaContainer, { backgroundColor: theme.background, borderColor: theme.border }]}>
                      <TextInput
                        style={[styles.textArea, { color: theme.text }]}
                        placeholder="Fortæl kort om jeres virksomhed..."
                        placeholderTextColor={theme.textMuted}
                        value={newCompanyDesc}
                        onChangeText={setNewCompanyDesc}
                        multiline
                        numberOfLines={3}
                        textAlignVertical="top"
                        autoCorrect={false}
                        returnKeyType="next"
                      />
                    </View>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={[styles.label, { color: theme.textSecondary }]}>Hjemmeside (valgfrit)</Text>
                    <View style={[styles.inputContainer, { backgroundColor: theme.background, borderColor: theme.border }]}>
                      <Feather name="globe" size={18} color={theme.textMuted} style={styles.inputIcon} />
                      <TextInput
                        style={[styles.input, { color: theme.text }]}
                        placeholder="https://www.eksempel.dk"
                        placeholderTextColor={theme.textMuted}
                        value={newCompanyWebsite}
                        onChangeText={setNewCompanyWebsite}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="url"
                        returnKeyType="done"
                        onSubmitEditing={() => Keyboard.dismiss()}
                      />
                    </View>
                  </View>

                  <WecoButton
                    title="Opret virksomhed"
                    onPress={handleAddCompany}
                    loading={createCompanyMutation.isPending}
                    fullWidth
                    size="lg"
                    style={{ marginTop: 8 }}
                  />
                  <WecoButton
                    title="Tilbage"
                    onPress={() => { Keyboard.dismiss(); setShowAddCompany(false); }}
                    variant="ghost"
                    fullWidth
                    style={{ marginTop: 4 }}
                  />
                </ScrollView>
              ) : (
              <>
                <Text style={[styles.sheetTitle, { color: theme.text }]}>Vælg virksomhed</Text>

                <View style={[styles.searchBox, { backgroundColor: theme.background, borderColor: theme.border }]}>
                  <Feather name="search" size={16} color={theme.textMuted} />
                  <TextInput
                    style={[styles.searchInput, { color: theme.text }]}
                    placeholder="Søg virksomhed..."
                    placeholderTextColor={theme.textMuted}
                    value={search}
                    onChangeText={setSearch}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  {search.length > 0 && (
                    <Pressable onPress={() => setSearch("")}>
                      <Feather name="x" size={16} color={theme.textMuted} />
                    </Pressable>
                  )}
                </View>

                <Pressable
                  onPress={() => { setSelectedCompany(null); setShowPicker(false); }}
                  style={[styles.companyRow, { borderBottomColor: theme.borderLight }]}
                >
                  <View style={[styles.companyRowIcon, { backgroundColor: theme.background }]}>
                    <Feather name="minus-circle" size={18} color={theme.textMuted} />
                  </View>
                  <Text style={[styles.companyRowText, { color: theme.textMuted }]}>Ingen virksomhed</Text>
                  {selectedCompany === null && <Feather name="check" size={16} color={theme.accent} />}
                </Pressable>

                <FlatList
                  data={filteredCompanies}
                  keyExtractor={c => String(c.id)}
                  style={styles.companyList}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  ListEmptyComponent={() => (
                    <Text style={[styles.emptyListText, { color: theme.textMuted }]}>
                      {search ? `Ingen resultater for "${search}"` : "Ingen virksomheder endnu"}
                    </Text>
                  )}
                  renderItem={({ item }) => {
                    const isSelected = selectedCompany?.id === item.id;
                    return (
                      <Pressable
                        onPress={() => { setSelectedCompany(item); setShowPicker(false); }}
                        style={({ pressed }) => [
                          styles.companyRow,
                          { borderBottomColor: theme.borderLight, backgroundColor: pressed ? theme.borderLight : "transparent" },
                        ]}
                      >
                        <View style={[styles.companyRowIcon, { backgroundColor: theme.accentLight }]}>
                          <Text style={[styles.companyRowInitial, { color: theme.accent }]}>
                            {item.name[0].toUpperCase()}
                          </Text>
                        </View>
                        <View style={styles.companyRowInfo}>
                          <Text style={[styles.companyRowText, { color: theme.text }]}>{item.name}</Text>
                          {item.industry && (
                            <Text style={[styles.companyRowSub, { color: theme.textMuted }]}>{item.industry}</Text>
                          )}
                        </View>
                        {isSelected && <Feather name="check" size={16} color={theme.accent} />}
                      </Pressable>
                    );
                  }}
                />

                <Pressable
                  onPress={() => setShowAddCompany(true)}
                  style={[styles.addCompanyBtn, { backgroundColor: theme.accentLight }]}
                >
                  <Feather name="plus" size={18} color={theme.accent} />
                  <Text style={[styles.addCompanyText, { color: theme.accent }]}>Tilføj virksomhed</Text>
                </Pressable>
              </>
            )}
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 24 },
  backButton: { marginBottom: 24, alignSelf: "flex-start" },
  header: { marginBottom: 32 },
  title: { fontSize: 28, fontFamily: "Inter_700Bold", marginBottom: 8 },
  subtitle: { fontSize: 16, fontFamily: "Inter_400Regular" },
  form: { gap: 16 },
  errorBox: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 10 },
  errorText: { fontSize: 14, color: "#EF4444", fontFamily: "Inter_500Medium", flex: 1 },
  inputGroup: { gap: 6 },
  label: { fontSize: 14, fontFamily: "Inter_500Medium" },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  inputIcon: { marginRight: 10 },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 16,
    fontFamily: "Inter_400Regular",
  },
  pickerText: { flex: 1, paddingVertical: 14, fontSize: 16, fontFamily: "Inter_400Regular" },
  loginLink: { alignItems: "center", marginTop: 4 },
  loginText: { fontSize: 15, fontFamily: "Inter_400Regular" },
  loginTextBold: { fontFamily: "Inter_600SemiBold" },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  pickerSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingTop: 12,
    maxHeight: "80%",
  },
  addSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 24,
    paddingTop: 12,
    maxHeight: "90%",
  },
  addSheetScroll: {
    gap: 14,
    paddingBottom: 24,
  },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#D1D5DB", alignSelf: "center", marginBottom: 16 },
  sheetTitle: { fontSize: 20, fontFamily: "Inter_700Bold", marginBottom: 4 },
  sheetSub: { fontSize: 14, fontFamily: "Inter_400Regular", marginBottom: 4 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  searchInput: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular" },
  companyList: { maxHeight: 340, marginBottom: 8 },
  companyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    paddingHorizontal: 2,
  },
  companyRowIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  companyRowInitial: { fontSize: 16, fontFamily: "Inter_700Bold" },
  companyRowInfo: { flex: 1 },
  companyRowText: { fontSize: 15, fontFamily: "Inter_500Medium" },
  companyRowSub: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 1 },
  emptyListText: { textAlign: "center", fontSize: 14, fontFamily: "Inter_400Regular", paddingVertical: 20 },
  addCompanyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    marginTop: 4,
  },
  addCompanyText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  textAreaContainer: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  textArea: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    minHeight: 72,
    lineHeight: 22,
  },
});
