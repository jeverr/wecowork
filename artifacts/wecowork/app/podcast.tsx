"use no memo";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WecoButton } from "@/components/ui/WecoButton";
import Colors from "@/constants/colors";

const INCLUDES = [
  { icon: "mic", text: "Professionel mikrofon (Shure SM7B)" },
  { icon: "headphones", text: "Studio-høretelefoner til monitoring" },
  { icon: "volume-2", text: "Akustisk behandlet rum uden støj" },
  { icon: "monitor", text: "Mixer og lydkort inkluderet" },
  { icon: "wifi", text: "Højhastigheds WiFi" },
  { icon: "coffee", text: "Kaffe og vand inkluderet" },
];

const PRACTICAL = [
  { icon: "clock", label: "Åbningstid", value: "Man–fre 08:00–20:00" },
  { icon: "map-pin", label: "Placering", value: "Wecowork, Indre by" },
  { icon: "credit-card", label: "Betaling", value: "Faktura sendes til din e-mail" },
  { icon: "users", label: "Kapacitet", value: "Op til 4 personer" },
];

export default function PodcastScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: topPad, paddingBottom: bottomPad + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Feather name="arrow-left" size={22} color={theme.text} />
          </Pressable>
          <Pressable
            onPress={() => router.push({ pathname: "/(tabs)/booking", params: { roomId: "4" } })}
            style={[styles.headerBookBtn, { backgroundColor: theme.primary }]}
          >
            <Feather name="calendar" size={14} color="#fff" style={{ marginRight: 6 }} />
            <Text style={styles.headerBookBtnText}>Book nu</Text>
          </Pressable>
        </View>

        {/* Hero */}
        <View style={[styles.hero, { backgroundColor: "#FEE2E2" }]}>
          <View style={[styles.heroIconBg, { backgroundColor: "#EF444420" }]}>
            <Feather name="mic" size={48} color="#EF4444" />
          </View>
          <Text style={[styles.heroTitle, { color: theme.text }]}>Podcastrum</Text>
          <Text style={[styles.heroSub, { color: theme.textSecondary }]}>
            Professionelt lydindspilningsrum til podcasts, interviews og voiceover
          </Text>
        </View>

        {/* Price */}
        <View style={[styles.priceCard, { backgroundColor: theme.primary }]}>
          <View>
            <Text style={styles.priceLabel}>Pris pr. time</Text>
            <Text style={styles.priceAmount}>350 kr.</Text>
          </View>
          <View style={[styles.priceBadge, { backgroundColor: "rgba(255,255,255,0.2)" }]}>
            <Text style={styles.priceBadgeText}>Faktura på e-mail</Text>
          </View>
        </View>

        {/* What's included */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Hvad er inkluderet</Text>
          <View style={[styles.card, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
            {INCLUDES.map((item, i) => (
              <View
                key={i}
                style={[
                  styles.includeRow,
                  { borderBottomColor: theme.borderLight },
                  i === INCLUDES.length - 1 && { borderBottomWidth: 0 },
                ]}
              >
                <View style={[styles.includeIcon, { backgroundColor: "#EF444415" }]}>
                  <Feather name={item.icon as any} size={18} color="#EF4444" />
                </View>
                <Text style={[styles.includeText, { color: theme.text }]}>{item.text}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Practical info */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Praktisk information</Text>
          <View style={[styles.card, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
            {PRACTICAL.map((item, i) => (
              <View
                key={i}
                style={[
                  styles.practicalRow,
                  { borderBottomColor: theme.borderLight },
                  i === PRACTICAL.length - 1 && { borderBottomWidth: 0 },
                ]}
              >
                <View style={styles.practicalLeft}>
                  <Feather name={item.icon as any} size={16} color={theme.textMuted} style={{ marginRight: 8 }} />
                  <Text style={[styles.practicalLabel, { color: theme.textMuted }]}>{item.label}</Text>
                </View>
                <Text style={[styles.practicalValue, { color: theme.text }]}>{item.value}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* How it works */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Sådan fungerer det</Text>
          <View style={[styles.card, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
            {[
              { step: "1", text: "Vælg dato og tidspunkt i kalenderen" },
              { step: "2", text: "Angiv titel på din booking" },
              { step: "3", text: "Modtag bekræftelse og faktura på e-mail" },
              { step: "4", text: "Møde op og gå direkte i gang" },
            ].map((item, i) => (
              <View
                key={i}
                style={[
                  styles.stepRow,
                  { borderBottomColor: theme.borderLight },
                  i === 3 && { borderBottomWidth: 0 },
                ]}
              >
                <View style={[styles.stepCircle, { backgroundColor: theme.primary }]}>
                  <Text style={styles.stepNum}>{item.step}</Text>
                </View>
                <Text style={[styles.stepText, { color: theme.text }]}>{item.text}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* CTA */}
        <View style={styles.cta}>
          <WecoButton
            title="Book nu"
            onPress={() => router.push({ pathname: "/(tabs)/booking", params: { roomId: "4" } })}
            fullWidth
            size="lg"
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 20 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  backBtn: { padding: 4 },
  headerBookBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  headerBookBtnText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#fff" },

  hero: {
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    marginBottom: 16,
  },
  heroIconBg: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  heroTitle: { fontSize: 26, fontFamily: "Inter_700Bold", marginBottom: 8, textAlign: "center" },
  heroSub: { fontSize: 15, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 22 },

  priceCard: {
    borderRadius: 16,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 24,
  },
  priceLabel: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.75)", marginBottom: 4 },
  priceAmount: { fontSize: 32, fontFamily: "Inter_700Bold", color: "#FFFFFF" },
  priceBadge: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  priceBadgeText: { fontSize: 13, fontFamily: "Inter_500Medium", color: "#FFFFFF" },

  section: { marginBottom: 20 },
  sectionTitle: { fontSize: 17, fontFamily: "Inter_700Bold", marginBottom: 10 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },

  includeRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  includeIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  includeText: { fontSize: 15, fontFamily: "Inter_400Regular", flex: 1 },

  practicalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  practicalLeft: { flexDirection: "row", alignItems: "center" },
  practicalLabel: { fontSize: 14, fontFamily: "Inter_400Regular" },
  practicalValue: { fontSize: 14, fontFamily: "Inter_500Medium" },

  stepRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    gap: 14,
  },
  stepCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNum: { fontSize: 13, fontFamily: "Inter_700Bold", color: "#FFFFFF" },
  stepText: { fontSize: 15, fontFamily: "Inter_400Regular", flex: 1 },

  cta: { marginTop: 4 },
});
