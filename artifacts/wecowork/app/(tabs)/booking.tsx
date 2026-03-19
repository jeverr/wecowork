import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import React, { useState, useEffect, useRef } from "react";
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

const HOUR_HEIGHT = 80;
const TIMELINE_START = 7;
const TIMELINE_END = 20;
const TIMELINE_HOURS = Array.from({ length: TIMELINE_END - TIMELINE_START + 1 }, (_, i) => TIMELINE_START + i);
const LABEL_WIDTH = 54;

const getMondayOfWeek = (offset: number): Date => {
  const today = new Date();
  const dow = today.getDay();
  const monday = new Date(today);
  monday.setDate(today.getDate() - (dow === 0 ? 6 : dow - 1) + offset * 7);
  monday.setHours(0, 0, 0, 0);
  return monday;
};

const getISOWeek = (date: Date): number => {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
};

type ThemeType = (typeof Colors)["light"];

function BookingTimeline({
  bookings,
  theme,
  onTapTime,
  isToday,
  tabBarHeight,
  onRefresh,
  refreshing,
}: {
  bookings: Booking[];
  theme: ThemeType;
  onTapTime?: (hour: number) => void;
  isToday: boolean;
  tabBarHeight: number;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    if (!isToday) return;
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, [isToday]);

  const nowOffsetRaw = (now.getHours() + now.getMinutes() / 60 - TIMELINE_START) * HOUR_HEIGHT;
  const totalHeight = (TIMELINE_END - TIMELINE_START) * HOUR_HEIGHT;
  const showNow = isToday && nowOffsetRaw >= 0 && nowOffsetRaw <= totalHeight;

  return (
    <ScrollView
      style={{ flex: 1 }}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: tabBarHeight + 80, paddingTop: 8 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
    >
      <View style={{ flexDirection: "row" }}>
        {/* Left: hour labels */}
        <View style={{ width: LABEL_WIDTH }}>
          {TIMELINE_HOURS.map(h => (
            <View
              key={h}
              style={{ height: HOUR_HEIGHT, justifyContent: "flex-start", alignItems: "flex-end", paddingRight: 10, paddingTop: 5 }}
            >
              <Text style={{ fontSize: 12, color: theme.textMuted, fontFamily: "Inter_400Regular" }}>
                {String(h).padStart(2, "0")}.00
              </Text>
            </View>
          ))}
        </View>

        {/* Right: timeline grid + booking blocks */}
        <View style={{ flex: 1, position: "relative", height: totalHeight + HOUR_HEIGHT }}>
          {/* Hour divider lines */}
          {TIMELINE_HOURS.map(h => (
            <View
              key={h}
              style={{
                position: "absolute",
                top: (h - TIMELINE_START) * HOUR_HEIGHT,
                left: 0,
                right: 0,
                height: 1,
                backgroundColor: theme.border,
              }}
            />
          ))}

          {/* Half-hour tap cells — each knows its own time, no coordinate math */}
          {onTapTime && SLOTS.slice(0, -1).map(h => (
            <Pressable
              key={`tap-${h}`}
              onPress={() => onTapTime(h)}
              style={{
                position: "absolute",
                top: (h - TIMELINE_START) * HOUR_HEIGHT,
                left: 0,
                right: 0,
                height: HOUR_HEIGHT / 2,
              }}
            />
          ))}

          {/* Booking blocks */}
          {bookings.map(booking => {
            const start = new Date(booking.startTime);
            const end = new Date(booking.endTime);
            const startH = start.getHours() + start.getMinutes() / 60;
            const endH = end.getHours() + end.getMinutes() / 60;
            const top = (startH - TIMELINE_START) * HOUR_HEIGHT;
            const blockHeight = Math.max((endH - startH) * HOUR_HEIGHT - 4, 24);
            const isPodcast = booking.roomName?.toLowerCase().includes("podcast");
            const blockBg = isPodcast ? "#FEF2F2" : theme.accentLight;
            const blockAccent = isPodcast ? "#EF4444" : "#4A90D9";

            return (
              <Pressable
                key={booking.id}
                onPress={e => e.stopPropagation()}
                style={{
                  position: "absolute",
                  top: top + 2,
                  left: 4,
                  right: 8,
                  height: blockHeight,
                  backgroundColor: blockBg,
                  borderLeftWidth: 3,
                  borderLeftColor: blockAccent,
                  borderRadius: 6,
                  padding: 5,
                  overflow: "hidden",
                }}
              >
                <Text style={{ fontSize: 12, fontFamily: "Inter_600SemiBold", color: blockAccent }} numberOfLines={1}>
                  {booking.title}
                </Text>
                {blockHeight > 32 && (
                  <Text style={{ fontSize: 10, fontFamily: "Inter_400Regular", color: theme.textSecondary }} numberOfLines={1}>
                    {`${start.getHours().toString().padStart(2, "0")}:${start.getMinutes().toString().padStart(2, "0")} – ${end.getHours().toString().padStart(2, "0")}:${end.getMinutes().toString().padStart(2, "0")}`}
                  </Text>
                )}
                {blockHeight > 56 && (
                  <Text style={{ fontSize: 10, fontFamily: "Inter_400Regular", color: theme.textMuted }} numberOfLines={1}>
                    {booking.userName}
                  </Text>
                )}
              </Pressable>
            );
          })}

          {/* Current time indicator */}
          {showNow && (
            <View
              style={{
                position: "absolute",
                top: nowOffsetRaw,
                left: -6,
                right: 0,
                flexDirection: "row",
                alignItems: "center",
                zIndex: 10,
              }}
            >
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#EF4444" }} />
              <View style={{ flex: 1, height: 1.5, backgroundColor: "#EF4444" }} />
            </View>
          )}
        </View>
      </View>
    </ScrollView>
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

const DRUM_ROW_HEIGHT = 44;
const DRUM_VISIBLE = 5;
const DRUM_HEIGHT = DRUM_ROW_HEIGHT * DRUM_VISIBLE;
const DRUM_MINUTES = [0, 30];

function DrumRollTimePicker({
  value,
  onChange,
  hourValues,
  theme,
}: {
  value: number;
  onChange: (h: number) => void;
  hourValues: number[];
  theme: ThemeType;
}) {
  const initHour = Math.floor(value);
  const initMinute = Math.round((value % 1) * 60);
  const initHourIdx = Math.max(0, hourValues.indexOf(initHour));
  const initMinuteIdx = Math.max(0, DRUM_MINUTES.indexOf(initMinute));

  const hourRef = useRef<ScrollView>(null);
  const minuteRef = useRef<ScrollView>(null);
  const curHour = useRef(initHour);
  const curMinute = useRef(initMinute);
  const hourScrollY = useRef(initHourIdx * DRUM_ROW_HEIGHT);
  const minuteScrollY = useRef(initMinuteIdx * DRUM_ROW_HEIGHT);
  const commitTimer = useRef<ReturnType<typeof setTimeout>>();

  // Live scroll tracking for real-time visual highlight
  const [hourCenterY, setHourCenterY] = useState(initHourIdx * DRUM_ROW_HEIGHT);
  const [minuteCenterY, setMinuteCenterY] = useState(initMinuteIdx * DRUM_ROW_HEIGHT);

  // Sync scroll position when value changes externally (e.g. tap on timeline)
  const prevValue = useRef(value);
  useEffect(() => {
    if (prevValue.current === value) return;
    prevValue.current = value;
    const h = Math.floor(value);
    const m = Math.round((value % 1) * 60);
    curHour.current = h;
    curMinute.current = m;
    const hIdx = Math.max(0, hourValues.indexOf(h));
    const mIdx = Math.max(0, DRUM_MINUTES.indexOf(m));
    const hY = hIdx * DRUM_ROW_HEIGHT;
    const mY = mIdx * DRUM_ROW_HEIGHT;
    hourScrollY.current = hY;
    minuteScrollY.current = mY;
    setHourCenterY(hY);
    setMinuteCenterY(mY);
    const t = setTimeout(() => {
      hourRef.current?.scrollTo({ y: hY, animated: false });
      minuteRef.current?.scrollTo({ y: mY, animated: false });
    }, 30);
    return () => clearTimeout(t);
  }, [value]);

  // Initial scroll on mount
  useEffect(() => {
    const hY = initHourIdx * DRUM_ROW_HEIGHT;
    const mY = initMinuteIdx * DRUM_ROW_HEIGHT;
    const t = setTimeout(() => {
      hourRef.current?.scrollTo({ y: hY, animated: false });
      minuteRef.current?.scrollTo({ y: mY, animated: false });
    }, 30);
    return () => clearTimeout(t);
  }, []);

  const selectHour = (h: number, scrollY?: number) => {
    if (commitTimer.current) clearTimeout(commitTimer.current);
    const hIdx = hourValues.indexOf(h);
    if (hIdx < 0) return;
    const y = hIdx * DRUM_ROW_HEIGHT;
    hourScrollY.current = y;
    setHourCenterY(y);
    curHour.current = h;
    hourRef.current?.scrollTo({ y, animated: scrollY === undefined });
    onChange(curHour.current + curMinute.current / 60);
  };

  const selectMinute = (m: number) => {
    if (commitTimer.current) clearTimeout(commitTimer.current);
    const mIdx = DRUM_MINUTES.indexOf(m);
    if (mIdx < 0) return;
    const y = mIdx * DRUM_ROW_HEIGHT;
    minuteScrollY.current = y;
    setMinuteCenterY(y);
    curMinute.current = m;
    minuteRef.current?.scrollTo({ y, animated: true });
    onChange(curHour.current + m / 60);
  };

  const commit = () => {
    const hIdx = Math.round(hourScrollY.current / DRUM_ROW_HEIGHT);
    const mIdx = Math.round(minuteScrollY.current / DRUM_ROW_HEIGHT);
    const hClamped = Math.max(0, Math.min(hIdx, hourValues.length - 1));
    const mClamped = Math.max(0, Math.min(mIdx, DRUM_MINUTES.length - 1));
    const h = hourValues[hClamped];
    const m = DRUM_MINUTES[mClamped];
    curHour.current = h;
    curMinute.current = m;
    const hY = hClamped * DRUM_ROW_HEIGHT;
    const mY = mClamped * DRUM_ROW_HEIGHT;
    hourScrollY.current = hY;
    minuteScrollY.current = mY;
    setHourCenterY(hY);
    setMinuteCenterY(mY);
    hourRef.current?.scrollTo({ y: hY, animated: true });
    minuteRef.current?.scrollTo({ y: mY, animated: true });
    onChange(h + m / 60);
  };

  const schedule = () => {
    if (commitTimer.current) clearTimeout(commitTimer.current);
    commitTimer.current = setTimeout(commit, 150);
  };

  const pad = (DRUM_HEIGHT - DRUM_ROW_HEIGHT) / 2;
  const bg = theme.backgroundCard;

  // Compute which hour/minute index is currently "centered"
  const centeredHourIdx = Math.round(hourCenterY / DRUM_ROW_HEIGHT);
  const centeredMinuteIdx = Math.round(minuteCenterY / DRUM_ROW_HEIGHT);

  return (
    <View style={{ height: DRUM_HEIGHT, overflow: "hidden", position: "relative" }}>
      {/* Selection highlight capsule */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: pad,
          left: 6,
          right: 6,
          height: DRUM_ROW_HEIGHT,
          backgroundColor: theme.backgroundSecondary,
          borderRadius: 10,
          zIndex: 2,
        }}
      />
      {/* Top fade */}
      <LinearGradient
        colors={[bg + "FF", bg + "00"] as [string, string]}
        pointerEvents="none"
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: pad + 8, zIndex: 3 }}
      />
      {/* Bottom fade */}
      <LinearGradient
        colors={[bg + "00", bg + "FF"] as [string, string]}
        pointerEvents="none"
        style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: pad + 8, zIndex: 3 }}
      />

      <View style={{ flexDirection: "row", height: DRUM_HEIGHT }}>
        {/* Hours */}
        <ScrollView
          ref={hourRef}
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          snapToInterval={DRUM_ROW_HEIGHT}
          decelerationRate="fast"
          nestedScrollEnabled
          scrollEventThrottle={16}
          onScroll={e => {
            const y = e.nativeEvent.contentOffset.y;
            hourScrollY.current = y;
            setHourCenterY(y);
            schedule();
          }}
          onMomentumScrollEnd={commit}
          onScrollEndDrag={schedule}
          contentContainerStyle={{ paddingVertical: pad }}
        >
          {hourValues.map((h, idx) => {
            const isCentered = idx === centeredHourIdx;
            return (
              <Pressable key={h} onPress={() => selectHour(h)} style={{ height: DRUM_ROW_HEIGHT, justifyContent: "center", alignItems: "center" }}>
                <Text style={{
                  fontSize: isCentered ? 24 : 18,
                  fontFamily: isCentered ? "Inter_700Bold" : "Inter_400Regular",
                  color: isCentered ? theme.text : theme.textMuted,
                  opacity: isCentered ? 1 : 0.45,
                }}>
                  {String(h).padStart(2, "0")}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Colon */}
        <View style={{ width: 20, justifyContent: "center", alignItems: "center" }}>
          <Text style={{ fontSize: 22, fontFamily: "Inter_700Bold", color: theme.text }}>:</Text>
        </View>

        {/* Minutes */}
        <ScrollView
          ref={minuteRef}
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          snapToInterval={DRUM_ROW_HEIGHT}
          decelerationRate="fast"
          nestedScrollEnabled
          scrollEventThrottle={16}
          onScroll={e => {
            const y = e.nativeEvent.contentOffset.y;
            minuteScrollY.current = y;
            setMinuteCenterY(y);
            schedule();
          }}
          onMomentumScrollEnd={commit}
          onScrollEndDrag={schedule}
          contentContainerStyle={{ paddingVertical: pad }}
        >
          {DRUM_MINUTES.map((m, idx) => {
            const isCentered = idx === centeredMinuteIdx;
            return (
              <Pressable key={m} onPress={() => selectMinute(m)} style={{ height: DRUM_ROW_HEIGHT, justifyContent: "center", alignItems: "center" }}>
                <Text style={{
                  fontSize: isCentered ? 24 : 18,
                  fontFamily: isCentered ? "Inter_700Bold" : "Inter_400Regular",
                  color: isCentered ? theme.text : theme.textMuted,
                  opacity: isCentered ? 1 : 0.45,
                }}>
                  {String(m).padStart(2, "0")}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

export default function BookingScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const tabBarHeight = isWeb ? 84 : 49 + insets.bottom;
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [weekOffset, setWeekOffset] = useState(0);
  const [showBookModal, setShowBookModal] = useState(false);
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const [bookingTitle, setBookingTitle] = useState("");
  const [startHour, setStartHour] = useState(9);
  const [endHour, setEndHour] = useState(9.5);
  const [activeTab, setActiveTab] = useState<"rooms" | "mybookings">("rooms");
  const [deleteTarget, setDeleteTarget] = useState<Booking | null>(null);

  const START_HOURS = Array.from({ length: TIMELINE_END - TIMELINE_START }, (_, i) => TIMELINE_START + i);
  const END_HOURS = Array.from({ length: TIMELINE_END - TIMELINE_START + 1 }, (_, i) => TIMELINE_START + i);

  const { data: rooms = [], isLoading: roomsLoading } = useQuery<Room[]>({
    queryKey: ["rooms"],
    queryFn: () => apiFetch("/rooms"),
  });

  useEffect(() => {
    if (rooms.length > 0 && selectedRoomId === null) {
      setSelectedRoomId(rooms[0].id);
    }
  }, [rooms]);

  const selectedRoom = rooms.find(r => r.id === selectedRoomId) ?? null;

  const dateStr = selectedDate.toISOString().split("T")[0];
  const { data: roomBookings = [], isLoading: bookingsLoading } = useQuery<Booking[]>({
    queryKey: ["bookings", selectedRoomId, dateStr],
    queryFn: () => apiFetch(`/bookings?roomId=${selectedRoomId}&date=${dateStr}`),
    enabled: selectedRoomId !== null,
  });

  const sortedBookings = [...roomBookings].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );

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
    onError: (e: unknown) => Alert.alert("Fejl", e instanceof Error ? e.message : "Ukendt fejl"),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/bookings/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["myBookings"] });
    },
    onError: (e: unknown) => {
      setDeleteTarget(null);
      Alert.alert("Fejl", e instanceof Error ? e.message : "Ukendt fejl");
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
    const monday = getMondayOfWeek(weekOffset);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return d;
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: theme.backgroundCard, borderBottomColor: theme.border }]}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Booking</Text>
        <Text style={[styles.headerSub, { color: theme.textMuted }]}>Book møde- og podcastrum</Text>

        {/* Week selector */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4, paddingHorizontal: 2 }} style={{ marginBottom: 10 }}>
          {Array.from({ length: 12 }, (_, i) => i).map(offset => {
            const monday = getMondayOfWeek(offset);
            const weekNum = getISOWeek(monday);
            const isSelected = weekOffset === offset;
            return (
              <Pressable
                key={offset}
                onPress={() => {
                  Haptics.selectionAsync();
                  setWeekOffset(offset);
                  const newMonday = getMondayOfWeek(offset);
                  setSelectedDate(new Date(newMonday));
                }}
                style={[styles.weekPill, { backgroundColor: isSelected ? theme.primary : theme.backgroundSecondary }]}
              >
                <Text style={[styles.weekPillText, { color: isSelected ? "#FFFFFF" : theme.textMuted }]}>
                  Uge {weekNum}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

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
        <View style={{ flex: 1 }}>
          {/* Room chip selector */}
          <View style={[styles.chipRow, { borderBottomColor: theme.border }]}>
            {rooms.map(room => {
              const isActive = selectedRoomId === room.id;
              return (
                <Pressable
                  key={room.id}
                  onPress={() => { Haptics.selectionAsync(); setSelectedRoomId(room.id); }}
                  style={[
                    styles.roomChip,
                    { backgroundColor: isActive ? theme.primary : theme.backgroundSecondary },
                  ]}
                >
                  <Feather
                    name={room.type === "podcast" ? "mic" : "users"}
                    size={12}
                    color={isActive ? "#FFFFFF" : theme.textMuted}
                  />
                  <Text style={[styles.roomChipText, { color: isActive ? "#FFFFFF" : theme.text }]}>
                    {room.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Room info bar */}
          {selectedRoom && (
            <View style={[styles.roomInfoBar, { backgroundColor: theme.backgroundCard, borderBottomColor: theme.border }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={[styles.roomTypeBadge, { backgroundColor: selectedRoom.type === "podcast" ? "#EF444420" : "#4A90D920" }]}>
                  <Feather
                    name={selectedRoom.type === "podcast" ? "mic" : "users"}
                    size={13}
                    color={selectedRoom.type === "podcast" ? "#EF4444" : theme.accent}
                  />
                  <Text style={[styles.roomTypeBadgeText, { color: selectedRoom.type === "podcast" ? "#EF4444" : theme.accent }]}>
                    {selectedRoom.type === "podcast" ? "Podcast" : "Mødelokale"}
                  </Text>
                </View>
                {selectedRoom.capacity && (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Feather name="users" size={12} color={theme.textMuted} />
                    <Text style={[styles.roomInfoMeta, { color: theme.textMuted }]}>{selectedRoom.capacity} pers.</Text>
                  </View>
                )}
                {selectedRoom.hourlyRate && (
                  <Text style={[styles.roomInfoMeta, { color: theme.accent, fontFamily: "Inter_600SemiBold" }]}>
                    {selectedRoom.hourlyRate} kr./time
                  </Text>
                )}
              </View>
            </View>
          )}

          {/* Booking timeline */}
          <BookingTimeline
            bookings={sortedBookings}
            theme={theme}
            onTapTime={(hour) => {
              const clampedEnd = Math.min(hour + 1, TIMELINE_END);
              setStartHour(hour);
              setEndHour(clampedEnd);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowBookModal(true);
            }}
            isToday={selectedDate.toDateString() === new Date().toDateString()}
            tabBarHeight={tabBarHeight}
            onRefresh={() => queryClient.invalidateQueries({ queryKey: ["bookings", selectedRoomId, dateStr] })}
            refreshing={bookingsLoading}
          />

          {/* Fixed book button */}
          {selectedRoom && (
            <View style={[styles.bookFooter, { backgroundColor: theme.backgroundCard, borderTopColor: theme.border, paddingBottom: 12, position: "absolute", bottom: tabBarHeight, left: 0, right: 0 }]}>
              <WecoButton
                title={`Book ${selectedRoom.name}`}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setShowBookModal(true);
                }}
                fullWidth
                size="lg"
              />
            </View>
          )}
        </View>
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

            <View style={{ flexDirection: "row", marginBottom: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary, marginBottom: 6 }]}>Start</Text>
                <DrumRollTimePicker
                  value={startHour}
                  onChange={h => {
                    Haptics.selectionAsync();
                    setStartHour(h);
                    if (endHour <= h) setEndHour(h + 0.5);
                  }}
                  hourValues={START_HOURS}
                  theme={theme}
                />
              </View>
              {/* Divider */}
              <View style={{ width: 1, backgroundColor: theme.border, marginHorizontal: 12, alignSelf: "stretch" }} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary, marginBottom: 6 }]}>Slut</Text>
                <DrumRollTimePicker
                  value={endHour}
                  onChange={h => {
                    Haptics.selectionAsync();
                    const bounded = Math.min(h, TIMELINE_END);
                    const safe = bounded > startHour ? bounded : startHour + 0.5;
                    setEndHour(safe);
                  }}
                  hourValues={END_HOURS}
                  theme={theme}
                />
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
  weekPill: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20 },
  weekPillText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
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
  chipRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
    flexShrink: 0,
  },
  roomChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
  },
  roomChipText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  roomInfoBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  roomTypeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  roomTypeBadgeText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  roomInfoMeta: { fontSize: 13, fontFamily: "Inter_400Regular" },
  bookFooter: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
  },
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
