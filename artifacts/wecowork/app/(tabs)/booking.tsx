import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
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
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { WecoButton } from "@/components/ui/WecoButton";

interface Room {
  id: number;
  name: string;
  description?: string;
  type: "meeting" | "podcast";
  capacity?: number;
  hourlyRate?: number;
  amenities?: string[];
  isAvailable: boolean;
}

interface Booking {
  id: number;
  roomId: number;
  userId: number;
  userName: string;
  roomName: string;
  title: string;
  startTime: string;
  endTime: string;
  totalCost?: number;
  status: "confirmed" | "cancelled";
  createdAt: string;
}

const SLOTS = Array.from({ length: 27 }, (_, i) => 7 + i * 0.5); // 07:00–20:00 i halvtimes-trin

function formatSlot(slot: number): string {
  const h = Math.floor(slot);
  const m = slot % 1 === 0 ? "00" : "30";
  return `${String(h).padStart(2, "0")}:${m}`;
}

function RoomCard({ room, onBook }: { room: Room; onBook: () => void }) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const isPodcast = room.type === "podcast";

  return (
    <Pressable
      onPress={onBook}
      style={({ pressed }) => [
        styles.roomCard,
        { backgroundColor: theme.backgroundCard, borderColor: theme.border, opacity: pressed ? 0.9 : 1 },
      ]}
    >
      <View style={styles.roomCardHeader}>
        <View style={[styles.roomTypeTag, { backgroundColor: isPodcast ? "#EF444420" : "#4A90D920" }]}>
          <Feather name={isPodcast ? "mic" : "users"} size={12} color={isPodcast ? "#EF4444" : theme.accent} />
          <Text style={[styles.roomTypeText, { color: isPodcast ? "#EF4444" : theme.accent }]}>
            {isPodcast ? "Podcast" : "Mødelokale"}
          </Text>
        </View>
        {room.hourlyRate && (
          <Text style={[styles.roomRate, { color: theme.accent }]}>{room.hourlyRate} kr./time</Text>
        )}
      </View>
      <Text style={[styles.roomName, { color: theme.text }]}>{room.name}</Text>
      {room.description && (
        <Text style={[styles.roomDesc, { color: theme.textMuted }]} numberOfLines={2}>{room.description}</Text>
      )}
      <View style={styles.roomMeta}>
        {room.capacity && (
          <View style={styles.roomMetaItem}>
            <Feather name="users" size={13} color={theme.textMuted} />
            <Text style={[styles.roomMetaText, { color: theme.textMuted }]}>{room.capacity} pers.</Text>
          </View>
        )}
      </View>
      {room.amenities && room.amenities.length > 0 && (
        <View style={styles.amenities}>
          {room.amenities.slice(0, 3).map(a => (
            <View key={a} style={[styles.amenityTag, { backgroundColor: theme.backgroundSecondary }]}>
              <Text style={[styles.amenityText, { color: theme.textSecondary }]}>{a}</Text>
            </View>
          ))}
          {room.amenities.length > 3 && (
            <Text style={[styles.amenityText, { color: theme.textMuted }]}>+{room.amenities.length - 3}</Text>
          )}
        </View>
      )}
      <View style={[styles.bookBtn, { backgroundColor: theme.primary }]}>
        <Text style={styles.bookBtnText}>Book lokale</Text>
        <Feather name="arrow-right" size={16} color="#FFFFFF" />
      </View>
    </Pressable>
  );
}

