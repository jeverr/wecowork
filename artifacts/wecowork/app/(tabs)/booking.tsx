import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import QRCodeWrapper from "@/components/ui/QRCodeWrapper";
import React, { useState, useEffect, useRef } from "react";
import {
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Modal,
  PanResponder,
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
  totalCost?: number | null;
  status: "confirmed" | "cancelled";
  paymentStatus: "unpaid" | "paid" | "free";
  invoiceNumber?: string | null;
  createdAt: string;
}

interface WalkinSession {
  id: number;
  roomId: number;
  userId: number;
  userName: string;
  roomName: string;
  roomType: string;
  startedAt: string;
  endedAt: string | null;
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

const MONTH_COUNT = 5;

const getMonthsForNav = (): { year: number; month: number; label: string }[] =>
  Array.from({ length: MONTH_COUNT }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + i);
    return {
      year: d.getFullYear(),
      month: d.getMonth(),
      label: d.toLocaleString("da-DK", { month: "long" }),
    };
  });

const getDaysForMonth = (year: number, month: number): Date[] => {
  const count = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: count }, (_, i) => new Date(year, month, i + 1));
};

type ThemeType = (typeof Colors)["light"];

function BookingTimeline({
  bookings,
  walkinSessions,
  theme,
  onTapTime,
  isToday,
  tabBarHeight,
  onRefresh,
  refreshing,
  currentUserId,
  currentUserRole,
  onDeleteBooking,
}: {
  bookings: Booking[];
  walkinSessions?: WalkinSession[];
  theme: ThemeType;
  onTapTime?: (hour: number) => void;
  isToday: boolean;
  tabBarHeight: number;
  onRefresh: () => void;
  refreshing: boolean;
  currentUserId?: number;
  currentUserRole?: string;
  onDeleteBooking?: (booking: Booking) => void;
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
            const canDelete = onDeleteBooking && (booking.userId === currentUserId || currentUserRole === "admin");

            return (
              <Pressable
                key={booking.id}
                onPress={e => {
                  e.stopPropagation();
                  if (canDelete) onDeleteBooking!(booking);
                }}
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
                  flexDirection: "row",
                  alignItems: "flex-start",
                }}
              >
                <View style={{ flex: 1 }}>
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
                </View>
                {canDelete && blockHeight >= 24 && (
                  <Feather name="trash-2" size={11} color={blockAccent} style={{ opacity: 0.7, marginTop: 1 }} />
                )}
              </Pressable>
            );
          })}

          {/* Walkin session blocks */}
          {(walkinSessions ?? []).map(ws => {
            const startD = new Date(ws.startedAt);
            const startH = startD.getHours() + startD.getMinutes() / 60;
            const endH = Math.min(ws.endedAt ? new Date(ws.endedAt).getHours() + new Date(ws.endedAt).getMinutes() / 60 : (now.getHours() + now.getMinutes() / 60), TIMELINE_END);
            const top = (startH - TIMELINE_START) * HOUR_HEIGHT;
            const blockHeight = Math.max((endH - startH) * HOUR_HEIGHT - 4, 24);
            return (
              <View
                key={`walkin-${ws.id}`}
                style={{
                  position: "absolute",
                  top: top + 2,
                  left: 4,
                  right: 8,
                  height: blockHeight,
                  backgroundColor: "#ECFDF5",
                  borderLeftWidth: 3,
                  borderLeftColor: "#10B981",
                  borderRadius: 6,
                  padding: 5,
                  overflow: "hidden",
                }}
              >
                <Text style={{ fontSize: 12, fontFamily: "Inter_600SemiBold", color: "#10B981" }} numberOfLines={1}>
                  Drop-in · {ws.userName}
                </Text>
                {blockHeight > 32 && (
                  <Text style={{ fontSize: 10, fontFamily: "Inter_400Regular", color: "#059669" }} numberOfLines={1}>
                    {`${startD.getHours().toString().padStart(2, "0")}:${startD.getMinutes().toString().padStart(2, "0")} – nu`}
                  </Text>
                )}
              </View>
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
  const isPodcast = booking.paymentStatus !== "free";

  return (
    <View style={[styles.bookingItem, { backgroundColor: theme.backgroundCard, borderColor: theme.border, flexDirection: "column", alignItems: "stretch" }]}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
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
          <Text style={[styles.bookingRoom, { color: theme.textMuted }]}>
            {start.toLocaleDateString("da-DK", { weekday: "short", day: "numeric", month: "short" })}
          </Text>
        </View>
        {isPodcast && booking.paymentStatus === "unpaid" && (
          <View style={{ backgroundColor: "#FEF3C7", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, marginRight: 6, alignItems: "center" }}>
            <Text style={{ fontSize: 11, fontFamily: "Inter_600SemiBold", color: "#D97706" }}>Ubetalt</Text>
            {!!booking.totalCost && (
              <Text style={{ fontSize: 10, fontFamily: "Inter_500Medium", color: "#D97706" }}>{Math.round(booking.totalCost)} kr.</Text>
            )}
          </View>
        )}
        {isPodcast && booking.paymentStatus === "paid" && (
          <View style={{ backgroundColor: "#D1FAE5", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, marginRight: 6 }}>
            <Text style={{ fontSize: 11, fontFamily: "Inter_600SemiBold", color: "#059669" }}>Betalt</Text>
          </View>
        )}
        {canDelete && (
          <Pressable onPress={onCancel} style={styles.cancelBtn}>
            <Feather name="trash-2" size={16} color="#EF4444" />
          </Pressable>
        )}
      </View>
      {isPodcast && booking.paymentStatus === "unpaid" && (
        <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Feather name="mail" size={13} color="#D97706" />
          <Text style={{ fontSize: 12, fontFamily: "Inter_400Regular", color: "#D97706" }}>
            Faktura sendt til din e-mail
          </Text>
        </View>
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
  const colorScheme = useColorScheme();
  const isDark = colorScheme === "dark";
  const initHourIdx = Math.max(0, hourValues.indexOf(Math.floor(value)));
  const initMinuteIdx = Math.max(0, DRUM_MINUTES.indexOf(Math.round((value % 1) * 60)));

  // Stable refs for PanResponder closures
  const hourValuesRef = useRef(hourValues);
  const onChangeRef = useRef(onChange);
  useEffect(() => { hourValuesRef.current = hourValues; }, [hourValues]);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  // Hour state + ref pair (ref so PanResponder sees current value)
  const hourIdxRef = useRef(initHourIdx);
  const minuteIdxRef = useRef(initMinuteIdx);
  const [hourIdx, setHourIdxRaw] = useState(initHourIdx);
  const [minuteIdx, setMinuteIdxRaw] = useState(initMinuteIdx);

  const setHourIdx = (i: number) => {
    const c = Math.max(0, Math.min(i, hourValuesRef.current.length - 1));
    hourIdxRef.current = c;
    setHourIdxRaw(c);
  };
  const setMinuteIdx = (i: number) => {
    const c = Math.max(0, Math.min(i, DRUM_MINUTES.length - 1));
    minuteIdxRef.current = c;
    setMinuteIdxRaw(c);
  };

  // Sync when value changes externally (e.g. timeline tap)
  const prevValue = useRef(value);
  useEffect(() => {
    if (prevValue.current === value) return;
    prevValue.current = value;
    setHourIdx(Math.max(0, hourValuesRef.current.indexOf(Math.floor(value))));
    setMinuteIdx(Math.max(0, DRUM_MINUTES.indexOf(Math.round((value % 1) * 60))));
  }, [value]);

  // Column refs for web wheel events
  const hourColRef = useRef<View>(null);
  const minuteColRef = useRef<View>(null);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const hourEl = hourColRef.current as unknown as HTMLElement | null;
    const minuteEl = minuteColRef.current as unknown as HTMLElement | null;
    if (!hourEl || !minuteEl) return;

    const onHourWheel = (e: Event) => {
      const we = e as WheelEvent;
      we.preventDefault();
      if (we.deltaY === 0) return;
      const step = we.deltaY > 0 ? 1 : -1;
      const newIdx = Math.max(0, Math.min(hourIdxRef.current + step, hourValuesRef.current.length - 1));
      hourIdxRef.current = newIdx;
      setHourIdxRaw(newIdx);
      onChangeRef.current(hourValuesRef.current[newIdx] + DRUM_MINUTES[minuteIdxRef.current] / 60);
    };
    const onMinuteWheel = (e: Event) => {
      const we = e as WheelEvent;
      we.preventDefault();
      if (we.deltaY === 0) return;
      const step = we.deltaY > 0 ? 1 : -1;
      const newIdx = Math.max(0, Math.min(minuteIdxRef.current + step, DRUM_MINUTES.length - 1));
      minuteIdxRef.current = newIdx;
      setMinuteIdxRaw(newIdx);
      onChangeRef.current(hourValuesRef.current[hourIdxRef.current] + DRUM_MINUTES[newIdx] / 60);
    };

    hourEl.addEventListener("wheel", onHourWheel, { passive: false });
    minuteEl.addEventListener("wheel", onMinuteWheel, { passive: false });
    return () => {
      hourEl.removeEventListener("wheel", onHourWheel);
      minuteEl.removeEventListener("wheel", onMinuteWheel);
    };
  }, []);

  // Drag state for live visual feedback during pan
  const hourDragStart = useRef(initHourIdx);
  const minuteDragStart = useRef(initMinuteIdx);
  const [hourDragDelta, setHourDragDelta] = useState(0);
  const [minuteDragDelta, setMinuteDragDelta] = useState(0);

  const hourPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dy) > 4,
      onPanResponderGrant: () => {
        hourDragStart.current = hourIdxRef.current;
        setHourDragDelta(0);
      },
      onPanResponderMove: (_, gs) => {
        setHourDragDelta(gs.dy);
      },
      onPanResponderRelease: (_, gs) => {
        const steps = -Math.round(gs.dy / DRUM_ROW_HEIGHT);
        const newIdx = Math.max(0, Math.min(hourDragStart.current + steps, hourValuesRef.current.length - 1));
        setHourDragDelta(0);
        setHourIdx(newIdx);
        Haptics.selectionAsync();
        onChangeRef.current(hourValuesRef.current[newIdx] + DRUM_MINUTES[minuteIdxRef.current] / 60);
      },
      onPanResponderTerminate: () => setHourDragDelta(0),
    })
  ).current;

  const minutePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dy) > 4,
      onPanResponderGrant: () => {
        minuteDragStart.current = minuteIdxRef.current;
        setMinuteDragDelta(0);
      },
      onPanResponderMove: (_, gs) => {
        setMinuteDragDelta(gs.dy);
      },
      onPanResponderRelease: (_, gs) => {
        const steps = -Math.round(gs.dy / DRUM_ROW_HEIGHT);
        const newIdx = Math.max(0, Math.min(minuteDragStart.current + steps, DRUM_MINUTES.length - 1));
        setMinuteDragDelta(0);
        setMinuteIdx(newIdx);
        Haptics.selectionAsync();
        onChangeRef.current(hourValuesRef.current[hourIdxRef.current] + DRUM_MINUTES[newIdx] / 60);
      },
      onPanResponderTerminate: () => setMinuteDragDelta(0),
    })
  ).current;

  const half = Math.floor(DRUM_VISIBLE / 2);
  const pad = (DRUM_HEIGHT - DRUM_ROW_HEIGHT) / 2;
  const bg = theme.backgroundCard;

  // During drag, compute which index appears at center
  const hourDisplayIdx = Math.max(0, Math.min(
    hourIdx - Math.round(hourDragDelta / DRUM_ROW_HEIGHT),
    hourValuesRef.current.length - 1
  ));
  const minuteDisplayIdx = Math.max(0, Math.min(
    minuteIdx - Math.round(minuteDragDelta / DRUM_ROW_HEIGHT),
    DRUM_MINUTES.length - 1
  ));

  const renderColumn = (
    values: number[],
    displayIdx: number,
    panHandlers: object,
    onTap: (idx: number) => void,
    colRef?: React.RefObject<View>
  ) => (
    <View ref={colRef} style={{ flex: 1, height: DRUM_HEIGHT }} {...panHandlers}>
      {Array.from({ length: DRUM_VISIBLE }, (_, i) => i - half).map(offset => {
        const itemIdx = displayIdx + offset;
        const isCenter = offset === 0;
        const isValid = itemIdx >= 0 && itemIdx < values.length;
        const absOff = Math.abs(offset);
        return (
          <Pressable
            key={offset}
            onPress={() => { if (isValid) { onTap(itemIdx); } }}
            style={{ height: DRUM_ROW_HEIGHT, justifyContent: "center", alignItems: "center" }}
          >
            <Text style={{
              fontSize: isCenter ? 24 : 18,
              fontFamily: isCenter ? "Inter_700Bold" : "Inter_400Regular",
              color: theme.text,
              opacity: isCenter ? 1 : (absOff === 1 ? 0.4 : 0.15),
            }}>
              {isValid ? String(values[itemIdx]).padStart(2, "0") : ""}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View style={{ height: DRUM_HEIGHT, overflow: "hidden", position: "relative" }}>
      {/* Grey highlight capsule — always at center */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: pad,
          left: 4,
          right: 4,
          height: DRUM_ROW_HEIGHT,
          backgroundColor: isDark
            ? "rgba(255,255,255,0.12)"
            : "rgba(0,0,0,0.08)",
          borderRadius: 10,
          zIndex: 2,
        }}
      />
      {/* Top fade */}
      <LinearGradient
        colors={[bg, "transparent"] as [string, string]}
        pointerEvents="none"
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: pad, zIndex: 3 }}
      />
      {/* Bottom fade */}
      <LinearGradient
        colors={["transparent", bg] as [string, string]}
        pointerEvents="none"
        style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: pad, zIndex: 3 }}
      />

      <View style={{ flexDirection: "row", height: DRUM_HEIGHT }}>
        {renderColumn(
          hourValues, hourDisplayIdx, hourPan.panHandlers,
          (idx) => { setHourIdx(idx); Haptics.selectionAsync(); onChange(hourValues[idx] + DRUM_MINUTES[minuteIdxRef.current] / 60); },
          hourColRef
        )}
        {/* Colon */}
        <View style={{ width: 20, justifyContent: "center", alignItems: "center" }}>
          <Text style={{ fontSize: 22, fontFamily: "Inter_700Bold", color: theme.text }}>:</Text>
        </View>
        {renderColumn(
          DRUM_MINUTES, minuteDisplayIdx, minutePan.panHandlers,
          (idx) => { setMinuteIdx(idx); Haptics.selectionAsync(); onChange(hourValuesRef.current[hourIdxRef.current] + DRUM_MINUTES[idx] / 60); },
          minuteColRef
        )}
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
  const params = useLocalSearchParams<{ roomId?: string }>();

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedMonthOffset, setSelectedMonthOffset] = useState(0);
  const dateScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [showBookModal, setShowBookModal] = useState(false);
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const [bookingTitle, setBookingTitle] = useState("");
  const [startHour, setStartHour] = useState(9);
  const [endHour, setEndHour] = useState(9.5);
  const [activeTab, setActiveTab] = useState<"rooms" | "mybookings" | "adminpodcast" | "adminqr">("rooms");
  const [deleteTarget, setDeleteTarget] = useState<Booking | null>(null);
  const [markPaidTarget, setMarkPaidTarget] = useState<Booking | null>(null);
  const [showUnpaidOnly, setShowUnpaidOnly] = useState(false);

  const sheetTranslateY = useRef(new Animated.Value(600)).current;

  useEffect(() => {
    if (showBookModal) {
      sheetTranslateY.setValue(600);
      Animated.spring(sheetTranslateY, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
    }
  }, [showBookModal]);

  useEffect(() => {
    const days = getDayItems();
    const todayIdx = days.findIndex(d => d.toDateString() === new Date().toDateString());
    setTimeout(() => {
      if (todayIdx >= 0) {
        const screenWidth = Dimensions.get("window").width;
        const pillWidth = 52;
        const gap = 8;
        const centeredX = Math.max(0, todayIdx * (pillWidth + gap) - screenWidth / 2 + pillWidth / 2);
        dateScrollRef.current?.scrollTo({ x: centeredX, animated: false });
      } else {
        dateScrollRef.current?.scrollTo({ x: 0, animated: false });
      }
    }, 50);
  }, [selectedMonthOffset]);

  const closeBookModal = () => {
    Animated.timing(sheetTranslateY, { toValue: 600, duration: 220, useNativeDriver: true }).start(() => {
      setShowBookModal(false);
    });
  };
  const modalPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => g.dy > 4,
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) sheetTranslateY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 80 || g.vy > 0.5) {
          Animated.timing(sheetTranslateY, { toValue: 600, duration: 200, useNativeDriver: true }).start(() => {
            setShowBookModal(false);
          });
        } else {
          Animated.spring(sheetTranslateY, { toValue: 0, useNativeDriver: true }).start();
        }
      },
    })
  ).current;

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

  useEffect(() => {
    if (params.roomId && rooms.length > 0) {
      const id = Number(params.roomId);
      const found = rooms.find(r => r.id === id);
      if (found) setSelectedRoomId(found.id);
    }
  }, [params.roomId, rooms]);

  const selectedRoom = rooms.find(r => r.id === selectedRoomId) ?? null;

  const dateStr = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, "0")}-${String(selectedDate.getDate()).padStart(2, "0")}`;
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

  const isAdmin = user?.role === "admin";

  const { data: podcastPayments = [], refetch: refetchPodcastPayments } = useQuery<Booking[]>({
    queryKey: ["podcastPayments"],
    queryFn: () => apiFetch("/bookings/podcast-payments"),
    enabled: isAdmin,
  });

  const { data: walkinSessions = [], refetch: refetchWalkin } = useQuery<WalkinSession[]>({
    queryKey: ["walkin"],
    queryFn: () => apiFetch("/walkin"),
    refetchInterval: 30000,
  });

  const todayDateStr = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();

  const { data: todayAllBookings = [] } = useQuery<Booking[]>({
    queryKey: ["bookings", "all-today", todayDateStr],
    queryFn: () => apiFetch(`/bookings?date=${todayDateStr}`),
    refetchInterval: 60000,
  });

  const activeWalkinForRoom = walkinSessions.filter(
    ws => ws.roomId === selectedRoomId && ws.endedAt === null
  );

  const myActiveWalkin = walkinSessions.find(ws => ws.userId === user?.id && ws.endedAt === null) ?? null;

  const endWalkinMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/walkin/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["walkin"] });
    },
  });

  const isRoomWalkinActive = (roomId: number) =>
    walkinSessions.some(ws => ws.roomId === roomId && ws.endedAt === null);

  const isRoomBookedNow = (roomId: number) => {
    const now = new Date();
    return todayAllBookings.some(
      b => b.roomId === roomId && new Date(b.startTime) <= now && new Date(b.endTime) >= now
    );
  };

  const markPaidMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/bookings/${id}/mark-paid`, { method: "PATCH" }),
    onSuccess: () => {
      setMarkPaidTarget(null);
      queryClient.invalidateQueries({ queryKey: ["podcastPayments"] });
      queryClient.invalidateQueries({ queryKey: ["myBookings"] });
    },
    onError: () => {
      setMarkPaidTarget(null);
    },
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

  const navMonths = getMonthsForNav();

  const getDayItems = (): Date[] => {
    const { year, month } = navMonths[selectedMonthOffset];
    return getDaysForMonth(year, month);
  };

  const handleMonthSelect = (idx: number) => {
    Haptics.selectionAsync();
    setSelectedMonthOffset(idx);
    const { year, month } = navMonths[idx];
    const today = new Date();
    if (today.getFullYear() === year && today.getMonth() === month) {
      setSelectedDate(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
    } else {
      setSelectedDate(new Date(year, month, 1));
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: theme.backgroundCard, borderBottomColor: theme.border }]}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 }}>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Booking</Text>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            {Platform.OS !== "web" && (
              <Pressable
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.push("/scanner"); }}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  borderWidth: 1,
                  borderColor: theme.border,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Feather name="camera" size={17} color={theme.textMuted} />
              </Pressable>
            )}
            {isAdmin && (
              <>
                <Pressable
                  onPress={() => { Haptics.selectionAsync(); setActiveTab(activeTab === "adminqr" ? "rooms" : "adminqr"); }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 5,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: activeTab === "adminqr" ? "#1A2744" : theme.border,
                    backgroundColor: activeTab === "adminqr" ? "#1A2744" : "transparent",
                  }}
                >
                  <Text style={{ fontSize: 12, fontFamily: "Inter_500Medium", color: activeTab === "adminqr" ? "#FFFFFF" : theme.textMuted }}>
                    QR
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => { Haptics.selectionAsync(); setActiveTab(activeTab === "adminpodcast" ? "rooms" : "adminpodcast"); }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 5,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: activeTab === "adminpodcast" ? "#7C3AED" : theme.border,
                    backgroundColor: activeTab === "adminpodcast" ? "#7C3AED" : "transparent",
                  }}
                >
                  <Text style={{ fontSize: 12, fontFamily: "Inter_500Medium", color: activeTab === "adminpodcast" ? "#FFFFFF" : theme.textMuted }}>
                    Podcast
                  </Text>
                </Pressable>
              </>
            )}
            {!isAdmin && (
              <Pressable
                onPress={() => { Haptics.selectionAsync(); setActiveTab(activeTab === "mybookings" ? "rooms" : "mybookings"); }}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 5,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderColor: activeTab === "mybookings" ? theme.primary : theme.border,
                  backgroundColor: activeTab === "mybookings" ? theme.primary : "transparent",
                }}
              >
                <Text style={{ fontSize: 12, fontFamily: "Inter_500Medium", color: activeTab === "mybookings" ? "#FFFFFF" : theme.textMuted }}>
                  Mine bookinger
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Month tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4, paddingHorizontal: 2 }} style={{ marginBottom: 8 }}>
          {navMonths.map((m, idx) => {
            const isSelected = selectedMonthOffset === idx;
            return (
              <Pressable
                key={idx}
                onPress={() => handleMonthSelect(idx)}
                style={[styles.monthPill, { backgroundColor: isSelected ? theme.primary : theme.backgroundSecondary }]}
              >
                <Text style={[styles.monthPillText, { color: isSelected ? "#FFFFFF" : theme.textMuted }]}>
                  {m.label.charAt(0).toUpperCase() + m.label.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>


        {/* Date picker */}
        <ScrollView ref={dateScrollRef} horizontal showsHorizontalScrollIndicator={false} style={styles.datePicker} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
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

      </View>

      {activeTab === "rooms" && (
        <View style={{ flex: 1 }}>
          {/* Room chip selector */}
          <View style={[styles.chipRow, { borderBottomColor: theme.border }]}>
            {rooms.map(room => {
              const isActive = selectedRoomId === room.id;
              const walkinActive = isRoomWalkinActive(room.id);
              const bookedNow = isRoomBookedNow(room.id);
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
                  {walkinActive && (
                    <View style={{
                      width: 7, height: 7, borderRadius: 3.5,
                      backgroundColor: isActive ? "#86EFAC" : "#10B981",
                    }} />
                  )}
                  {!walkinActive && bookedNow && (
                    <View style={{
                      width: 7, height: 7, borderRadius: 3.5,
                      backgroundColor: isActive ? "#BAE6FD" : "#60A5FA",
                    }} />
                  )}
                </Pressable>
              );
            })}
          </View>

          {/* Active drop-in banner for current user */}
          {myActiveWalkin !== null && (
            <View style={{
              flexDirection: "row",
              alignItems: "center",
              backgroundColor: "#ECFDF5",
              borderBottomWidth: 1,
              borderBottomColor: "#A7F3D0",
              paddingHorizontal: 16,
              paddingVertical: 10,
              gap: 10,
            }}>
              <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: "#10B981" }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#065F46" }}>
                  Drop-in aktiv · {myActiveWalkin.roomName}
                </Text>
                <Text style={{ fontSize: 11, fontFamily: "Inter_400Regular", color: "#059669" }}>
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
                  paddingVertical: 7,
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

          {/* Booking timeline */}
          <BookingTimeline
            bookings={sortedBookings}
            walkinSessions={selectedDate.toDateString() === new Date().toDateString() ? activeWalkinForRoom : []}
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
            onRefresh={() => { queryClient.invalidateQueries({ queryKey: ["bookings", selectedRoomId, dateStr] }); refetchWalkin(); }}
            refreshing={bookingsLoading}
            currentUserId={user?.id}
            currentUserRole={user?.role}
            onDeleteBooking={setDeleteTarget}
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
      )}

      {activeTab === "mybookings" && (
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

      {activeTab === "adminqr" && (
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 100, gap: 20 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Active drop-in sessions panel */}
          <View>
            <Text style={{ fontSize: 18, fontFamily: "Inter_700Bold", color: theme.text, marginBottom: 10 }}>
              Aktive drop-in sessions
            </Text>
            {walkinSessions.length === 0 ? (
              <View style={{
                backgroundColor: theme.backgroundCard,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: theme.border,
                padding: 16,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
              }}>
                <Feather name="users" size={18} color={theme.textMuted} />
                <Text style={{ fontSize: 14, fontFamily: "Inter_400Regular", color: theme.textMuted }}>
                  Ingen aktive drop-in sessions
                </Text>
              </View>
            ) : (
              walkinSessions.map(ws => {
                const startD = new Date(ws.startedAt);
                return (
                  <View
                    key={ws.id}
                    style={{
                      backgroundColor: "#ECFDF5",
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: "#A7F3D0",
                      padding: 14,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                      marginBottom: 8,
                    }}
                  >
                    <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: "#10B981" }} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#065F46" }}>
                        {ws.userName}
                      </Text>
                      <Text style={{ fontSize: 12, fontFamily: "Inter_400Regular", color: "#059669" }}>
                        {ws.roomName} · siden kl. {startD.getHours().toString().padStart(2, "0")}:{startD.getMinutes().toString().padStart(2, "0")}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        endWalkinMutation.mutate(ws.id);
                      }}
                      disabled={endWalkinMutation.isPending}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        backgroundColor: "#10B981",
                        borderRadius: 20,
                      }}
                    >
                      <Text style={{ fontSize: 12, fontFamily: "Inter_600SemiBold", color: "#FFFFFF" }}>
                        Afslut
                      </Text>
                    </Pressable>
                  </View>
                );
              })
            )}
          </View>

          <Text style={{ fontSize: 18, fontFamily: "Inter_700Bold", color: theme.text, marginBottom: 0 }}>
            Drop-in QR Koder
          </Text>
          <Text style={{ fontSize: 14, fontFamily: "Inter_400Regular", color: theme.textMuted, marginBottom: 0 }}>
            Print disse koder og hæng dem op i hvert mødelokale.
          </Text>
          {rooms.filter(r => r.type === "meeting").map(room => (
            <View
              key={room.id}
              style={{
                backgroundColor: theme.backgroundCard,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: theme.border,
                padding: 20,
                alignItems: "center",
                gap: 12,
              }}
            >
              <Text style={{ fontSize: 16, fontFamily: "Inter_700Bold", color: theme.text }}>{room.name}</Text>
              <View style={{ backgroundColor: "#FFFFFF", padding: 14, borderRadius: 12 }}>
                <QRCodeWrapper
                  value={`wecowork://walkin?roomId=${room.id}`}
                  size={160}
                />
              </View>
              <Text style={{ fontSize: 11, fontFamily: "Inter_400Regular", color: theme.textMuted, textAlign: "center" }}>
                {`wecowork://walkin?roomId=${room.id}`}
              </Text>
            </View>
          ))}
        </ScrollView>
      )}

      {activeTab === "adminpodcast" && (
        <View style={{ flex: 1 }}>
          {/* Admin Podcast Payments Panel */}
          <View style={{ flexDirection: "row", paddingHorizontal: 20, paddingTop: 14, gap: 8 }}>
            <Pressable
              onPress={() => setShowUnpaidOnly(false)}
              style={{
                paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1,
                borderColor: !showUnpaidOnly ? "#7C3AED" : theme.border,
                backgroundColor: !showUnpaidOnly ? "#7C3AED" : "transparent",
              }}
            >
              <Text style={{ fontSize: 12, fontFamily: "Inter_600SemiBold", color: !showUnpaidOnly ? "#FFFFFF" : theme.textMuted }}>Alle</Text>
            </Pressable>
            <Pressable
              onPress={() => setShowUnpaidOnly(true)}
              style={{
                paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1,
                borderColor: showUnpaidOnly ? "#D97706" : theme.border,
                backgroundColor: showUnpaidOnly ? "#FEF3C7" : "transparent",
              }}
            >
              <Text style={{ fontSize: 12, fontFamily: "Inter_600SemiBold", color: showUnpaidOnly ? "#D97706" : theme.textMuted }}>
                {`Ubetalt${podcastPayments.filter(b => b.paymentStatus === "unpaid").length > 0 ? ` (${podcastPayments.filter(b => b.paymentStatus === "unpaid").length})` : ""}`}
              </Text>
            </Pressable>
          </View>
          <FlatList
            data={showUnpaidOnly ? podcastPayments.filter(b => b.paymentStatus === "unpaid") : podcastPayments}
            keyExtractor={b => String(b.id)}
            contentContainerStyle={{ padding: 20, paddingTop: 12, paddingBottom: bottomPad + 100, gap: 10 }}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={false} onRefresh={refetchPodcastPayments} tintColor="#7C3AED" />}
            ListEmptyComponent={() => (
              <View style={[styles.emptyBox, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
                <Feather name="mic" size={32} color={theme.textMuted} />
                <Text style={[styles.emptyText, { color: theme.textMuted }]}>
                  {showUnpaidOnly ? "Ingen ubetalte podcast-bookinger" : "Ingen podcast-bookinger endnu"}
                </Text>
              </View>
            )}
            renderItem={({ item: ppItem }) => {
              const ppStart = new Date(ppItem.startTime);
              const ppEnd = new Date(ppItem.endTime);
              const ppIsPaid = ppItem.paymentStatus === "paid";
              return (
                <View style={[styles.bookingItem, { backgroundColor: theme.backgroundCard, borderColor: theme.border, flexDirection: "column", alignItems: "stretch" }]}>
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <View style={[styles.bookingTimeBar, { backgroundColor: ppIsPaid ? "#D1FAE5" : "#FEF3C7" }]}>
                      <Text style={[styles.bookingTime, { color: ppIsPaid ? "#059669" : "#D97706" }]}>
                        {ppStart.getHours().toString().padStart(2, "0")}:{ppStart.getMinutes().toString().padStart(2, "0")}
                      </Text>
                      <Feather name="arrow-right" size={12} color={ppIsPaid ? "#059669" : "#D97706"} />
                      <Text style={[styles.bookingTime, { color: ppIsPaid ? "#059669" : "#D97706" }]}>
                        {ppEnd.getHours().toString().padStart(2, "0")}:{ppEnd.getMinutes().toString().padStart(2, "0")}
                      </Text>
                    </View>
                    <View style={styles.bookingInfo}>
                      <Text style={[styles.bookingTitle, { color: theme.text }]}>{ppItem.title}</Text>
                      <Text style={[styles.bookingRoom, { color: theme.textMuted }]}>{ppItem.userName}</Text>
                      <Text style={[styles.bookingRoom, { color: theme.textMuted }]}>
                        {ppStart.toLocaleDateString("da-DK", { weekday: "short", day: "numeric", month: "short" })}
                      </Text>
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 4 }}>
                      {!!ppItem.totalCost && (
                        <Text style={{ fontSize: 13, fontFamily: "Inter_700Bold", color: theme.text }}>
                          {Math.round(ppItem.totalCost)} kr.
                        </Text>
                      )}
                      {ppIsPaid ? (
                        <View style={{ backgroundColor: "#D1FAE5", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 }}>
                          <Text style={{ fontSize: 11, fontFamily: "Inter_600SemiBold", color: "#059669" }}>Betalt</Text>
                        </View>
                      ) : (
                        <View style={{ backgroundColor: "#FEF3C7", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 }}>
                          <Text style={{ fontSize: 11, fontFamily: "Inter_600SemiBold", color: "#D97706" }}>Ubetalt</Text>
                        </View>
                      )}
                    </View>
                  </View>
                  {!ppIsPaid && (
                    <Pressable
                      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setMarkPaidTarget(ppItem); }}
                      style={{
                        marginTop: 10,
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                        backgroundColor: "#7C3AED",
                        borderRadius: 10,
                        paddingVertical: 9,
                      }}
                    >
                      <Feather name="check-circle" size={15} color="#FFFFFF" />
                      <Text style={{ fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#FFFFFF" }}>Marker som betalt</Text>
                    </Pressable>
                  )}
                </View>
              );
            }}
          />
        </View>
      )}

      {/* Book Modal */}
      <Modal
        visible={showBookModal}
        transparent
        animationType="none"
        onRequestClose={closeBookModal}
      >
        <Pressable style={styles.modalOverlay} onPress={closeBookModal}>
          <Animated.View
            style={[styles.modalSheet, { backgroundColor: theme.backgroundCard, transform: [{ translateY: sheetTranslateY }] }]}
          >
            <Pressable onPress={e => e.stopPropagation()}>
            {/* Drag zone: handle + title + date — drag anywhere here to dismiss */}
            <View {...modalPanResponder.panHandlers} style={{ paddingBottom: 8 }}>
              <View style={styles.cartHandle} />
              <Text style={[styles.modalTitle, { color: theme.text }]}>Book {selectedRoom?.name}</Text>
              <Text style={[styles.modalDate, { color: theme.textSecondary }]}>
                {selectedDate.toLocaleDateString("da-DK", { weekday: "long", day: "numeric", month: "long" })}
              </Text>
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
          </Animated.View>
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

      {/* Mark paid confirmation modal */}
      <Modal visible={!!markPaidTarget} transparent animationType="fade" onRequestClose={() => setMarkPaidTarget(null)}>
        <Pressable style={styles.deleteOverlay} onPress={() => setMarkPaidTarget(null)}>
          <Pressable style={[styles.deleteSheet, { backgroundColor: theme.backgroundCard }]} onPress={e => e.stopPropagation()}>
            <View style={[styles.deleteIconCircle, { backgroundColor: "#D1FAE5" }]}>
              <Feather name="check-circle" size={24} color="#059669" />
            </View>
            <Text style={[styles.deleteTitle, { color: theme.text }]}>Marker som betalt</Text>
            <Text style={[styles.deleteDesc, { color: theme.textSecondary }]}>
              Bekræft at du har modtaget betaling for{"\n"}
              <Text style={{ fontFamily: "Inter_600SemiBold" }}>{markPaidTarget?.title}</Text>
              {markPaidTarget?.totalCost ? <Text> ({Math.round(markPaidTarget.totalCost)} kr.)</Text> : null}
              {"\n"}booket af <Text style={{ fontFamily: "Inter_600SemiBold" }}>{markPaidTarget?.userName}</Text>?
            </Text>
            <View style={styles.deleteActions}>
              <Pressable
                onPress={() => setMarkPaidTarget(null)}
                style={[styles.deleteCancelBtn, { borderColor: theme.border }]}
              >
                <Text style={[styles.deleteCancelText, { color: theme.text }]}>Annuller</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (markPaidTarget) markPaidMutation.mutate(markPaidTarget.id);
                }}
                style={[styles.deleteConfirmBtn, { backgroundColor: "#059669" }]}
              >
                <Text style={styles.deleteConfirmText}>
                  {markPaidMutation.isPending ? "..." : "Ja, betalt"}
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
  headerTitle: { fontSize: 28, fontFamily: "Inter_700Bold", marginBottom: 10 },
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
  monthPill: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 20 },
  monthPillText: { fontSize: 14, fontFamily: "Inter_600SemiBold", textTransform: "capitalize" },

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
  modalDate: { fontSize: 14, fontFamily: "Inter_400Regular", marginTop: 6, marginBottom: 16 },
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
