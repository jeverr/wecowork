import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import React, { useState } from "react";
import {
  FlatList,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { WecoButton } from "@/components/ui/WecoButton";

interface Product {
  id: number;
  name: string;
  description?: string;
  price: number;
  category?: string;
  imageUrl?: string | null;
  stock: number;
  isAvailable: boolean;
}

interface CartItem {
  product: Product;
  quantity: number;
}

type ProductListItem =
  | { type: "header"; id: string; title: string }
  | { type: "product"; id: string; product: Product };

interface WeeklyPurchase {
  id: number;
  items: Array<{ productName: string; quantity: number; unitPrice: number }>;
  totalAmount: number;
  createdAt: string;
}

interface WeeklyPayment {
  id: number;
  userId: number;
  userName?: string;
  userEmail?: string;
  weekStart: string;
  weekEnd: string;
  weekLabel: string;
  totalAmount: number;
  itemsSnapshot: Array<{
    purchaseId: number;
    date: string;
    items: Array<{ productName: string; quantity: number; unitPrice: number }>;
    amount: number;
  }>;
  status: "pending" | "approved" | "rejected";
  requestedAt: string;
  approvedAt: string | null;
}

interface CurrentWeek {
  weekStart: string;
  weekEnd: string;
  weekLabel: string;
  purchases: WeeklyPurchase[];
  totalAmount: number;
  status: "open" | "pending" | "approved" | "rejected";
  previousPayments: WeeklyPayment[];
}

export default function TrustbarScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;
  const tabBarHeight = isWeb ? 84 : 49 + insets.bottom;
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [cart, setCart] = useState<Map<number, CartItem>>(new Map());
  const [checkoutConfirm, setCheckoutConfirm] = useState(false);
  const [adminTab, setAdminTab] = useState<"products" | "payments">("products");
  const [showAdminHistory, setShowAdminHistory] = useState(false);
  const [showMarkPaidConfirm, setShowMarkPaidConfirm] = useState(false);
  const [expandedWeek, setExpandedWeek] = useState<number | null>(null);
  const [showBillSheet, setShowBillSheet] = useState(false);
  const [billSheetTab, setBillSheetTab] = useState<"current" | "previous">("current");

  // Admin: edit/create product state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCreatingProduct, setIsCreatingProduct] = useState(false);
  const [confirmDeleteProduct, setConfirmDeleteProduct] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editStock, setEditStock] = useState("0");
  const [editImageUrl, setEditImageUrl] = useState<string | null>(null);
  const [editAvailable, setEditAvailable] = useState(true);

  const queryClient = useQueryClient();

  const { data: products = [], isLoading, refetch } = useQuery<Product[]>({
    queryKey: ["products"],
    queryFn: () => apiFetch("/products"),
  });

  const { data: currentWeek, refetch: refetchWeek } = useQuery<CurrentWeek>({
    queryKey: ["weekly-current"],
    queryFn: () => apiFetch("/weekly-payments/current"),
    enabled: !isAdmin,
  });

  const { data: pendingPayments = [], refetch: refetchPending } = useQuery<WeeklyPayment[]>({
    queryKey: ["weekly-admin-pending"],
    queryFn: () => apiFetch("/weekly-payments/admin/pending"),
    enabled: isAdmin,
  });

  const { data: historyPayments = [], refetch: refetchHistory } = useQuery<WeeklyPayment[]>({
    queryKey: ["weekly-admin-history"],
    queryFn: () => apiFetch("/weekly-payments/admin/history"),
    enabled: isAdmin && showAdminHistory,
  });

  const purchaseMutation = useMutation({
    mutationFn: (items: { productId: number; quantity: number }[]) =>
      apiFetch("/purchases", { method: "POST", body: JSON.stringify({ items }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      queryClient.invalidateQueries({ queryKey: ["weekly-current"] });
      setCart(new Map());
      setCheckoutConfirm(false);
    },
  });

  const MOBILEPAY_BOX_URL = "https://qr.mobilepay.dk/box/f49bf174-4dff-46ab-a99b-e63e724798b8/pay-in";

  const markPaidMutation = useMutation({
    mutationFn: () => apiFetch("/weekly-payments/request", { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["weekly-current"] });
      setShowMarkPaidConfirm(false);
      if (Platform.OS !== "web" && currentWeek) {
        const amountInOere = Math.round(currentWeek.totalAmount * 100);
        Linking.openURL(`${MOBILEPAY_BOX_URL}?amount=${amountInOere}`).catch(() => {});
      }
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/weekly-payments/${id}/reject`, { method: "PATCH" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["weekly-admin-pending"] });
      queryClient.invalidateQueries({ queryKey: ["weekly-admin-history"] });
    },
  });

  const approveMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/weekly-payments/${id}/approve`, { method: "PATCH" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["weekly-admin-pending"] });
      queryClient.invalidateQueries({ queryKey: ["weekly-admin-history"] });
    },
  });

  const editMutation = useMutation({
    mutationFn: (data: { id: number; name: string; description: string; price: number; category: string; stock: number; imageUrl: string | null; isAvailable: boolean }) =>
      apiFetch(`/products/${data.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: data.name, description: data.description, price: data.price, category: data.category, stock: data.stock, imageUrl: data.imageUrl, isAvailable: data.isAvailable }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setEditingProduct(null);
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: { name: string; description: string; price: number; category: string; stock: number; imageUrl: string | null }) =>
      apiFetch("/products", {
        method: "POST",
        body: JSON.stringify({ name: data.name, description: data.description, price: data.price, category: data.category, stock: data.stock, imageUrl: data.imageUrl }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setIsCreatingProduct(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/products/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setEditingProduct(null);
      setConfirmDeleteProduct(false);
    },
  });

  const closeProductModal = () => {
    setEditingProduct(null);
    setIsCreatingProduct(false);
    setConfirmDeleteProduct(false);
    setEditImageUrl(null);
  };

  const openEdit = (product: Product) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingProduct(product);
    setEditName(product.name);
    setEditPrice(String(product.price));
    setEditDesc(product.description ?? "");
    setEditCategory(product.category ?? "");
    setEditStock(String(product.stock ?? 0));
    setEditImageUrl(product.imageUrl ?? null);
    setEditAvailable(product.isAvailable);
    setConfirmDeleteProduct(false);
  };

  const openCreate = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditName("");
    setEditPrice("");
    setEditDesc("");
    setEditCategory("");
    setEditStock("0");
    setEditImageUrl(null);
    setEditAvailable(true);
    setIsCreatingProduct(true);
  };

  const pickProductImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.45,
      base64: true,
    });
    if (!result.canceled && result.assets[0]?.base64) {
      setEditImageUrl(`data:image/jpeg;base64,${result.assets[0].base64}`);
    }
  };

  const saveEdit = () => {
    const price = parseFloat(editPrice.replace(",", "."));
    if (!editName.trim() || !editPrice || isNaN(price) || price < 0) return;
    const stock = parseInt(editStock) || 0;
    if (isCreatingProduct) {
      createMutation.mutate({ name: editName.trim(), description: editDesc.trim(), price, category: editCategory.trim(), stock, imageUrl: editImageUrl });
    } else if (editingProduct) {
      editMutation.mutate({ id: editingProduct.id, name: editName.trim(), description: editDesc.trim(), price, category: editCategory.trim(), stock, imageUrl: editImageUrl, isAvailable: editAvailable });
    }
  };

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.get(product.id);
      const currentQty = existing?.quantity ?? 0;
      if (currentQty >= product.stock) return prev;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const next = new Map(prev);
      next.set(product.id, { product, quantity: currentQty + 1 });
      return next;
    });
  };

  const removeFromCart = (productId: number) => {
    setCart(prev => {
      const next = new Map(prev);
      const existing = next.get(productId);
      if (existing && existing.quantity > 1) {
        next.set(productId, { ...existing, quantity: existing.quantity - 1 });
      } else {
        next.delete(productId);
      }
      return next;
    });
  };

  const cartTotal = Array.from(cart.values()).reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const cartCount = Array.from(cart.values()).reduce((sum, item) => sum + item.quantity, 0);

  const categories = [...new Set(products.map(p => p.category ?? "Andet"))];
  const groupedProducts = categories.reduce((acc, cat) => {
    acc[cat] = products.filter(p => (p.category ?? "Andet") === cat && (isAdmin || p.isAvailable));
    return acc;
  }, {} as Record<string, Product[]>);

  const renderProduct = ({ item }: { item: Product }) => {
    const cartItem = cart.get(item.id);
    const outOfStock = !isAdmin && item.isAvailable && item.stock === 0;
    return (
      <View style={[styles.productCard, { backgroundColor: theme.backgroundCard, borderColor: item.isAvailable ? theme.border : theme.borderLight, opacity: item.isAvailable ? 1 : 0.6 }]}>
        {item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={styles.productImage} contentFit="cover" />
        ) : (
          <View style={[styles.productEmoji, { backgroundColor: theme.accentLight }]}>
            <Feather name="package" size={20} color={theme.accent} />
          </View>
        )}
        <View style={styles.productInfo}>
          <View style={styles.productNameRow}>
            <Text style={[styles.productName, { color: theme.text }]}>{item.name}</Text>
            {!item.isAvailable && (
              <View style={[styles.unavailableTag, { backgroundColor: "#F3F4F6" }]}>
                <Text style={styles.unavailableText}>Ikke tilgængeligt</Text>
              </View>
            )}
          </View>
          {item.description && (
            <Text style={[styles.productDesc, { color: theme.textMuted }]} numberOfLines={1}>{item.description}</Text>
          )}
          <View style={styles.productPriceRow}>
            <Text style={[styles.productPrice, { color: theme.accent }]}>{item.price.toFixed(2)} kr.</Text>
            {isAdmin && (
              <Text style={[styles.stockBadge, { color: item.stock > 0 ? theme.textMuted : "#EF4444" }]}>
                {item.stock} på lager
              </Text>
            )}
          </View>
        </View>
        <View style={styles.qtyControl}>
          {isAdmin ? (
            <Pressable onPress={() => openEdit(item)} style={[styles.editBtn, { backgroundColor: theme.accentLight }]}>
              <Feather name="edit-2" size={15} color={theme.accent} />
            </Pressable>
          ) : outOfStock ? (
            <View style={[styles.unavailableTag, { backgroundColor: "#FEE2E2" }]}>
              <Text style={[styles.unavailableText, { color: "#EF4444" }]}>Udsolgt</Text>
            </View>
          ) : item.isAvailable ? (
            cartItem ? (
              <>
                <Pressable onPress={() => removeFromCart(item.id)} style={[styles.qtyBtn, { backgroundColor: theme.border }]}>
                  <Feather name="minus" size={14} color={theme.text} />
                </Pressable>
                <Text style={[styles.qtyText, { color: theme.text }]}>{cartItem.quantity}</Text>
                <Pressable
                  onPress={() => addToCart(item)}
                  disabled={cartItem.quantity >= item.stock}
                  style={[styles.qtyBtn, { backgroundColor: cartItem.quantity >= item.stock ? theme.border : theme.primary }]}
                >
                  <Feather name="plus" size={14} color={cartItem.quantity >= item.stock ? theme.textMuted : "#FFFFFF"} />
                </Pressable>
              </>
            ) : (
              <Pressable onPress={() => addToCart(item)} style={[styles.addBtn, { backgroundColor: theme.primary }]}>
                <Feather name="plus" size={16} color="#FFFFFF" />
              </Pressable>
            )
          ) : null}
        </View>
      </View>
    );
  };

  const allProducts: ProductListItem[] = Object.entries(groupedProducts).flatMap(([cat, items]) => [
    { type: "header" as const, id: `h-${cat}`, title: cat },
    ...items.map(p => ({ type: "product" as const, id: `p-${p.id}`, product: p })),
  ]);

  const AdminPaymentsSection = () => {
    const all = showAdminHistory ? historyPayments : pendingPayments;
    return (
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: bottomPad + 100 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => { refetchPending(); refetchHistory(); }}
            tintColor={theme.accent}
          />
        }
      >
        <View style={styles.adminPaymentsHeader}>
          <Pressable
            onPress={() => setShowAdminHistory(false)}
            style={[styles.historyTab, { borderBottomColor: !showAdminHistory ? theme.accent : "transparent" }]}
          >
            <Text style={[styles.historyTabText, { color: !showAdminHistory ? theme.accent : theme.textMuted }]}>
              Afventende {pendingPayments.length > 0 ? `(${pendingPayments.length})` : ""}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => { setShowAdminHistory(true); refetchHistory(); }}
            style={[styles.historyTab, { borderBottomColor: showAdminHistory ? theme.accent : "transparent" }]}
          >
            <Text style={[styles.historyTabText, { color: showAdminHistory ? theme.accent : theme.textMuted }]}>Historik</Text>
          </Pressable>
        </View>

        {all.length === 0 ? (
          <View style={styles.emptyState}>
            <Feather name="inbox" size={40} color={theme.textMuted} />
            <Text style={[styles.emptyStateText, { color: theme.textMuted }]}>
              {showAdminHistory ? "Ingen historik endnu" : "Ingen afventende betalinger"}
            </Text>
          </View>
        ) : (
          all.map(payment => (
            <View key={payment.id} style={[styles.paymentCard, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
              <Pressable
                onPress={() => setExpandedWeek(expandedWeek === payment.id ? null : payment.id)}
                style={styles.paymentCardHeader}
              >
                <View style={styles.paymentUserInfo}>
                  <View style={[styles.paymentAvatar, { backgroundColor: theme.accentLight }]}>
                    <Text style={[styles.paymentAvatarText, { color: theme.accent }]}>
                      {(payment.userName ?? "?")[0].toUpperCase()}
                    </Text>
                  </View>
                  <View>
                    <Text style={[styles.paymentUserName, { color: theme.text }]}>{payment.userName}</Text>
                    <Text style={[styles.paymentUserEmail, { color: theme.textMuted }]}>{payment.weekLabel}</Text>
                  </View>
                </View>
                <View style={styles.paymentRight}>
                  <Text style={[styles.paymentAmount, { color: theme.text }]}>{payment.totalAmount.toFixed(2)} kr.</Text>
                  {payment.status === "pending" && (
                    <View style={[styles.statusPill, { backgroundColor: "#FFF7ED" }]}>
                      <Text style={[styles.statusText, { color: "#F59E0B" }]}>Afventer</Text>
                    </View>
                  )}
                  {payment.status === "approved" && (
                    <View style={[styles.statusPill, { backgroundColor: "#ECFDF5" }]}>
                      <Text style={[styles.statusText, { color: "#10B981" }]}>Betalt</Text>
                    </View>
                  )}
                  {payment.status === "rejected" && (
                    <View style={[styles.statusPill, { backgroundColor: "#FEF2F2" }]}>
                      <Text style={[styles.statusText, { color: "#EF4444" }]}>Afvist</Text>
                    </View>
                  )}
                </View>
              </Pressable>

              {expandedWeek === payment.id && (
                <View style={[styles.paymentDetails, { borderTopColor: theme.borderLight }]}>
                  {payment.itemsSnapshot.map((snap, idx) => (
                    <View key={idx} style={[styles.snapRow, { borderBottomColor: theme.borderLight }]}>
                      <Text style={[styles.snapDate, { color: theme.textMuted }]}>
                        {new Date(snap.date).toLocaleDateString("da-DK", { weekday: "short", day: "numeric", month: "short" })}
                      </Text>
                      <Text style={[styles.snapItems, { color: theme.text }]}>
                        {snap.items.map(i => `${i.productName} x${i.quantity}`).join(", ")}
                      </Text>
                      <Text style={[styles.snapAmount, { color: theme.accent }]}>{snap.amount.toFixed(2)} kr.</Text>
                    </View>
                  ))}
                  {payment.status === "pending" && (
                    <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                      <WecoButton
                        title="Afvis"
                        variant="ghost"
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                          rejectMutation.mutate(payment.id);
                        }}
                        loading={rejectMutation.isPending}
                        style={{ flex: 1, borderColor: "#EF4444", borderWidth: 1 }}
                        textStyle={{ color: "#EF4444" }}
                      />
                      <WecoButton
                        title="Godkend"
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                          approveMutation.mutate(payment.id);
                        }}
                        loading={approveMutation.isPending}
                        style={{ flex: 1 }}
                      />
                    </View>
                  )}
                </View>
              )}
            </View>
          ))
        )}
      </ScrollView>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: theme.backgroundCard, borderBottomColor: theme.border }]}>
        <View>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Trustbar</Text>
          <Text style={[styles.headerSub, { color: theme.textMuted }]}>
            {isAdmin ? "Administrer produkter" : "Køb direkte i appen"}
          </Text>
        </View>
        <View style={styles.headerRight}>
          {!isAdmin && (
            <Pressable
              onPress={() => { setShowBillSheet(true); }}
              style={[styles.billSheetBtn, { backgroundColor: theme.accentLight }]}
            >
              <Feather name="file-text" size={17} color={theme.accent} />
              {currentWeek && currentWeek.previousPayments.some(p => p.status === "pending") && (
                <View style={styles.billSheetDot} />
              )}
            </Pressable>
          )}
          {isAdmin && (
            <View style={styles.adminHeaderRight}>
              {pendingPayments.length > 0 && adminTab === "products" && (
                <Pressable
                  onPress={() => setAdminTab("payments")}
                  style={[styles.pendingBadgeBtn, { backgroundColor: "#F59E0B20" }]}
                >
                  <Feather name="bell" size={14} color="#F59E0B" />
                  <Text style={[styles.pendingBadgeText, { color: "#F59E0B" }]}>{pendingPayments.length}</Text>
                </Pressable>
              )}
              {adminTab === "products" && (
                <Pressable
                  onPress={openCreate}
                  style={[styles.adminTabBtn, { backgroundColor: theme.accent, borderRadius: 8, paddingHorizontal: 8 }]}
                >
                  <Feather name="plus" size={15} color="#fff" />
                </Pressable>
              )}
              <View style={[styles.adminTabSwitch, { backgroundColor: theme.borderLight }]}>
                <Pressable
                  onPress={() => setAdminTab("products")}
                  style={[styles.adminTabBtn, adminTab === "products" && { backgroundColor: theme.backgroundCard }]}
                >
                  <Feather name="package" size={14} color={adminTab === "products" ? theme.text : theme.textMuted} />
                </Pressable>
                <Pressable
                  onPress={() => setAdminTab("payments")}
                  style={[styles.adminTabBtn, adminTab === "payments" && { backgroundColor: theme.backgroundCard }]}
                >
                  <Feather name="credit-card" size={14} color={adminTab === "payments" ? theme.text : theme.textMuted} />
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </View>

      {/* Admin: payment requests */}
      {isAdmin && adminTab === "payments" ? (
        <AdminPaymentsSection />
      ) : (
        /* Products list */
        <FlatList
          data={allProducts}
          keyExtractor={item => item.id}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: tabBarHeight + (cartCount > 0 ? 140 : 80) }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={isLoading} onRefresh={() => { refetch(); refetchWeek(); }} tintColor={theme.accent} />}
          renderItem={({ item }: { item: ProductListItem }) => {
            if (item.type === "header") {
              return <Text style={[styles.categoryHeader, { color: theme.textSecondary }]}>{item.title}</Text>;
            }
            return renderProduct({ item: item.product });
          }}
          ListFooterComponent={null}
        />
      )}

      {/* Sticky "Føj til ugens køb" bar */}
      {!isAdmin && cartCount > 0 && (
        <View style={[styles.addToWeekBar, { backgroundColor: theme.backgroundCard, borderTopColor: theme.border, bottom: tabBarHeight }]}>
          <Text style={{ flex: 1, fontSize: 15, fontFamily: "Inter_600SemiBold", color: theme.text }}>
            {cartCount} {cartCount === 1 ? "vare" : "varer"} · {cartTotal.toFixed(2)} kr.
          </Text>
          <Pressable
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setCheckoutConfirm(true); }}
            style={[styles.addToWeekBtn, { backgroundColor: theme.primary }]}
          >
            <Feather name="plus-circle" size={16} color="#FFFFFF" />
            <Text style={{ fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#FFFFFF" }}>Føj til ugens køb</Text>
          </Pressable>
        </View>
      )}

      {/* Checkout confirm modal */}
      <Modal visible={checkoutConfirm} transparent animationType="fade" onRequestClose={() => setCheckoutConfirm(false)}>
        <Pressable style={styles.confirmOverlay} onPress={() => setCheckoutConfirm(false)}>
          <Pressable style={[styles.confirmDialog, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]} onPress={e => e.stopPropagation()}>
            <Text style={[styles.confirmTitle, { color: theme.text }]}>Føj til ugens køb</Text>
            {Array.from(cart.values()).map(({ product, quantity }) => (
              <View key={product.id} style={[styles.confirmItem, { borderBottomColor: theme.borderLight }]}>
                <Text style={[styles.confirmItemName, { color: theme.text }]}>{product.name} x{quantity}</Text>
                <Text style={[styles.confirmItemPrice, { color: theme.accent }]}>{(product.price * quantity).toFixed(2)} kr.</Text>
              </View>
            ))}
            <View style={styles.confirmTotalRow}>
              <Text style={[styles.confirmTotalLabel, { color: theme.textSecondary }]}>Total</Text>
              <Text style={[styles.confirmTotalAmount, { color: theme.text }]}>{cartTotal.toFixed(2)} kr.</Text>
            </View>
            <View style={styles.confirmActions}>
              <Pressable onPress={() => setCheckoutConfirm(false)} style={[styles.confirmCancelBtn, { borderColor: theme.border }]}>
                <Text style={[styles.confirmCancelText, { color: theme.textSecondary }]}>Annuller</Text>
              </Pressable>
              <Pressable
                onPress={() => { if (!purchaseMutation.isPending) purchaseMutation.mutate(Array.from(cart.values()).map(item => ({ productId: item.product.id, quantity: item.quantity }))); }}
                style={[styles.confirmBuyBtn, purchaseMutation.isPending && { opacity: 0.6 }]}
              >
                <Text style={styles.confirmBuyText}>{purchaseMutation.isPending ? "Tilføjer..." : "Tilføj"}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Mark as paid confirm modal */}
      <Modal visible={showMarkPaidConfirm} transparent animationType="fade" onRequestClose={() => setShowMarkPaidConfirm(false)}>
        <Pressable style={styles.confirmOverlay} onPress={() => setShowMarkPaidConfirm(false)}>
          <Pressable style={[styles.confirmDialog, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]} onPress={e => e.stopPropagation()}>
            <View style={[styles.markPaidIcon, { backgroundColor: "#FFF7ED" }]}>
              <Feather name="send" size={24} color="#F59E0B" />
            </View>
            <Text style={[styles.confirmTitle, { color: theme.text }]}>Marker som betalt</Text>
            <Text style={[styles.markPaidDesc, { color: theme.textSecondary }]}>
              Du sender de åbne køb til godkendelse. Du kan stadig handle videre — nye køb danner en ny regning.
            </Text>
            {Platform.OS !== "web" && (
              <View style={[styles.mobilePayHint, { backgroundColor: "#EBF5FF", borderColor: "#BFDBFE" }]}>
                <Feather name="smartphone" size={13} color="#3B82F6" />
                <Text style={[styles.mobilePayHintText, { color: "#1D4ED8" }]}>
                  MobilePay åbner automatisk til boks <Text style={{ fontWeight: "700" }}>6416CN</Text>
                </Text>
              </View>
            )}
            {currentWeek && (
              <View style={[styles.markPaidTotal, { backgroundColor: theme.borderLight }]}>
                <Text style={[styles.markPaidTotalLabel, { color: theme.textSecondary }]}>Samlet beløb denne uge</Text>
                <Text style={[styles.markPaidTotalAmount, { color: theme.text }]}>{currentWeek.totalAmount.toFixed(2)} kr.</Text>
              </View>
            )}
            <View style={styles.confirmActions}>
              <Pressable onPress={() => setShowMarkPaidConfirm(false)} style={[styles.confirmCancelBtn, { borderColor: theme.border }]}>
                <Text style={[styles.confirmCancelText, { color: theme.textSecondary }]}>Annuller</Text>
              </Pressable>
              <Pressable onPress={() => markPaidMutation.mutate()} style={[styles.confirmBuyBtn, { backgroundColor: "#F59E0B" }]}>
                <Text style={styles.confirmBuyText}>{markPaidMutation.isPending ? "..." : "Send til betaling"}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>


      {/* Bill sheet modal */}
      <Modal visible={showBillSheet} transparent animationType="slide" onRequestClose={() => setShowBillSheet(false)}>
        <View style={[styles.modalOverlay, { pointerEvents: "box-none" }]}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setShowBillSheet(false)} />
          <View style={[styles.billSheet, { backgroundColor: theme.backgroundCard }]}>
            <View style={styles.cartHandle} />
            <View style={styles.billSheetHeader}>
              <Text style={[styles.editTitle, { color: theme.text }]}>Regninger</Text>
              <Pressable onPress={() => setShowBillSheet(false)} style={[styles.billSheetClose, { backgroundColor: theme.borderLight }]}>
                <Feather name="x" size={16} color={theme.textMuted} />
              </Pressable>
            </View>

            {/* Tabs */}
            <View style={[styles.billSheetTabs, { borderBottomColor: theme.borderLight }]}>
              <Pressable
                onPress={() => setBillSheetTab("current")}
                style={[styles.billSheetTab, billSheetTab === "current" && { borderBottomColor: theme.accent }]}
              >
                <Text style={[styles.billSheetTabText, { color: billSheetTab === "current" ? theme.accent : theme.textMuted }]}>
                  Denne uge
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setBillSheetTab("previous")}
                style={[styles.billSheetTab, billSheetTab === "previous" && { borderBottomColor: theme.accent }]}
              >
                <Text style={[styles.billSheetTabText, { color: billSheetTab === "previous" ? theme.accent : theme.textMuted }]}>
                  Betalte{currentWeek && currentWeek.previousPayments.length > 0 ? ` (${currentWeek.previousPayments.length})` : ""}
                </Text>
                {currentWeek && currentWeek.previousPayments.some(p => p.status === "pending") && (
                  <View style={[styles.billSheetDot, { position: "relative", marginLeft: 4, top: 0, right: 0 }]} />
                )}
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 24 }}
            >
              {billSheetTab === "current" ? (
                /* --- Denne uge fane --- */
                currentWeek ? (
                  <>
                    {currentWeek.purchases.length === 0 ? (
                      <View style={styles.emptyState}>
                        <Feather name="shopping-bag" size={36} color={theme.textMuted} />
                        <Text style={[styles.emptyStateText, { color: theme.textMuted }]}>Ingen nye køb endnu denne uge</Text>
                      </View>
                    ) : (
                      <View style={[styles.billSection, { backgroundColor: theme.background, borderColor: theme.borderLight }]}>
                        <View style={styles.billHeader}>
                          <View>
                            <Text style={[styles.billTitle, { color: theme.text }]}>{currentWeek.weekLabel}</Text>
                            <Text style={[styles.billWeek, { color: theme.textMuted }]}>Åbne køb</Text>
                          </View>
                          <View style={[styles.statusPill, { backgroundColor: theme.accentLight }]}>
                            <Feather name="circle" size={12} color={theme.accent} />
                            <Text style={[styles.statusText, { color: theme.accent }]}>Åben</Text>
                          </View>
                        </View>
                        {currentWeek.purchases.map(p => (
                          <View key={p.id} style={[styles.billRow, { borderBottomColor: theme.borderLight }]}>
                            <View style={styles.billRowLeft}>
                              <Text style={[styles.billRowDate, { color: theme.textMuted }]}>
                                {new Date(p.createdAt).toLocaleDateString("da-DK", { weekday: "short", day: "numeric", month: "short" })}
                              </Text>
                              <Text style={[styles.billRowItems, { color: theme.text }]}>
                                {(p.items as Array<{ productName: string; quantity: number }>).map(i => `${i.productName} x${i.quantity}`).join(", ")}
                              </Text>
                            </View>
                            <Text style={[styles.billRowAmount, { color: theme.accent }]}>{p.totalAmount.toFixed(2)} kr.</Text>
                          </View>
                        ))}
                        <View style={styles.billTotal}>
                          <Text style={[styles.billTotalLabel, { color: theme.textSecondary }]}>Total</Text>
                          <Text style={[styles.billTotalAmount, { color: theme.text }]}>{currentWeek.totalAmount.toFixed(2)} kr.</Text>
                        </View>
                        <WecoButton
                          title="Marker som betalt"
                          onPress={() => { setShowBillSheet(false); setShowMarkPaidConfirm(true); }}
                          fullWidth
                          style={{ marginTop: 12 }}
                        />
                      </View>
                    )}
                  </>
                ) : (
                  <View style={styles.emptyState}>
                    <Feather name="loader" size={32} color={theme.textMuted} />
                    <Text style={[styles.emptyStateText, { color: theme.textMuted }]}>Henter...</Text>
                  </View>
                )
              ) : (
                /* --- Betalte fane --- */
                !currentWeek || currentWeek.previousPayments.length === 0 ? (
                  <View style={styles.emptyState}>
                    <Feather name="inbox" size={36} color={theme.textMuted} />
                    <Text style={[styles.emptyStateText, { color: theme.textMuted }]}>Ingen indsendte regninger endnu</Text>
                  </View>
                ) : (
                  currentWeek.previousPayments.map(prev => {
                    const isApproved = prev.status === "approved";
                    const isRejected = prev.status === "rejected";
                    const prevColor = isApproved ? "#10B981" : isRejected ? "#EF4444" : "#F59E0B";
                    const prevBg = isApproved ? "#10B98120" : isRejected ? "#EF444420" : "#F59E0B20";
                    const prevIcon: React.ComponentProps<typeof Feather>["name"] = isApproved ? "check-circle" : isRejected ? "x-circle" : "clock";
                    const prevLabel = isApproved ? "Betalt ✓" : isRejected ? "Afvist" : "Afventer godkendelse";
                    return (
                      <View key={prev.id} style={[styles.billSection, { backgroundColor: theme.background, borderColor: theme.borderLight, marginBottom: 12 }]}>
                        <View style={styles.billHeader}>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.billTitle, { color: theme.text }]}>Indsendt regning</Text>
                            <Text style={[styles.billWeek, { color: theme.textMuted }]}>
                              {new Date(prev.requestedAt).toLocaleDateString("da-DK", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                            </Text>
                          </View>
                          <View style={[styles.statusPill, { backgroundColor: prevBg }]}>
                            <Feather name={prevIcon} size={12} color={prevColor} />
                            <Text style={[styles.statusText, { color: prevColor }]}>{prevLabel}</Text>
                          </View>
                        </View>
                        {prev.itemsSnapshot.map((snap, idx) => (
                          <View key={idx} style={[styles.billRow, { borderBottomColor: theme.borderLight }]}>
                            <View style={styles.billRowLeft}>
                              <Text style={[styles.billRowDate, { color: theme.textMuted }]}>
                                {new Date(snap.date).toLocaleDateString("da-DK", { weekday: "short", day: "numeric", month: "short" })}
                              </Text>
                              <Text style={[styles.billRowItems, { color: theme.text }]}>
                                {snap.items.map(i => `${i.productName} x${i.quantity}`).join(", ")}
                              </Text>
                            </View>
                            <Text style={[styles.billRowAmount, { color: theme.accent }]}>{snap.amount.toFixed(2)} kr.</Text>
                          </View>
                        ))}
                        <View style={styles.billTotal}>
                          <Text style={[styles.billTotalLabel, { color: theme.textSecondary }]}>Total</Text>
                          <Text style={[styles.billTotalAmount, { color: theme.text }]}>{prev.totalAmount.toFixed(2)} kr.</Text>
                        </View>
                        {isApproved && (
                          <View style={[styles.approvedBanner, { backgroundColor: "#ECFDF5" }]}>
                            <Feather name="check-circle" size={14} color="#10B981" />
                            <Text style={styles.approvedBannerText}>Godkendt af admin</Text>
                          </View>
                        )}
                        {isRejected && (
                          <View style={[styles.approvedBanner, { backgroundColor: "#FEF2F2" }]}>
                            <Feather name="x-circle" size={14} color="#EF4444" />
                            <Text style={[styles.approvedBannerText, { color: "#EF4444" }]}>Afvist af admin</Text>
                          </View>
                        )}
                      </View>
                    );
                  })
                )
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Admin: Edit / Create product modal */}
      <Modal visible={editingProduct !== null || isCreatingProduct} transparent animationType="slide" onRequestClose={closeProductModal}>
        <Pressable style={styles.modalOverlay} onPress={closeProductModal}>
          <Pressable style={[styles.editSheet, { backgroundColor: theme.backgroundCard }]} onPress={e => e.stopPropagation()}>
            <View style={styles.cartHandle} />
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 8 }}>
            <Text style={[styles.editTitle, { color: theme.text }]}>
              {isCreatingProduct ? "Nyt produkt" : "Rediger produkt"}
            </Text>

            {/* Image picker */}
            <Pressable onPress={pickProductImage} style={[styles.imagePicker, { borderColor: theme.border, backgroundColor: theme.background }]}>
              {editImageUrl ? (
                <>
                  <Image source={{ uri: editImageUrl }} style={styles.imagePickerPreview} contentFit="cover" />
                  <View style={styles.imagePickerOverlay}>
                    <Feather name="camera" size={16} color="#FFFFFF" />
                    <Text style={styles.imagePickerOverlayText}>Skift billede</Text>
                  </View>
                </>
              ) : (
                <View style={styles.imagePickerEmpty}>
                  <Feather name="image" size={24} color={theme.textMuted} />
                  <Text style={[styles.imagePickerLabel, { color: theme.textMuted }]}>Tilføj produktbillede</Text>
                </View>
              )}
            </Pressable>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Navn</Text>
              <TextInput
                style={[styles.inputField, { backgroundColor: theme.background, color: theme.text, borderColor: theme.border }]}
                value={editName}
                onChangeText={setEditName}
                placeholder="Produktnavn"
                placeholderTextColor={theme.textMuted}
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Pris (kr.)</Text>
              <TextInput
                style={[styles.inputField, { backgroundColor: theme.background, color: theme.text, borderColor: theme.border }]}
                value={editPrice}
                onChangeText={setEditPrice}
                placeholder="0.00"
                placeholderTextColor={theme.textMuted}
                keyboardType="decimal-pad"
              />
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={[styles.inputGroup, { flex: 2 }]}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Kategori</Text>
                <TextInput
                  style={[styles.inputField, { backgroundColor: theme.background, color: theme.text, borderColor: theme.border }]}
                  value={editCategory}
                  onChangeText={setEditCategory}
                  placeholder="f.eks. Kaffe, Snacks"
                  placeholderTextColor={theme.textMuted}
                />
              </View>
              <View style={[styles.inputGroup, { flex: 1 }]}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Lager (stk.)</Text>
                <TextInput
                  style={[styles.inputField, { backgroundColor: theme.background, color: theme.text, borderColor: theme.border }]}
                  value={editStock}
                  onChangeText={setEditStock}
                  placeholder="0"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="number-pad"
                />
              </View>
            </View>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Beskrivelse</Text>
              <TextInput
                style={[styles.inputField, { backgroundColor: theme.background, color: theme.text, borderColor: theme.border }]}
                value={editDesc}
                onChangeText={setEditDesc}
                placeholder="Valgfri beskrivelse"
                placeholderTextColor={theme.textMuted}
              />
            </View>

            {!isCreatingProduct && (
              <View style={[styles.availableRow, { borderColor: theme.border }]}>
                <View>
                  <Text style={[styles.availableLabel, { color: theme.text }]}>Tilgængeligt</Text>
                  <Text style={[styles.availableSub, { color: theme.textMuted }]}>Vis produktet til lejere</Text>
                </View>
                <Switch
                  value={editAvailable}
                  onValueChange={setEditAvailable}
                  trackColor={{ false: theme.border, true: theme.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>
            )}

            <WecoButton
              title={isCreatingProduct ? "Opret produkt" : "Gem ændringer"}
              onPress={saveEdit}
              loading={editMutation.isPending || createMutation.isPending}
              fullWidth
              size="lg"
              style={{ marginTop: 8 }}
            />

            {!isCreatingProduct && editingProduct && (
              confirmDeleteProduct ? (
                <View style={styles.deleteConfirmRow}>
                  <Text style={[styles.deleteConfirmText, { color: theme.textSecondary }]}>Er du sikker? Dette kan ikke fortrydes.</Text>
                  <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
                    <Pressable onPress={() => setConfirmDeleteProduct(false)} style={[styles.confirmCancelBtn, { borderColor: theme.border, flex: 1 }]}>
                      <Text style={[styles.confirmCancelText, { color: theme.textSecondary }]}>Annuller</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => deleteMutation.mutate(editingProduct.id)}
                      style={[styles.confirmCancelBtn, { borderColor: "#EF4444", flex: 1 }]}
                    >
                      <Text style={[styles.confirmCancelText, { color: "#EF4444" }]}>
                        {deleteMutation.isPending ? "Sletter..." : "Slet"}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable onPress={() => setConfirmDeleteProduct(true)} style={styles.deleteBtn}>
                  <Feather name="trash-2" size={14} color="#EF4444" />
                  <Text style={styles.deleteBtnText}>Slet produkt</Text>
                </Pressable>
              )
            )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 24, paddingBottom: 16, borderBottomWidth: 1,
    flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end",
  },
  headerTitle: { fontSize: 28, fontFamily: "Inter_700Bold" },
  headerSub: { fontSize: 14, fontFamily: "Inter_400Regular", marginTop: 2 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  adminHeaderRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  adminTabSwitch: { flexDirection: "row", borderRadius: 10, padding: 3, gap: 2 },
  adminTabBtn: { padding: 7, borderRadius: 8 },
  pendingBadgeBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  pendingBadgeText: { fontSize: 13, fontFamily: "Inter_700Bold" },
  categoryHeader: {
    fontSize: 13, fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase", letterSpacing: 0.8, marginTop: 20, marginBottom: 10,
  },
  productCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    borderRadius: 14, padding: 14, marginBottom: 8, borderWidth: 1,
    shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  productEmoji: { width: 46, height: 46, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  productInfo: { flex: 1 },
  productNameRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  productName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  unavailableTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  unavailableText: { fontSize: 10, color: "#9CA3AF", fontFamily: "Inter_500Medium" },
  productDesc: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  productPrice: { fontSize: 15, fontFamily: "Inter_700Bold" },
  qtyControl: { flexDirection: "row", alignItems: "center", gap: 10 },
  qtyBtn: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  qtyText: { fontSize: 16, fontFamily: "Inter_700Bold", minWidth: 20, textAlign: "center" },
  addBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  editBtn: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  // Bill sheet button
  billSheetBtn: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  billSheetDot: { position: "absolute", top: 2, right: 2, width: 8, height: 8, borderRadius: 4, backgroundColor: "#F59E0B" },
  billSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 12, maxHeight: "85%" },
  billSheetHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 24, paddingBottom: 12 },
  billSheetClose: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  billSheetTabs: { flexDirection: "row", borderBottomWidth: 1, marginHorizontal: 24 },
  billSheetTab: { flex: 1, paddingBottom: 12, alignItems: "center", borderBottomWidth: 2, borderBottomColor: "transparent", flexDirection: "row", justifyContent: "center" },
  billSheetTabText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  // Weekly bill
  billSection: {
    borderRadius: 16, borderWidth: 1, padding: 16, marginTop: 24, marginBottom: 8,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  billHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 },
  billTitle: { fontSize: 17, fontFamily: "Inter_700Bold" },
  billWeek: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  billEmpty: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", paddingVertical: 12 },
  billRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, gap: 8 },
  billRowLeft: { flex: 1 },
  billRowDate: { fontSize: 11, fontFamily: "Inter_400Regular" },
  billRowItems: { fontSize: 13, fontFamily: "Inter_500Medium", marginTop: 1 },
  billRowAmount: { fontSize: 14, fontFamily: "Inter_700Bold" },
  billTotal: { flexDirection: "row", justifyContent: "space-between", paddingTop: 12, marginTop: 4 },
  billTotalLabel: { fontSize: 15, fontFamily: "Inter_500Medium" },
  billTotalAmount: { fontSize: 20, fontFamily: "Inter_700Bold" },
  statusPill: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  pendingBanner: {
    flexDirection: "row", alignItems: "center", gap: 8,
    padding: 12, borderRadius: 10, marginTop: 12,
  },
  pendingBannerText: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular", color: "#92400E" },
  approvedBanner: {
    flexDirection: "row", alignItems: "center", gap: 8,
    padding: 12, borderRadius: 10, marginTop: 12,
  },
  approvedBannerText: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular", color: "#065F46" },
  // Admin payments
  adminPaymentsHeader: { flexDirection: "row", borderBottomWidth: 1, marginBottom: 16, borderBottomColor: "#E5E7EB" },
  historyTab: { flex: 1, paddingBottom: 12, alignItems: "center", borderBottomWidth: 2 },
  historyTabText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  emptyState: { alignItems: "center", paddingTop: 60, gap: 12 },
  emptyStateText: { fontSize: 15, fontFamily: "Inter_400Regular" },
  paymentCard: {
    borderRadius: 14, borderWidth: 1, marginBottom: 10,
    overflow: "hidden",
    shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2,
  },
  paymentCardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 14 },
  paymentUserInfo: { flexDirection: "row", alignItems: "center", gap: 10 },
  paymentAvatar: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  paymentAvatarText: { fontSize: 16, fontFamily: "Inter_700Bold" },
  paymentUserName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  paymentUserEmail: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 1 },
  paymentRight: { alignItems: "flex-end", gap: 4 },
  paymentAmount: { fontSize: 16, fontFamily: "Inter_700Bold" },
  paymentDetails: { padding: 14, borderTopWidth: 1 },
  snapRow: { paddingVertical: 8, borderBottomWidth: 1 },
  snapDate: { fontSize: 11, fontFamily: "Inter_400Regular" },
  snapItems: { fontSize: 13, fontFamily: "Inter_500Medium", marginTop: 1 },
  snapAmount: { fontSize: 13, fontFamily: "Inter_700Bold", marginTop: 2 },
  // Add-to-week sticky bar
  addToWeekBar: {
    position: "absolute", left: 0, right: 0,
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingHorizontal: 20, paddingVertical: 12,
    borderTopWidth: 1,
    shadowColor: "#000", shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 6,
  },
  addToWeekBtn: {
    flexDirection: "row", alignItems: "center", gap: 8,
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14,
  },
  cartHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#D1D5DB", alignSelf: "center", marginBottom: 16 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  editSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 0, maxHeight: "88%" },
  editTitle: { fontSize: 22, fontFamily: "Inter_700Bold" },
  inputGroup: { gap: 6 },
  inputLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  inputField: { borderRadius: 12, borderWidth: 1, padding: 14, fontSize: 16, fontFamily: "Inter_400Regular" },
  availableRow: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1,
  },
  availableLabel: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  availableSub: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  confirmOverlay: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(0,0,0,0.45)", paddingHorizontal: 32 },
  confirmDialog: { width: "100%", borderRadius: 18, borderWidth: 1, padding: 24 },
  confirmTitle: { fontSize: 18, fontFamily: "Inter_700Bold", marginBottom: 14 },
  confirmItem: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderBottomWidth: 1 },
  confirmItemName: { fontSize: 14, fontFamily: "Inter_500Medium" },
  confirmItemPrice: { fontSize: 14, fontFamily: "Inter_700Bold" },
  confirmTotalRow: { flexDirection: "row", justifyContent: "space-between", paddingTop: 12, marginBottom: 18 },
  confirmTotalLabel: { fontSize: 16, fontFamily: "Inter_500Medium" },
  confirmTotalAmount: { fontSize: 20, fontFamily: "Inter_700Bold" },
  confirmActions: { flexDirection: "row", gap: 10 },
  confirmCancelBtn: { flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1, alignItems: "center" },
  confirmCancelText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  confirmBuyBtn: { flex: 1, paddingVertical: 13, borderRadius: 12, backgroundColor: "#1A2744", alignItems: "center" },
  confirmBuyText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#FFFFFF" },
  markPaidIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", marginBottom: 12, alignSelf: "center" },
  markPaidDesc: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20, marginBottom: 12, textAlign: "center" },
  mobilePayHint: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, marginBottom: 14, alignSelf: "center" },
  mobilePayHintText: { fontSize: 13, fontFamily: "Inter_400Regular" },
  markPaidTotal: { borderRadius: 12, padding: 14, marginBottom: 20 },
  markPaidTotalLabel: { fontSize: 12, fontFamily: "Inter_400Regular", textAlign: "center" },
  markPaidTotalAmount: { fontSize: 24, fontFamily: "Inter_700Bold", textAlign: "center", marginTop: 4 },
  productPriceRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 },
  stockBadge: { fontSize: 11, fontFamily: "Inter_400Regular" },
  productImage: { width: 46, height: 46, borderRadius: 12 },
  imagePicker: {
    height: 90, borderRadius: 14, borderWidth: 1, borderStyle: "dashed",
    overflow: "hidden", alignSelf: "stretch",
  },
  imagePickerPreview: { width: "100%", height: "100%" },
  imagePickerOverlay: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    backgroundColor: "rgba(0,0,0,0.45)", flexDirection: "row",
    alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 6,
  },
  imagePickerOverlayText: { fontSize: 12, fontFamily: "Inter_500Medium", color: "#FFFFFF" },
  imagePickerEmpty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6 },
  imagePickerLabel: { fontSize: 13, fontFamily: "Inter_400Regular" },
  deleteBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12 },
  deleteBtnText: { fontSize: 14, fontFamily: "Inter_500Medium", color: "#EF4444" },
  deleteConfirmRow: { paddingTop: 4 },
  deleteConfirmText: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" },
});
