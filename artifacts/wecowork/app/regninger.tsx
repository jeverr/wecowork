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

function isUnpaid(status: InvoiceStatus): boolean {
  return status === "pending" || status === "unpaid";
}

function isApproved(status: InvoiceStatus): boolean {
  return status === "approved" || status === "paid";
}

function fmtAmount(n: number): string {
  return n.toLocaleString("da-DK", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kr.";
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("da-DK", { day: "numeric", month: "short", year: "numeric" });
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("da-DK", { hour: "2-digit", minute: "2-digit" });
}

type SnapshotEntry = {
  purchaseId?: number;
  date?: string;
  items: { productName: string; quantity: number; unitPrice: number }[];
  amount?: number;
};

function InvoiceRow({
  inv,
  isLast,
  onPress,
  theme,
}: {
  inv: Invoice;
  isLast: boolean;
  onPress: () => void;
  theme: any;
}) {
  const isBooking = inv.type === "booking";
  const approved = isApproved(inv.status);
  const statusColor = isUnpaid(inv.status) ? "#F59E0B" : approved ? "#10B981" : "#EF4444";
  const iconColor = isBooking ? "#4A90D9" : "#1A2744";
  const iconBg = isBooking ? "#EBF4FF" : "#EEF2FF";
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.invoiceRow,
        { borderBottomColor: theme.borderLight },
        isLast && { borderBottomWidth: 0 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={[styles.invoiceIcon, { backgroundColor: iconBg }]}>
        <Feather name={isBooking ? "mic" : "shopping-bag"} size={18} color={iconColor} />
      </View>
      <View style={styles.invoiceInfo}>
        <Text style={[styles.invoiceTitle, { color: theme.text }]} numberOfLines={1}>
          {inv.title}
        </Text>
        <View style={styles.invoiceMeta}>
          <Text style={[styles.invoiceDate, { color: theme.textMuted }]}>{fmtDate(inv.date)}</Text>
          {inv.invoiceNumber && (
            <Text style={[styles.invoiceNum, { color: theme.textMuted }]}> · {inv.invoiceNumber}</Text>
          )}
        </View>
      </View>
      <View style={styles.invoiceRight}>
        <Text style={[styles.invoiceAmount, { color: theme.text }]}>{fmtAmount(inv.amount)}</Text>
        <Feather name={approved ? "check-circle" : "clock"} size={14} color={statusColor} />
      </View>
      <Feather name="chevron-right" size={15} color={theme.textMuted} style={{ marginLeft: 4 }} />
    </Pressable>
  );
}

function InvoiceSection({
  label,
  color,
  items,
  onSelect,
  theme,
}: {
  label: string;
  color: string;
  items: Invoice[];
  onSelect: (inv: Invoice) => void;
  theme: any;
}) {
  if (items.length === 0) return null;
  return (
    <View style={{ marginBottom: 16 }}>
      <View style={styles.sectionHeader}>
        <View style={[styles.sectionDot, { backgroundColor: color }]} />
        <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>{label}</Text>
        <View style={[styles.sectionCount, { backgroundColor: color + "20" }]}>
          <Text style={[styles.sectionCountText, { color }]}>{items.length}</Text>
        </View>
      </View>
      <View style={[styles.list, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
        {items.map((inv, i) => (
          <InvoiceRow
            key={inv.id}
            inv={inv}
            isLast={i === items.length - 1}
            onPress={() => onSelect(inv)}
            theme={theme}
          />
        ))}
      </View>
    </View>
  );
}

function InvoiceDetailModal({ invoice, onClose, theme }: { invoice: Invoice; onClose: () => void; theme: any }) {
  const isBooking = invoice.type === "booking";
  const { details } = invoice;
  const statusLabel = isUnpaid(invoice.status) ? "Ubetalt" : isApproved(invoice.status) ? "Godkendt" : "Afvist";
  const statusColor = isUnpaid(invoice.status) ? "#F59E0B" : isApproved(invoice.status) ? "#10B981" : "#EF4444";

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalSheet, { backgroundColor: theme.backgroundCard }]}>
          <View style={styles.modalHandle} />

          {/* Modal header */}
          <View style={styles.modalHeader}>
            <View style={[styles.modalTypeIcon, { backgroundColor: isBooking ? "#EF444415" : "#4A90D915" }]}>
              <Feather name={isBooking ? "mic" : "shopping-bag"} size={20} color={isBooking ? "#EF4444" : "#4A90D9"} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.modalTitle, { color: theme.text }]} numberOfLines={2}>{invoice.title}</Text>
              <Text style={[styles.modalDate, { color: theme.textMuted }]}>{fmtDate(invoice.date)}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.modalClose}>
              <Feather name="x" size={20} color={theme.textMuted} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Status + amount */}
            <View style={[styles.modalAmountRow, { backgroundColor: theme.background, borderColor: theme.border }]}>
              <View>
                <Text style={[styles.modalAmountLabel, { color: theme.textMuted }]}>Beløb</Text>
                <Text style={[styles.modalAmount, { color: theme.text }]}>{fmtAmount(invoice.amount)}</Text>
              </View>
              <View style={[styles.statusPill, { backgroundColor: statusColor + "20" }]}>
                <Text style={[styles.statusPillText, { color: statusColor }]}>{statusLabel}</Text>
              </View>
            </View>

            {/* Invoice number */}
            {invoice.invoiceNumber && (
              <View style={[styles.modalRow, { borderBottomColor: theme.borderLight }]}>
                <Text style={[styles.modalRowLabel, { color: theme.textMuted }]}>Fakturanr.</Text>
                <Text style={[styles.modalRowValue, { color: theme.text }]}>{invoice.invoiceNumber}</Text>
              </View>
            )}

            {/* Booking-specific details */}
            {isBooking && (
              <>
                <View style={[styles.modalRow, { borderBottomColor: theme.borderLight }]}>
                  <Text style={[styles.modalRowLabel, { color: theme.textMuted }]}>Lokale</Text>
                  <Text style={[styles.modalRowValue, { color: theme.text }]}>{details.roomName}</Text>
                </View>
                <View style={[styles.modalRow, { borderBottomColor: theme.borderLight }]}>
                  <Text style={[styles.modalRowLabel, { color: theme.textMuted }]}>Titel</Text>
                  <Text style={[styles.modalRowValue, { color: theme.text }]}>{details.bookingTitle}</Text>
                </View>
                {details.startTime && (
                  <View style={[styles.modalRow, { borderBottomColor: theme.borderLight }]}>
                    <Text style={[styles.modalRowLabel, { color: theme.textMuted }]}>Tidspunkt</Text>
                    <Text style={[styles.modalRowValue, { color: theme.text }]}>
                      {fmtDate(details.startTime)} {fmtTime(details.startTime)}–{fmtTime(details.endTime)}
                    </Text>
                  </View>
                )}
              </>
            )}

            {/* Trustbar-specific details */}
            {!isBooking && details.weekLabel && (
              <>
                <View style={[styles.modalRow, { borderBottomColor: theme.borderLight }]}>
                  <Text style={[styles.modalRowLabel, { color: theme.textMuted }]}>Periode</Text>
                  <Text style={[styles.modalRowValue, { color: theme.text }]}>{details.weekLabel}</Text>
                </View>
                {details.approvedAt && (
                  <View style={[styles.modalRow, { borderBottomColor: theme.borderLight }]}>
                    <Text style={[styles.modalRowLabel, { color: theme.textMuted }]}>Godkendt</Text>
                    <Text style={[styles.modalRowValue, { color: theme.text }]}>{fmtDate(details.approvedAt)}</Text>
                  </View>
                )}
                {/* Items */}
                {Array.isArray(details.itemsSnapshot) && details.itemsSnapshot.length > 0 && (
                  <View style={styles.itemsSection}>
                    <Text style={[styles.itemsSectionTitle, { color: theme.textMuted }]}>Indhold</Text>
                    {(details.itemsSnapshot as SnapshotEntry[]).map((entry, ei) =>
                      entry.items.map((item, ii) => (
                        <View key={`${ei}-${ii}`} style={[styles.itemRow, { borderBottomColor: theme.borderLight }]}>
                          <Text style={[styles.itemName, { color: theme.text }]}>
                            {item.productName} × {item.quantity}
                          </Text>
                          <Text style={[styles.itemPrice, { color: theme.textMuted }]}>
                            {fmtAmount(item.unitPrice * item.quantity)}
                          </Text>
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

  const params = useLocalSearchParams<{ tab?: string }>();
  const initialTab = params.tab === "podcast" ? "podcast" : "trustbar";
  const [activeTab, setActiveTab] = useState<"trustbar" | "podcast">(initialTab);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  const { data: invoices = [], isLoading, refetch } = useQuery<Invoice[]>({
    queryKey: ["invoices"],
    queryFn: () => apiFetch("/invoices"),
  });

  const trustbarInvoices = invoices.filter(i => i.type === "trustbar");
  const podcastInvoices = invoices.filter(i => i.type === "booking");
  const displayed = activeTab === "trustbar" ? trustbarInvoices : podcastInvoices;
  const displayedUnpaid = displayed.filter(i => isUnpaid(i.status));
  const displayedPaid = displayed.filter(i => isApproved(i.status));

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: topPad, paddingBottom: bottomPad + 24 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={theme.textMuted} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Feather name="arrow-left" size={22} color={theme.text} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Regninger</Text>
          <View style={{ width: 30 }} />
        </View>

        {/* Tab chips */}
        <View style={styles.tabs}>
          <Pressable
            onPress={() => setActiveTab("trustbar")}
            style={[
              styles.tab,
              {
                backgroundColor: activeTab === "trustbar" ? "#1A2744" : theme.backgroundCard,
                borderColor: activeTab === "trustbar" ? "#1A2744" : theme.border,
              },
            ]}
          >
            <Feather name="shopping-bag" size={15} color={activeTab === "trustbar" ? "#fff" : theme.textMuted} />
            <Text style={[styles.tabText, { color: activeTab === "trustbar" ? "#fff" : theme.textMuted }]}>
              Trustbar
            </Text>
            {trustbarInvoices.length > 0 && (
              <View style={[styles.tabBadge, { backgroundColor: activeTab === "trustbar" ? "rgba(255,255,255,0.2)" : "#1A274420" }]}>
                <Text style={[styles.tabBadgeText, { color: activeTab === "trustbar" ? "#fff" : "#1A2744" }]}>
                  {trustbarInvoices.length}
                </Text>
              </View>
            )}
          </Pressable>

          <Pressable
            onPress={() => setActiveTab("podcast")}
            style={[
              styles.tab,
              {
                backgroundColor: activeTab === "podcast" ? "#4A90D9" : theme.backgroundCard,
                borderColor: activeTab === "podcast" ? "#4A90D9" : theme.border,
              },
            ]}
          >
            <Feather name="mic" size={15} color={activeTab === "podcast" ? "#fff" : theme.textMuted} />
            <Text style={[styles.tabText, { color: activeTab === "podcast" ? "#fff" : theme.textMuted }]}>
              Podcast
            </Text>
            {podcastInvoices.length > 0 && (
              <View style={[styles.tabBadge, { backgroundColor: activeTab === "podcast" ? "rgba(255,255,255,0.2)" : "#4A90D920" }]}>
                <Text style={[styles.tabBadgeText, { color: activeTab === "podcast" ? "#fff" : "#4A90D9" }]}>
                  {podcastInvoices.length}
                </Text>
              </View>
            )}
          </Pressable>
        </View>

        {/* Invoice list */}
        {displayed.length === 0 ? (
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: theme.backgroundCard }]}>
              <Feather name={activeTab === "trustbar" ? "shopping-bag" : "mic"} size={32} color={theme.textMuted} />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {activeTab === "trustbar" ? "Ingen Trustbar-regninger" : "Ingen podcast-regninger"}
            </Text>
            <Text style={[styles.emptySub, { color: theme.textMuted }]}>
              {activeTab === "trustbar"
                ? "Du har ingen Trustbar-opgørelser endnu."
                : "Du har ingen podcast-bookinger med betaling endnu."}
            </Text>
          </View>
        ) : (
          <>
            <InvoiceSection
              label="Afventer"
              color="#F59E0B"
              items={displayedUnpaid}
              onSelect={setSelectedInvoice}
              theme={theme}
            />
            <InvoiceSection
              label="Betalt"
              color="#10B981"
              items={displayedPaid}
              onSelect={setSelectedInvoice}
              theme={theme}
            />
          </>
        )}
      </ScrollView>

      {selectedInvoice && (
        <InvoiceDetailModal
          invoice={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
          theme={theme}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 20 },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 18, fontFamily: "Inter_700Bold" },

  tabs: { flexDirection: "row", gap: 10, marginBottom: 20 },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    gap: 8,
  },
  tabText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  tabBadge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  tabBadgeText: { fontSize: 12, fontFamily: "Inter_700Bold" },

  empty: { alignItems: "center", paddingVertical: 56 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  emptyTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold", marginBottom: 8 },
  emptySub: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20, paddingHorizontal: 20 },

  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 },
  sectionDot: { width: 7, height: 7, borderRadius: 4 },
  sectionLabel: { fontSize: 12, fontFamily: "Inter_600SemiBold", textTransform: "uppercase", letterSpacing: 0.6, flex: 1 },
  sectionCount: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  sectionCountText: { fontSize: 11, fontFamily: "Inter_700Bold" },

  list: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  invoiceRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  invoiceIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  invoiceInfo: { flex: 1 },
  invoiceTitle: { fontSize: 14, fontFamily: "Inter_500Medium", marginBottom: 3 },
  invoiceMeta: { flexDirection: "row", alignItems: "center" },
  invoiceDate: { fontSize: 12, fontFamily: "Inter_400Regular" },
  invoiceNum: { fontSize: 12, fontFamily: "Inter_400Regular" },
  invoiceRight: { alignItems: "flex-end", gap: 4 },
  invoiceAmount: { fontSize: 14, fontFamily: "Inter_700Bold" },

  // Modal
  modalOverlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.45)" },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "85%",
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#00000030",
    alignSelf: "center",
    marginBottom: 20,
  },
  modalHeader: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 20 },
  modalTypeIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  modalTitle: { fontSize: 16, fontFamily: "Inter_700Bold", lineHeight: 22, flex: 1 },
  modalDate: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  modalClose: { padding: 4 },

  modalAmountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 16,
  },
  modalAmountLabel: { fontSize: 12, fontFamily: "Inter_400Regular", marginBottom: 4 },
  modalAmount: { fontSize: 24, fontFamily: "Inter_700Bold" },
  statusPill: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6 },
  statusPillText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },

  modalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  modalRowLabel: { fontSize: 14, fontFamily: "Inter_400Regular" },
  modalRowValue: { fontSize: 14, fontFamily: "Inter_500Medium", flex: 1, textAlign: "right" },

  itemsSection: { marginTop: 16 },
  itemsSectionTitle: { fontSize: 12, fontFamily: "Inter_600SemiBold", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 },
  itemRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 10, borderBottomWidth: 1 },
  itemName: { fontSize: 14, fontFamily: "Inter_400Regular" },
  itemPrice: { fontSize: 14, fontFamily: "Inter_500Medium" },
});
