import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState, useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { apiFetch } from "@/lib/api";
import { WecoButton } from "@/components/ui/WecoButton";

interface Room {
  id: number;
  name: string;
  type: "meeting" | "podcast";
  capacity?: number;
}

interface WalkinSession {
  id: number;
  roomId: number;
  userId: number;
  userName: string;
  roomName: string;
  startedAt: string;
  endedAt: string | null;
}

function fmtTime(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function WalkinConfirmScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;
  const queryClient = useQueryClient();

  const { roomId: roomIdStr } = useLocalSearchParams<{ roomId: string }>();
  const roomId = parseInt(roomIdStr ?? "0");

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<WalkinSession | null>(null);
  const [autoTerminated, setAutoTerminated] = useState(false);
  // Track whether we've seen our session confirmed in at least one successful poll
  const sessionConfirmedRef = useRef(false);

  // Poll active walkin sessions to detect auto-termination by the server scheduler
  const { data: activeSessions = [] } = useQuery<WalkinSession[]>({
    queryKey: ["walkin"],
    queryFn: () => apiFetch("/walkin"),
    refetchInterval: activeSession ? 20000 : false,
  });

  useEffect(() => {
    if (!activeSession) return;
    const stillActive = activeSessions.some(s => s.id === activeSession.id);
    if (stillActive) {
      // Session confirmed alive in a poll — safe to detect future disappearance
      sessionConfirmedRef.current = true;
    } else if (sessionConfirmedRef.current) {
      // Was confirmed before, now gone → auto-terminated by scheduler
      setActiveSession(null);
      setAutoTerminated(true);
    }
  }, [activeSessions, activeSession]);

  const { data: rooms = [] } = useQuery<Room[]>({
    queryKey: ["rooms"],
    queryFn: () => apiFetch("/rooms"),
  });

  const room = rooms.find(r => r.id === roomId) ?? null;

  const startMutation = useMutation({
    mutationFn: () =>
      apiFetch("/walkin", { method: "POST", body: JSON.stringify({ roomId }) }),
    onSuccess: (data: WalkinSession) => {
      setActiveSession(data);
      setErrorMsg(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      queryClient.invalidateQueries({ queryKey: ["walkin"] });
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : "Ukendt fejl";
      setErrorMsg(msg);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    },
  });

  const endMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/walkin/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["walkin"] });
      router.replace("/(tabs)/booking");
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : "Ukendt fejl";
      setErrorMsg(msg);
    },
  });

  if (!room && rooms.length > 0) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { paddingTop: topPad + 16 }]}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Feather name="arrow-left" size={22} color={theme.text} />
          </Pressable>
          <View style={{ width: 22 }} />
        </View>
        <View style={styles.center}>
          <Feather name="alert-circle" size={40} color={theme.textMuted} />
          <Text style={[styles.subText, { color: theme.textMuted }]}>Lokale ikke fundet</Text>
          <WecoButton title="Gå tilbage" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 16 }]}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Feather name="arrow-left" size={22} color={theme.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Drop-in</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={[styles.body, { paddingBottom: bottomPad + 32 }]}>
        {/* Room card */}
        <View style={[styles.roomCard, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
          <View style={[styles.roomIcon, { backgroundColor: "#EEF2FF" }]}>
            <Feather name="users" size={28} color="#1A2744" />
          </View>
          <Text style={[styles.roomName, { color: theme.text }]}>{room?.name ?? "Mødelokale"}</Text>
          {room?.capacity && (
            <Text style={[styles.roomCapacity, { color: theme.textMuted }]}>
              Op til {room.capacity} personer
            </Text>
          )}
        </View>

        {/* Auto-terminated notice */}
        {autoTerminated && (
          <View style={[styles.errorCard, { backgroundColor: "#FFF7ED", borderColor: "#FDBA74" }]}>
            <Feather name="clock" size={20} color="#EA580C" />
            <Text style={[styles.errorText, { color: "#C2410C" }]}>
              Din session blev automatisk afsluttet — der starter et booket møde snart.
            </Text>
          </View>
        )}

        {/* Active session view */}
        {activeSession ? (
          <View style={styles.sessionBox}>
            <View style={[styles.activeCard, { backgroundColor: "#ECFDF5", borderColor: "#10B981" }]}>
              <View style={styles.activeRow}>
                <View style={styles.greenDot} />
                <Text style={styles.activeLabel}>Du er tjekket ind</Text>
              </View>
              <Text style={styles.activeTime}>
                Startet kl. {fmtTime(activeSession.startedAt)}
              </Text>
            </View>

            <WecoButton
              title="Afslut session"
              onPress={() => endMutation.mutate(activeSession.id)}
              loading={endMutation.isPending}
              fullWidth
              size="lg"
              variant="secondary"
            />
            <Pressable
              onPress={() => router.replace("/(tabs)/booking")}
              style={{ alignItems: "center", paddingTop: 8 }}
            >
              <Text style={[styles.linkText, { color: theme.accent }]}>
                Gå til booking-oversigt
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.sessionBox}>
            {errorMsg ? (
              <View style={[styles.errorCard, { backgroundColor: "#FEF2F2", borderColor: "#FCA5A5" }]}>
                <Feather name="alert-circle" size={20} color="#EF4444" />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            ) : (
              <View style={[styles.infoCard, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
                <Feather name="info" size={16} color={theme.textMuted} />
                <Text style={[styles.infoText, { color: theme.textMuted }]}>
                  Lokalet er ledigt. Tryk for at checke ind — alle andre vil kunne se at det er i brug.
                </Text>
              </View>
            )}

            <WecoButton
              title={errorMsg ? "Prøv igen" : "Check ind nu"}
              onPress={() => { setErrorMsg(null); startMutation.mutate(); }}
              loading={startMutation.isPending || rooms.length === 0}
              fullWidth
              size="lg"
            />
            <Pressable
              onPress={() => router.back()}
              style={{ alignItems: "center", paddingTop: 8 }}
            >
              <Text style={[styles.linkText, { color: theme.textMuted }]}>Annuller</Text>
            </Pressable>
          </View>
        )}
      </View>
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
    paddingBottom: 12,
  },
  headerTitle: { fontSize: 17, fontFamily: "Inter_700Bold" },
  body: { flex: 1, paddingHorizontal: 24, paddingTop: 24, gap: 24 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16 },
  subText: { fontSize: 15, fontFamily: "Inter_400Regular" },

  roomCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 28,
    alignItems: "center",
    gap: 10,
  },
  roomIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  roomName: { fontSize: 22, fontFamily: "Inter_700Bold", textAlign: "center" },
  roomCapacity: { fontSize: 14, fontFamily: "Inter_400Regular" },

  sessionBox: { gap: 14 },

  activeCard: {
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 16,
    gap: 6,
  },
  activeRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  greenDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#10B981" },
  activeLabel: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#10B981" },
  activeTime: { fontSize: 14, fontFamily: "Inter_400Regular", color: "#059669" },

  errorCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  errorText: { flex: 1, fontSize: 14, fontFamily: "Inter_500Medium", color: "#DC2626", lineHeight: 20 },

  infoCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  infoText: { flex: 1, fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },

  linkText: { fontSize: 14, fontFamily: "Inter_500Medium" },
});
