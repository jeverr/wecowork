import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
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
function isPaid(s: InvoiceStatus)   { return s === "approved" || s === "paid"; }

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
  purchaseId?: number;
  date?: string;
  items: { productName: string; quantity: number; unitPrice: number }[];
  amount?: number;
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

type Section = {
  categoryIcon: "shopping-bag" | "mic";
  categoryLabel: string;
  categoryColor: string;
  categoryBg: string;
  statusLabel: string;
  statusColor: string;
  items: Invoice[];
};

export default function RegningerScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;

  const [selected, setSelected] = useState<Invoice | null>(null);

  const { data: invoices = [], isLoading, refetch } = useQuery<Invoice[]>({
    queryKey: ["invoices"],
    queryFn: () => apiFetch("/invoices"),
  });

  const sections: Section[] = [
    {
      categoryIcon: "shopping-bag",
      categoryLabel: "Trustbar",
      categoryColor: "#1A2744",
      categoryBg: "#EEF2FF",
      statusLabel: "Afventer",
      statusColor: "#F59E0B",
      items: invoices.filter(i => i.type === "trustbar" && isUnpaid(i.status)),
    },
    {
      categoryIcon: "shopping-bag",
      categoryLabel: "Trustbar",
      categoryColor: "#1A2744",
      categoryBg: "#EEF2FF",
      statusLabel: "Betalt",
      statusColor: "#10B981",
      items: invoices.filter(i => i.type === "trustbar" && isPaid(i.status)),
    },
    {
      categoryIcon: "mic",
      categoryLabel: "Podcast",
      categoryColor: "#4A90D9",
      categoryBg: "#EBF4FF",
      statusLabel: "Afventer",
      statusColor: "#F59E0B",
      items: invoices.filter(i => i.type === "booking" && isUnpaid(i.status)),
    },
    {
      categoryIcon: "mic",
      categoryLabel: "Podcast",
      categoryColor: "#4A90D9",
      categoryBg: "#EBF4FF",
      statusLabel: "Betalt",
      statusColor: "#10B981",
      items: invoices.filter(i => i.type === "booking" && isPaid(i.status)),
    },
  ].filter(sec => sec.items.length > 0);

  return (
    <View style={[s.container, { backgroundColor: theme.background }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad, paddingBottom: bottomPad + 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={theme.textMuted} />}
      >
        {/* Header */}
        <View style={[s.header, { borderBottomColor: theme.borderLight }]}>
          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Feather name="arrow-left" size={22} color={theme.text} />
          </Pressable>
          <Text style={[s.headerTitle, { color: theme.text }]}>Regninger</Text>
          <View style={{ width: 22 }} />
        </View>

        {invoices.length === 0 && !isLoading ? (
          <View style={s.emptyWrap}>
            <Feather name="file-text" size={40} color={theme.textMuted} />
            <Text style={[s.emptyText, { color: theme.textMuted }]}>Ingen regninger endnu</Text>
          </View>
        ) : (
          sections.map((sec, si) => (
            <View key={si}>
              {/* Section header */}
              <View style={[s.secHeader, { backgroundColor: theme.backgroundCard, borderTopColor: theme.borderLight, borderBottomColor: theme.borderLight }]}>
                <View style={[s.secIcon, { backgroundColor: sec.categoryBg }]}>
                  <Feather name={sec.categoryIcon} size={13} color={sec.categoryColor} />
                </View>
                <Text style={[s.secCategory, { color: theme.text }]}>{sec.categoryLabel}</Text>
                <Text style={[s.secDivider, { color: theme.textMuted }]}>·</Text>
                <View style={[s.secStatusDot, { backgroundColor: sec.statusColor }]} />
                <Text style={[s.secStatus, { color: theme.textSecondary }]}>{sec.statusLabel}</Text>
                <View style={[s.secBadge, { backgroundColor: sec.statusColor + "20" }]}>
                  <Text style={[s.secBadgeText, { color: sec.statusColor }]}>{sec.items.length}</Text>
                </View>
              </View>

              {/* Rows */}
              {sec.items.map((inv, ii) => (
                <Pressable
                  key={inv.id}
                  onPress={() => setSelected(inv)}
                  style={({ pressed }) => [
                    s.row,
                    { borderBottomColor: theme.borderLight },
                    ii === sec.items.length - 1 && { borderBottomWidth: 0 },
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
                      color={sec.statusColor}
                      style={{ marginTop: 3 }}
                    />
                  </View>
                  <Feather name="chevron-right" size={15} color={theme.textMuted} style={{ marginLeft: 8 }} />
                </Pressable>
              ))}

              {/* Spacer between sections */}
              <View style={{ height: 20 }} />
            </View>
          ))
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
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: { fontSize: 17, fontFamily: "Inter_700Bold" },

  emptyWrap: { alignItems: "center", paddingTop: 80, gap: 12 },
  emptyText: { fontSize: 15, fontFamily: "Inter_400Regular" },

  secHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  secIcon: { width: 22, height: 22, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  secCategory: { fontSize: 13, fontFamily: "Inter_700Bold" },
  secDivider: { fontSize: 13 },
  secStatusDot: { width: 6, height: 6, borderRadius: 3 },
  secStatus: { fontSize: 13, fontFamily: "Inter_500Medium", flex: 1 },
  secBadge: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  secBadgeText: { fontSize: 11, fontFamily: "Inter_700Bold" },

  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLeft: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 14, fontFamily: "Inter_500Medium" },
  rowDate: { fontSize: 12, fontFamily: "Inter_400Regular" },
  rowRight: { alignItems: "flex-end", gap: 2 },
  rowAmount: { fontSize: 14, fontFamily: "Inter_700Bold" },

  // Detail modal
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
