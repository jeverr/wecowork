import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  KeyboardAvoidingView,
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
import { WecoButton } from "@/components/ui/WecoButton";
import Colors from "@/constants/colors";
import { useAuth } from "@/context/AuthContext";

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

export default function RegisterScreen() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { register } = useAuth();
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();

  const handleRegister = async () => {
    if (!name || !email || !password) {
      setError("Udfyld venligst navn, e-mail og adgangskode");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await register(name.trim(), email.trim(), password, phone.trim() || undefined, company.trim() || undefined);
      router.replace("/(tabs)");
    } catch (e: any) {
      setError(e.message || "Registrering mislykkedes");
    } finally {
      setLoading(false);
    }
  };

  const inputProps = { textMuted: theme.textMuted, text: theme.text, backgroundSecondary: theme.backgroundSecondary, border: theme.border };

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
            <InputField {...inputProps} icon="briefcase" placeholder="Din virksomhed" value={company} onChangeText={setCompany} />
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
  loginLink: { alignItems: "center", marginTop: 4 },
  loginText: { fontSize: 15, fontFamily: "Inter_400Regular" },
  loginTextBold: { fontFamily: "Inter_600SemiBold" },
});
