import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { apiFetch } from "@/lib/api";

type InvoiceStatus = "pending" | "approved" | "rejected" | "unpaid" | "paid";
type Category = "trustbar" | "podcast";
type StatusFilter = "afventer" | "betalt";

interface Invoice {
  id: string;
  type: "trustbar" | "booking";
  title: string;
  amount: number;
  status: InvoiceStatus;
  invoiceNumber: string | null;
  date: string;
  details: Record<string, any>;
}

function isUnpaid(s: InvoiceStatus) { return s === "pending" || s === "unpaid"; }
function isPaid(s: InvoiceStatus) { return s === "approved" || s === "paid"; }

function fmtAmount(n: number) {
  return n.toLocaleString("da-DK", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kr.";
}
function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("da-DK", { day: "numeric", month: "short", year: "numeric" });
}
function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("da-DK", { hour: "2-digit", minute: "2-digit" });
}

type SnapshotEntry = {
  items: { productName: string; quantity: number; unitPrice: number }[];
};

function DetailModal({ inv, onClose, theme }: { inv: Invoice; onClose: () => void; theme: any }) {
  const isBooking = inv.type === "booking";
  const { details } = inv;
  const paid = isPaid(inv.status);
  const statusLabel = isUnpaid(inv.status) ? "Afventer" : paid ? "Betalt" : "Afvist";
  const statusColor = isUnpaid(inv.status) ? "#F59E0B" : paid ? "#10B981" : "#EF4444";

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <View style={s.overlay}>
        <View style={[s.sheet, { backgroundColor: theme.backgroundCard }]}>
          <View style={s.handle} />
          <View style={s.sheetHeader}>
            <View style={[s.sheetIcon, { backgroundColor: isBooking ? "#EBF4FF" : "#EEF2FF" }]}>
              <Feather name={isBooking ? "mic" : "shopping-bag"} size={20} color={isBooking ? "#4A90D9" : "#1A2744"} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.sheetTitle, { color: theme.text }]} numberOfLines={2}>{inv.title}</Text>
              <Text style={[s.sheetSub, { color: theme.textMuted }]}>{fmtDate(inv.date)}</Text>
            </View>
            <Pressable onPress={onClose} style={s.closeBtn}>
              <Feather name="x" size={20} color={theme.textMuted} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={[s.amountBox, { backgroundColor: theme.background, borderColor: theme.border }]}>
              <View>
                <Text style={[s.amountLabel, { color: theme.textMuted }]}>Beløb</Text>
                <Text style={[s.amountVal, { color: theme.text }]}>{fmtAmount(inv.amount)}</Text>
              </View>
              <View style={[s.statusPill, { backgroundColor: statusColor + "20" }]}>
                <Text style={[s.statusPillText, { color: statusColor }]}>{statusLabel}</Text>
              </View>
            </View>

            {inv.invoiceNumber && (
              <View style={[s.detailRow, { borderBottomColor: theme.borderLight }]}>
                <Text style={[s.detailLabel, { color: theme.textMuted }]}>Fakturanr.</Text>
                <Text style={[s.detailVal, { color: theme.text }]}>{inv.invoiceNumber}</Text>
              </View>
            )}

            {isBooking && (
              <>
                <View style={[s.detailRow, { borderBottomColor: theme.borderLight }]}>
                  <Text style={[s.detailLabel, { color: theme.textMuted }]}>Lokale</Text>
                  <Text style={[s.detailVal, { color: theme.text }]}>{details.roomName}</Text>
                </View>
                <View style={[s.detailRow, { borderBottomColor: theme.borderLight }]}>
                  <Text style={[s.detailLabel, { color: theme.textMuted }]}>Titel</Text>
                  <Text style={[s.detailVal, { color: theme.text }]}>{details.bookingTitle}</Text>
                </View>
                {details.startTime && (
                  <View style={[s.detailRow, { borderBottomColor: theme.borderLight }]}>
                    <Text style={[s.detailLabel, { color: theme.textMuted }]}>Tidspunkt</Text>
                    <Text style={[s.detailVal, { color: theme.text }]}>
                      {fmtDate(details.startTime)} {fmtTime(details.startTime)}–{fmtTime(details.endTime)}
                    </Text>
                  </View>
                )}
              </>
            )}

            {!isBooking && details.weekLabel && (
              <>
                <View style={[s.detailRow, { borderBottomColor: theme.borderLight }]}>
                  <Text style={[s.detailLabel, { color: theme.textMuted }]}>Periode</Text>
                  <Text style={[s.detailVal, { color: theme.text }]}>{details.weekLabel}</Text>
                </View>
                {Array.isArray(details.itemsSnapshot) && details.itemsSnapshot.length > 0 && (
                  <View style={{ marginTop: 12 }}>
                    <Text style={[s.itemsTitle, { color: theme.textMuted }]}>Indhold</Text>
                    {(details.itemsSnapshot as SnapshotEntry[]).map((entry, ei) =>
                      entry.items.map((item, ii) => (
                        <View key={`${ei}-${ii}`} style={[s.itemRow, { borderBottomColor: theme.borderLight }]}>
                          <Text style={[s.itemName, { color: theme.text }]}>{item.productName} × {item.quantity}</Text>
                          <Text style={[s.itemPrice, { color: theme.textMuted }]}>{fmtAmount(item.unitPrice * item.quantity)}</Text>
                        </View>
                      ))
                    )}
                  </View>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export default function RegningerScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;

  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initialCategory: Category | null =
    tab === "trustbar" ? "trustbar" : tab === "podcast" ? "podcast" : null;

  const [category, setCategory] = useState<Category | null>(initialCategory);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("afventer");
  const [selected, setSelected] = useState<Invoice | null>(null);

  const { data: invoices = [], isLoading, refetch } = useQuery<Invoice[]>({
    queryKey: ["invoices"],
    queryFn: () => apiFetch("/invoices"),
  });

  const trustbarAll = invoices.filter(i => i.type === "trustbar");
  const podcastAll = invoices.filter(i => i.type === "booking");

  const trustbarAfventer = trustbarAll.filter(i => isUnpaid(i.status));
  const trustbarBetalt = trustbarAll.filter(i => isPaid(i.status));
  const podcastAfventer = podcastAll.filter(i => isUnpaid(i.status));
  const podcastBetalt = podcastAll.filter(i => isPaid(i.status));

  const currentList =
    category === "trustbar"
      ? statusFilter === "afventer" ? trustbarAfventer : trustbarBetalt
      : category === "podcast"
      ? statusFilter === "afventer" ? podcastAfventer : podcastBetalt
      : [];

  const afventerCount = category === "trustbar" ? trustbarAfventer.length : podcastAfventer.length;
  const betaltCount = category === "trustbar" ? trustbarBetalt.length : podcastBetalt.length;

  function openCategory(cat: Category) {
    setCategory(cat);
    setStatusFilter("afventer");
    setSelected(null);
  }

  function goBack() {
    if (category && initialCategory === null) {
      setCategory(null);
    } else {
      router.back();
    }
  }

  const headerTitle = category === "trustbar" ? "Denne uges regning" : category === "podcast" ? "Podcast" : "Regninger";

  return (
    <View style={[s.container, { backgroundColor: theme.background }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad, paddingBottom: bottomPad + 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          category === null
            ? <RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={theme.textMuted} />
            : undefined
        }
      >
        {/* Header */}
        <View style={s.header}>
          <Pressable onPress={goBack} hitSlop={12} style={s.backBtn}>
            <Feather name="arrow-left" size={22} color={theme.text} />
          </Pressable>
          <Text style={[s.headerTitle, { color: theme.text }]}>{headerTitle}</Text>
          <View style={{ width: 34 }} />
        </View>

        {/* ── Level 1: Kategori-valg ── */}
        {category === null && (
          <View style={s.categoryList}>
            <Pressable
              onPress={() => openCategory("trustbar")}
              style={({ pressed }) => [s.categoryCard, { backgroundColor: theme.backgroundCard, borderColor: theme.border }, pressed && { opacity: 0.75 }]}
            >
              <View style={[s.categoryCardIcon, { backgroundColor: "#EEF2FF" }]}>
                <Feather name="shopping-bag" size={22} color="#1A2744" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.categoryCardTitle, { color: theme.text }]}>Trustbar</Text>
                <Text style={[s.categoryCardSub, { color: theme.textMuted }]}>
                  {trustbarAfventer.length > 0
                    ? `${trustbarAfventer.length} afventer`
                    : trustbarBetalt.length > 0
                    ? `${trustbarBetalt.length} betalt`
                    : "Ingen regninger"}
                </Text>
              </View>
              {trustbarAfventer.length > 0 && (
                <View style={[s.categoryBadge, { backgroundColor: "#FEF3C7" }]}>
                  <Text style={[s.categoryBadgeText, { color: "#D97706" }]}>{trustbarAfventer.length}</Text>
                </View>
              )}
              <Feather name="chevron-right" size={18} color={theme.textMuted} />
            </Pressable>

            <Pressable
              onPress={() => openCategory("podcast")}
              style={({ pressed }) => [s.categoryCard, { backgroundColor: theme.backgroundCard, borderColor: theme.border }, pressed && { opacity: 0.75 }]}
            >
              <View style={[s.categoryCardIcon, { backgroundColor: "#EBF4FF" }]}>
                <Feather name="mic" size={22} color="#4A90D9" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.categoryCardTitle, { color: theme.text }]}>Podcast</Text>
                <Text style={[s.categoryCardSub, { color: theme.textMuted }]}>
                  {podcastAfventer.length > 0
                    ? `${podcastAfventer.length} afventer`
                    : podcastBetalt.length > 0
                    ? `${podcastBetalt.length} betalt`
                    : "Ingen regninger"}
                </Text>
              </View>
              {podcastAfventer.length > 0 && (
                <View style={[s.categoryBadge, { backgroundColor: "#FEF3C7" }]}>
                  <Text style={[s.categoryBadgeText, { color: "#D97706" }]}>{podcastAfventer.length}</Text>
                </View>
              )}
              <Feather name="chevron-right" size={18} color={theme.textMuted} />
            </Pressable>
          </View>
        )}

        {/* ── Level 2: Status-filter + liste ── */}
        {category !== null && (
          <View style={{ paddingHorizontal: 20 }}>
            {/* Afventer / Betalt knapper */}
            <View style={s.filterRow}>
              <Pressable
                onPress={() => setStatusFilter("afventer")}
                style={[
                  s.filterBtn,
                  { borderColor: statusFilter === "afventer" ? "#F59E0B" : theme.border },
                  statusFilter === "afventer" && { backgroundColor: "#FEF3C7" },
                ]}
              >
                <Feather name="clock" size={14} color={statusFilter === "afventer" ? "#D97706" : theme.textMuted} />
                <Text style={[s.filterBtnText, { color: statusFilter === "afventer" ? "#D97706" : theme.textMuted }]}>
                  Ubetalt
                </Text>
                {afventerCount > 0 && (
                  <View style={[s.filterBadge, { backgroundColor: statusFilter === "afventer" ? "#D9770630" : theme.borderLight }]}>
                    <Text style={[s.filterBadgeText, { color: statusFilter === "afventer" ? "#D97706" : theme.textMuted }]}>
                      {afventerCount}
                    </Text>
                  </View>
                )}
              </Pressable>

              <Pressable
                onPress={() => setStatusFilter("betalt")}
                style={[
                  s.filterBtn,
                  { borderColor: statusFilter === "betalt" ? "#10B981" : theme.border },
                  statusFilter === "betalt" && { backgroundColor: "#ECFDF5" },
                ]}
              >
                <Feather name="check-circle" size={14} color={statusFilter === "betalt" ? "#10B981" : theme.textMuted} />
                <Text style={[s.filterBtnText, { color: statusFilter === "betalt" ? "#10B981" : theme.textMuted }]}>
                  Betalt
                </Text>
                {betaltCount > 0 && (
                  <View style={[s.filterBadge, { backgroundColor: statusFilter === "betalt" ? "#10B98130" : theme.borderLight }]}>
                    <Text style={[s.filterBadgeText, { color: statusFilter === "betalt" ? "#10B981" : theme.textMuted }]}>
                      {betaltCount}
                    </Text>
                  </View>
                )}
              </Pressable>
            </View>

            {/* Liste */}
            {currentList.length === 0 ? (
              <View style={s.emptyWrap}>
                <Feather name={statusFilter === "afventer" ? "clock" : "check-circle"} size={36} color={theme.textMuted} />
                <Text style={[s.emptyText, { color: theme.textMuted }]}>
                  {statusFilter === "afventer" ? "Ingen ubetalte regninger" : "Ingen betalte regninger"}
                </Text>
              </View>
            ) : (
              <View style={[s.list, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
                {currentList.map((inv, i) => (
                  <Pressable
                    key={inv.id}
                    onPress={() => setSelected(inv)}
                    style={({ pressed }) => [
                      s.row,
                      { borderBottomColor: theme.borderLight },
                      i === currentList.length - 1 && { borderBottomWidth: 0 },
                      pressed && { opacity: 0.65 },
                    ]}
                  >
                    <View style={s.rowLeft}>
                      <Text style={[s.rowTitle, { color: theme.text }]} numberOfLines={1}>{inv.title}</Text>
                      <Text style={[s.rowDate, { color: theme.textMuted }]}>{fmtDate(inv.date)}</Text>
                    </View>
                    <View style={s.rowRight}>
                      <Text style={[s.rowAmount, { color: theme.text }]}>{fmtAmount(inv.amount)}</Text>
                      <Feather
                        name={isPaid(inv.status) ? "check-circle" : "clock"}
                        size={13}
                        color={isPaid(inv.status) ? "#10B981" : "#F59E0B"}
                        style={{ marginTop: 3 }}
                      />
                    </View>
                    <Feather name="chevron-right" size={15} color={theme.textMuted} style={{ marginLeft: 8 }} />
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {selected && <DetailModal inv={selected} onClose={() => setSelected(null)} theme={theme} />}
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1 },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    marginBottom: 8,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },

  categoryList: { paddingHorizontal: 20, gap: 14 },
  categoryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
  },
  categoryCardIcon: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  categoryCardTitle: { fontSize: 17, fontFamily: "Inter_700Bold", marginBottom: 3 },
  categoryCardSub: { fontSize: 13, fontFamily: "Inter_400Regular" },
  categoryBadge: { borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4, marginRight: 4 },
  categoryBadgeText: { fontSize: 13, fontFamily: "Inter_700Bold" },

  filterRow: { flexDirection: "row", gap: 12, marginBottom: 20 },
  filterBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  filterBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  filterBadge: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  filterBadgeText: { fontSize: 11, fontFamily: "Inter_700Bold" },

  emptyWrap: { alignItems: "center", paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },

  list: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  rowLeft: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 14, fontFamily: "Inter_500Medium" },
  rowDate: { fontSize: 12, fontFamily: "Inter_400Regular" },
  rowRight: { alignItems: "flex-end", gap: 2 },
  rowAmount: { fontSize: 14, fontFamily: "Inter_700Bold" },

  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: "85%" },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#00000030", alignSelf: "center", marginBottom: 20 },
  sheetHeader: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 20 },
  sheetIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  sheetTitle: { fontSize: 16, fontFamily: "Inter_700Bold", lineHeight: 22 },
  sheetSub: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  closeBtn: { padding: 4 },
  amountBox: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    padding: 16, borderRadius: 14, borderWidth: 1, marginBottom: 16,
  },
  amountLabel: { fontSize: 12, fontFamily: "Inter_400Regular", marginBottom: 4 },
  amountVal: { fontSize: 24, fontFamily: "Inter_700Bold" },
  statusPill: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6 },
  statusPillText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  detailRow: {
    flexDirection: "row", justifyContent: "space-between",
    paddingVertical: 12, borderBottomWidth: 1,
  },
  detailLabel: { fontSize: 14, fontFamily: "Inter_400Regular" },
  detailVal: { fontSize: 14, fontFamily: "Inter_500Medium", flex: 1, textAlign: "right" },
  itemsTitle: { fontSize: 12, fontFamily: "Inter_600SemiBold", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 },
  itemRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 10, borderBottomWidth: 1 },
  itemName: { fontSize: 14, fontFamily: "Inter_400Regular" },
  itemPrice: { fontSize: 14, fontFamily: "Inter_500Medium" },
});