function BookingItem({ booking, onCancel, canDelete }: { booking: Booking; onCancel: () => void; canDelete: boolean }) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const start = new Date(booking.startTime);
  const end = new Date(booking.endTime);

  return (
    <View style={[styles.bookingItem, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
      <View style={[styles.bookingTimeBar, { backgroundColor: theme.accentLight }]}>
        <Text style={[styles.bookingTime, { color: theme.accent }]}>
          {start.getHours().toString().padStart(2, "0")}:{start.getMinutes().toString().padStart(2, "0")}
        </Text>
        <Feather name="arrow-right" size={12} color={theme.accent} />
        <Text style={[styles.bookingTime, { color: theme.accent }]}>
          {end.getHours().toString().padStart(2, "0")}:{end.getMinutes().toString().padStart(2, "0")}
        </Text>
      </View>
      <View style={styles.bookingInfo}>
        <Text style={[styles.bookingTitle, { color: theme.text }]}>{booking.title}</Text>
        <Text style={[styles.bookingRoom, { color: theme.textMuted }]}>{booking.roomName}</Text>
        <Text style={[styles.bookingUser, { color: theme.textSecondary }]}>{booking.userName}</Text>
      </View>
      {canDelete && (
        <Pressable onPress={onCancel} style={styles.cancelBtn}>
          <Feather name="trash-2" size={16} color="#EF4444" />
        </Pressable>
      )}
    </View>
  );
}

export default function BookingScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showBookModal, setShowBookModal] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [bookingTitle, setBookingTitle] = useState("");
  const [startHour, setStartHour] = useState(9);
  const [endHour, setEndHour] = useState(9.5);
  const [activeTab, setActiveTab] = useState<"rooms" | "mybookings">("rooms");
  const [deleteTarget, setDeleteTarget] = useState<Booking | null>(null);

  const { data: rooms = [], isLoading: roomsLoading } = useQuery<Room[]>({
    queryKey: ["rooms"],
    queryFn: () => apiFetch("/rooms"),
  });

  const dateStr = selectedDate.toISOString().split("T")[0];
  const { data: bookings = [], isLoading: bookingsLoading, refetch: refetchBookings } = useQuery<Booking[]>({
    queryKey: ["bookings", dateStr],
    queryFn: () => apiFetch(`/bookings?date=${dateStr}`),
  });

  const { data: myBookings = [], refetch: refetchMyBookings } = useQuery<Booking[]>({
    queryKey: ["myBookings"],
    queryFn: () => apiFetch(`/bookings?userId=${user?.id}`),
  });

  const createBookingMutation = useMutation({
    mutationFn: (data: { roomId: number; title: string; startTime: string; endTime: string }) =>
      apiFetch("/bookings", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["myBookings"] });
      setShowBookModal(false);
      setBookingTitle("");
      Alert.alert("Booking bekræftet!", "Dit lokale er nu booket.");
    },
    onError: (e: any) => Alert.alert("Fejl", e.message),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/bookings/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["myBookings"] });
    },
    onError: (e: any) => {
      setDeleteTarget(null);
      Alert.alert("Fejl", e.message);
    },
  });

  const handleBook = () => {
    if (!selectedRoom || !bookingTitle.trim()) {
      Alert.alert("Fejl", "Udfyld venligst titel");
      return;
    }
    const start = new Date(selectedDate);
    start.setHours(Math.floor(startHour), startHour % 1 === 0 ? 0 : 30, 0, 0);
    const end = new Date(selectedDate);
    end.setHours(Math.floor(endHour), endHour % 1 === 0 ? 0 : 30, 0, 0);
    if (end <= start) {
      Alert.alert("Fejl", "Sluttid skal være efter starttid");
      return;
    }
    createBookingMutation.mutate({
      roomId: selectedRoom.id,
      title: bookingTitle,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    });
  };

  const getDayItems = () => {
    const days = [];
    for (let i = -1; i <= 5; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      days.push(d);
    }
    return days;
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: theme.backgroundCard, borderBottomColor: theme.border }]}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Booking</Text>
        <Text style={[styles.headerSub, { color: theme.textMuted }]}>Book møde- og podcastrum</Text>

        {/* Date picker */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.datePicker} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
          {getDayItems().map(day => {
            const isSelected = day.toDateString() === selectedDate.toDateString();
            const isToday = day.toDateString() === new Date().toDateString();
            return (
              <Pressable
                key={day.toISOString()}
                onPress={() => {
                  Haptics.selectionAsync();
                  setSelectedDate(day);
                }}
                style={[
                  styles.dayPill,
                  {
                    backgroundColor: isSelected ? theme.primary : theme.backgroundSecondary,
                    borderColor: isToday && !isSelected ? theme.accent : "transparent",
                    borderWidth: isToday && !isSelected ? 1 : 0,
                  },
                ]}
              >
                <Text style={[styles.dayName, { color: isSelected ? "rgba(255,255,255,0.7)" : theme.textMuted }]}>
                  {day.toLocaleString("da-DK", { weekday: "short" }).replace(".", "")}
                </Text>
                <Text style={[styles.dayNum, { color: isSelected ? "#FFFFFF" : theme.text }]}>
                  {day.getDate()}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Tab */}
        <View style={[styles.tabBar, { backgroundColor: theme.backgroundSecondary }]}>
          {(["rooms", "mybookings"] as const).map(tab => (
            <Pressable
              key={tab}
              onPress={() => setActiveTab(tab)}
              style={[styles.tabItem, activeTab === tab && { backgroundColor: theme.backgroundCard }]}
            >
              <Text style={[styles.tabText, { color: activeTab === tab ? theme.text : theme.textMuted }]}>
                {tab === "rooms" ? "Lokaler" : "Mine bookinger"}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {activeTab === "rooms" ? (
        <FlatList
          data={rooms}
          keyExtractor={r => String(r.id)}
          contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 100, gap: 14 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={roomsLoading} onRefresh={() => {}} tintColor={theme.accent} />}
          ListHeaderComponent={() => (
            <>
              <Text style={[styles.dateLabel, { color: theme.textSecondary }]}>
                Bookinger {selectedDate.toLocaleDateString("da-DK", { weekday: "long", day: "numeric", month: "long" })}
              </Text>
              {bookings.length > 0 && bookings.map(b => (
                <BookingItem
                  key={b.id}
                  booking={b}
                  canDelete={b.userId === user?.id || user?.role === "admin"}
                  onCancel={() => setDeleteTarget(b)}
                />
              ))}
              {bookings.length === 0 && (
                <View style={[styles.emptyBox, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
                  <Feather name="calendar" size={28} color={theme.textMuted} />
                  <Text style={[styles.emptyText, { color: theme.textMuted }]}>Ingen bookinger denne dag</Text>
                </View>
              )}
              <Text style={[styles.sectionLabel, { color: theme.text }]}>Alle lokaler</Text>
            </>
          )}
          renderItem={({ item }) => (
            <RoomCard
              room={item}
              onBook={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setSelectedRoom(item);
                setShowBookModal(true);
              }}
            />
          )}
        />
      ) : (
        <FlatList
          data={myBookings.filter(b => b.status === "confirmed")}
          keyExtractor={b => String(b.id)}
          contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 100, gap: 10 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={false} onRefresh={refetchMyBookings} tintColor={theme.accent} />}
          ListEmptyComponent={() => (
            <View style={[styles.emptyBox, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
              <Feather name="calendar" size={32} color={theme.textMuted} />
              <Text style={[styles.emptyText, { color: theme.textMuted }]}>Du har ingen aktive bookinger</Text>
            </View>
          )}
          renderItem={({ item }) => (
            <BookingItem
              booking={item}
              canDelete={true}
              onCancel={() => setDeleteTarget(item)}
            />
          )}
        />
      )}

      {/* Book Modal */}
      <Modal
        visible={showBookModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowBookModal(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowBookModal(false)}>
          <Pressable
            style={[styles.modalSheet, { backgroundColor: theme.backgroundCard }]}
            onPress={e => e.stopPropagation()}
          >
            <View style={styles.cartHandle} />
            <Text style={[styles.modalTitle, { color: theme.text }]}>Book {selectedRoom?.name}</Text>
            <Text style={[styles.modalDate, { color: theme.textSecondary }]}>
              {selectedDate.toLocaleDateString("da-DK", { weekday: "long", day: "numeric", month: "long" })}
            </Text>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Titel / formål</Text>
              <TextInput
                style={[styles.inputField, { backgroundColor: theme.backgroundSecondary, color: theme.text, borderColor: theme.border }]}
                value={bookingTitle}
                onChangeText={setBookingTitle}
                placeholder="f.eks. Teammøde"
                placeholderTextColor={theme.textMuted}
              />
            </View>

            <View style={styles.timeRow}>
              <View style={styles.timeGroup}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Start</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 48 }}>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    {SLOTS.slice(0, -1).map(h => (
                      <Pressable
                        key={h}
                        onPress={() => { Haptics.selectionAsync(); setStartHour(h); if (endHour <= h) setEndHour(h + 0.5); }}
                        style={[styles.hourBtn, { backgroundColor: startHour === h ? theme.primary : theme.backgroundSecondary }]}
                      >
                        <Text style={[styles.hourText, { color: startHour === h ? "#FFFFFF" : theme.text }]}>{formatSlot(h)}</Text>
                      </Pressable>
                    ))}
                  </View>
                </ScrollView>
              </View>
            </View>

            <View style={styles.timeRow}>
              <View style={styles.timeGroup}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Slut</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 48 }}>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    {SLOTS.filter(h => h > startHour).map(h => (
                      <Pressable
                        key={h}
                        onPress={() => { Haptics.selectionAsync(); setEndHour(h); }}
                        style={[styles.hourBtn, { backgroundColor: endHour === h ? theme.primary : theme.backgroundSecondary }]}
                      >
                        <Text style={[styles.hourText, { color: endHour === h ? "#FFFFFF" : theme.text }]}>{formatSlot(h)}</Text>
                      </Pressable>
                    ))}
                  </View>
                </ScrollView>
              </View>
            </View>

            {selectedRoom?.hourlyRate && (
              <View style={[styles.costPreview, { backgroundColor: theme.accentLight }]}>
                <Feather name="credit-card" size={16} color={theme.accent} />
                <Text style={[styles.costText, { color: theme.accent }]}>
                  Estimeret pris: {(selectedRoom.hourlyRate * (endHour - startHour)).toFixed(0)} kr.
                </Text>
              </View>
            )}

            <WecoButton
              title="Bekræft booking"
              onPress={handleBook}
              loading={createBookingMutation.isPending}
              fullWidth
              size="lg"
              style={{ marginTop: 12 }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Delete confirmation modal */}
      <Modal visible={!!deleteTarget} transparent animationType="fade" onRequestClose={() => setDeleteTarget(null)}>
        <Pressable style={styles.deleteOverlay} onPress={() => setDeleteTarget(null)}>
          <Pressable style={[styles.deleteSheet, { backgroundColor: theme.backgroundCard }]} onPress={e => e.stopPropagation()}>
            <View style={[styles.deleteIconCircle, { backgroundColor: "#FEE2E2" }]}>
              <Feather name="trash-2" size={24} color="#EF4444" />
            </View>
            <Text style={[styles.deleteTitle, { color: theme.text }]}>Annuller booking</Text>
            <Text style={[styles.deleteDesc, { color: theme.textSecondary }]}>
              Er du sikker på, at du vil annullere{"\n"}
              <Text style={{ fontFamily: "Inter_600SemiBold" }}>{deleteTarget?.title}</Text>
              {deleteTarget?.userId !== user?.id ? (
                <Text> (booket af {deleteTarget?.userName})</Text>
              ) : null}
              ?
            </Text>
            <View style={styles.deleteActions}>
              <Pressable
                onPress={() => setDeleteTarget(null)}
                style={[styles.deleteCancelBtn, { borderColor: theme.border }]}
              >
                <Text style={[styles.deleteCancelText, { color: theme.text }]}>Nej</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (deleteTarget) cancelMutation.mutate(deleteTarget.id);
                }}
                style={styles.deleteConfirmBtn}
              >
                <Text style={styles.deleteConfirmText}>
                  {cancelMutation.isPending ? "..." : "Ja, annuller"}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 24,
    paddingBottom: 0,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 28, fontFamily: "Inter_700Bold" },
  headerSub: { fontSize: 14, fontFamily: "Inter_400Regular", marginTop: 2, marginBottom: 16 },
  datePicker: { marginHorizontal: -8, marginBottom: 16 },
  dayPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: "center",
    minWidth: 52,
  },
  dayName: { fontSize: 11, fontFamily: "Inter_500Medium", textTransform: "capitalize" },
  dayNum: { fontSize: 18, fontFamily: "Inter_700Bold" },
  tabBar: {
    flexDirection: "row",
    borderRadius: 10,
    padding: 3,
    marginBottom: 0,
    marginTop: 0,
    marginHorizontal: 0,
    marginVertical: 14,
  },
  tabItem: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: "center" },
  tabText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  dateLabel: { fontSize: 14, fontFamily: "Inter_500Medium", marginBottom: 10, textTransform: "capitalize" },
  sectionLabel: { fontSize: 18, fontFamily: "Inter_700Bold", marginTop: 20, marginBottom: 14 },
  emptyBox: {
    alignItems: "center",
    gap: 8,
    padding: 20,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 16,
  },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  bookingItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  bookingTimeBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  bookingTime: { fontSize: 13, fontFamily: "Inter_700Bold" },
  bookingInfo: { flex: 1 },
  bookingTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  bookingRoom: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  bookingUser: { fontSize: 12, fontFamily: "Inter_400Regular" },
  cancelBtn: { padding: 8 },
  roomCard: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  roomCardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  roomTypeTag: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  roomTypeText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  roomRate: { fontSize: 14, fontFamily: "Inter_700Bold" },
  roomName: { fontSize: 20, fontFamily: "Inter_700Bold", marginBottom: 6 },
  roomDesc: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20, marginBottom: 10 },
  roomMeta: { flexDirection: "row", gap: 16, marginBottom: 10 },
  roomMetaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  roomMetaText: { fontSize: 13, fontFamily: "Inter_400Regular" },
  amenities: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 14 },
  amenityTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  amenityText: { fontSize: 12, fontFamily: "Inter_400Regular" },
  bookBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
  },
  bookBtnText: { color: "#FFFFFF", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingTop: 12,
    gap: 14,
  },
  cartHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D1D5DB",
    alignSelf: "center",
    marginBottom: 8,
  },
  modalTitle: { fontSize: 22, fontFamily: "Inter_700Bold" },
  modalDate: { fontSize: 14, fontFamily: "Inter_400Regular", marginTop: -8 },
  inputGroup: { gap: 6 },
  inputLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  inputField: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    fontSize: 16,
    fontFamily: "Inter_400Regular",
  },
  timeRow: {},
  timeGroup: { gap: 8 },
  hourBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    minWidth: 54,
    alignItems: "center",
  },
  hourText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  costPreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 10,
  },
  costText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  deleteOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  deleteSheet: {
    borderRadius: 20,
    padding: 28,
    width: "100%",
    maxWidth: 340,
    alignItems: "center",
    gap: 10,
  },
  deleteIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  deleteTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },
  deleteDesc: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
  deleteActions: { flexDirection: "row", gap: 10, marginTop: 10, width: "100%" },
  deleteCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
  },
  deleteCancelText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  deleteConfirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#EF4444",
    alignItems: "center",
  },
  deleteConfirmText: { color: "#FFFFFF", fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
