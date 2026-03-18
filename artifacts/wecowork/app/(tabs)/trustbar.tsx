import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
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

interface Product {
  id: number;
  name: string;
  description?: string;
  price: number;
  category?: string;
  stock: number;
  isAvailable: boolean;
}

interface CartItem {
  product: Product;
  quantity: number;
}

export default function TrustbarScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [cart, setCart] = useState<Map<number, CartItem>>(new Map());
  const [showCart, setShowCart] = useState(false);
  const [checkoutConfirm, setCheckoutConfirm] = useState(false);

  // Admin: edit product state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editAvailable, setEditAvailable] = useState(true);

  const queryClient = useQueryClient();

  const { data: products = [], isLoading, refetch } = useQuery<Product[]>({
    queryKey: ["products"],
    queryFn: () => apiFetch("/products"),
  });

  const purchaseMutation = useMutation({
    mutationFn: (items: { productId: number; quantity: number }[]) =>
      apiFetch("/purchases", { method: "POST", body: JSON.stringify({ items }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      setCart(new Map());
      setShowCart(false);
      setCheckoutConfirm(false);
    },
  });

  const editMutation = useMutation({
    mutationFn: (data: { id: number; name: string; description: string; price: number; isAvailable: boolean }) =>
      apiFetch(`/products/${data.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: data.name, description: data.description, price: data.price, isAvailable: data.isAvailable }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setEditingProduct(null);
    },
  });

  const openEdit = (product: Product) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditingProduct(product);
    setEditName(product.name);
    setEditPrice(String(product.price));
    setEditDesc(product.description ?? "");
    setEditAvailable(product.isAvailable);
  };

  const saveEdit = () => {
    if (!editingProduct || !editName.trim() || !editPrice) return;
    const price = parseFloat(editPrice.replace(",", "."));
    if (isNaN(price) || price < 0) return;
    editMutation.mutate({
      id: editingProduct.id,
      name: editName.trim(),
      description: editDesc.trim(),
      price,
      isAvailable: editAvailable,
    });
  };

  const addToCart = (product: Product) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCart(prev => {
      const next = new Map(prev);
      const existing = next.get(product.id);
      next.set(product.id, { product, quantity: (existing?.quantity ?? 0) + 1 });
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
    return (
      <View style={[styles.productCard, { backgroundColor: theme.backgroundCard, borderColor: item.isAvailable ? theme.border : theme.borderLight, opacity: item.isAvailable ? 1 : 0.6 }]}>
        <View style={[styles.productEmoji, { backgroundColor: theme.accentLight }]}>
          <Feather name="package" size={20} color={theme.accent} />
        </View>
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
          <Text style={[styles.productPrice, { color: theme.accent }]}>{item.price.toFixed(2)} kr.</Text>
        </View>
        <View style={styles.qtyControl}>
          {isAdmin ? (
            <Pressable
              onPress={() => openEdit(item)}
              style={[styles.editBtn, { backgroundColor: theme.accentLight }]}
            >
              <Feather name="edit-2" size={15} color={theme.accent} />
            </Pressable>
          ) : item.isAvailable ? (
            cartItem ? (
              <>
                <Pressable onPress={() => removeFromCart(item.id)} style={[styles.qtyBtn, { backgroundColor: theme.border }]}>
                  <Feather name="minus" size={14} color={theme.text} />
                </Pressable>
                <Text style={[styles.qtyText, { color: theme.text }]}>{cartItem.quantity}</Text>
                <Pressable onPress={() => addToCart(item)} style={[styles.qtyBtn, { backgroundColor: theme.primary }]}>
                  <Feather name="plus" size={14} color="#FFFFFF" />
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

  const allProducts = Object.entries(groupedProducts).flatMap(([cat, items]) => [
    { type: "header" as const, id: `h-${cat}`, title: cat },
    ...items.map(p => ({ type: "product" as const, id: `p-${p.id}`, product: p })),
  ]);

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
        {!isAdmin && cartCount > 0 && (
          <Pressable onPress={() => setShowCart(true)} style={[styles.cartBtn, { backgroundColor: theme.primary }]}>
            <Feather name="shopping-cart" size={18} color="#FFFFFF" />
            <View style={styles.cartBadge}>
              <Text style={styles.cartBadgeText}>{cartCount}</Text>
            </View>
          </Pressable>
        )}
        {isAdmin && (
          <View style={[styles.adminBadge, { backgroundColor: "#F59E0B20" }]}>
            <Feather name="shield" size={12} color="#F59E0B" />
            <Text style={[styles.adminBadgeText, { color: "#F59E0B" }]}>Admin</Text>
          </View>
        )}
      </View>

      {/* Products */}
      <FlatList
        data={allProducts}
        keyExtractor={item => item.id}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: bottomPad + 100 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={theme.accent} />}
        renderItem={({ item }) => {
          if (item.type === "header") {
            return <Text style={[styles.categoryHeader, { color: theme.textSecondary }]}>{item.title}</Text>;
          }
          return renderProduct({ item: (item as any).product });
        }}
      />

      {/* Cart sheet */}
      {showCart && (
        <Pressable style={styles.overlay} onPress={() => setShowCart(false)}>
          <Pressable style={[styles.cartSheet, { backgroundColor: theme.backgroundCard }]} onPress={e => e.stopPropagation()}>
            <View style={styles.cartHandle} />
            <Text style={[styles.cartTitle, { color: theme.text }]}>Kurv ({cartCount})</Text>
            {Array.from(cart.values()).map(({ product, quantity }) => (
              <View key={product.id} style={[styles.cartItem, { borderBottomColor: theme.border }]}>
                <Text style={[styles.cartItemName, { color: theme.text }]}>{product.name}</Text>
                <Text style={[styles.cartItemQty, { color: theme.textMuted }]}>x{quantity}</Text>
                <Text style={[styles.cartItemPrice, { color: theme.accent }]}>{(product.price * quantity).toFixed(2)} kr.</Text>
              </View>
            ))}
            <View style={[styles.cartTotal, { borderTopColor: theme.border }]}>
              <Text style={[styles.cartTotalLabel, { color: theme.textSecondary }]}>Total</Text>
              <Text style={[styles.cartTotalAmount, { color: theme.text }]}>{cartTotal.toFixed(2)} kr.</Text>
            </View>
            <WecoButton title="Betal nu" onPress={() => { setShowCart(false); setCheckoutConfirm(true); }} fullWidth size="lg" style={{ marginTop: 8 }} />
            <WecoButton title="Fortsæt med at handle" onPress={() => setShowCart(false)} variant="ghost" fullWidth style={{ marginTop: 8 }} />
          </Pressable>
        </Pressable>
      )}

      {/* Checkout confirm modal */}
      <Modal visible={checkoutConfirm} transparent animationType="fade" onRequestClose={() => setCheckoutConfirm(false)}>
        <Pressable style={styles.confirmOverlay} onPress={() => setCheckoutConfirm(false)}>
          <Pressable style={[styles.confirmDialog, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]} onPress={e => e.stopPropagation()}>
            <Text style={[styles.confirmTitle, { color: theme.text }]}>Bekræft køb</Text>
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
                onPress={() => purchaseMutation.mutate(Array.from(cart.values()).map(item => ({ productId: item.product.id, quantity: item.quantity })))}
                style={styles.confirmBuyBtn}
              >
                <Text style={styles.confirmBuyText}>{purchaseMutation.isPending ? "..." : "Køb nu"}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Floating cart button */}
      {!isAdmin && cartCount > 0 && !showCart && (
        <Pressable
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setShowCart(true); }}
          style={[styles.floatingCart, { backgroundColor: theme.primary, bottom: bottomPad + 100 }]}
        >
          <Feather name="shopping-cart" size={20} color="#FFFFFF" />
          <Text style={styles.floatingCartText}>{cartTotal.toFixed(2)} kr.</Text>
          <View style={styles.floatingBadge}>
            <Text style={styles.floatingBadgeText}>{cartCount}</Text>
          </View>
        </Pressable>
      )}

      {/* Admin: Edit product modal */}
      <Modal visible={editingProduct !== null} transparent animationType="slide" onRequestClose={() => setEditingProduct(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setEditingProduct(null)}>
          <Pressable style={[styles.editSheet, { backgroundColor: theme.backgroundCard }]} onPress={e => e.stopPropagation()}>
            <View style={styles.cartHandle} />
            <Text style={[styles.editTitle, { color: theme.text }]}>Rediger produkt</Text>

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

            <WecoButton title="Gem ændringer" onPress={saveEdit} loading={editMutation.isPending} fullWidth size="lg" style={{ marginTop: 8 }} />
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
    paddingBottom: 16,
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  headerTitle: { fontSize: 28, fontFamily: "Inter_700Bold" },
  headerSub: { fontSize: 14, fontFamily: "Inter_400Regular", marginTop: 2 },
  adminBadge: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20 },
  adminBadgeText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  cartBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  cartBadge: {
    position: "absolute", top: -4, right: -4,
    backgroundColor: "#EF4444", borderRadius: 10, minWidth: 20, height: 20,
    alignItems: "center", justifyContent: "center", paddingHorizontal: 4,
  },
  cartBadgeText: { color: "#FFFFFF", fontSize: 11, fontFamily: "Inter_700Bold" },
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
  productPrice: { fontSize: 15, fontFamily: "Inter_700Bold", marginTop: 4 },
  qtyControl: { flexDirection: "row", alignItems: "center", gap: 10 },
  qtyBtn: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  qtyText: { fontSize: 16, fontFamily: "Inter_700Bold", minWidth: 20, textAlign: "center" },
  addBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  editBtn: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  overlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end",
  },
  cartSheet: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingTop: 12,
    shadowColor: "#000", shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.15, shadowRadius: 20, elevation: 10,
  },
  cartHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#D1D5DB", alignSelf: "center", marginBottom: 16 },
  cartTitle: { fontSize: 20, fontFamily: "Inter_700Bold", marginBottom: 16 },
  cartItem: { flexDirection: "row", alignItems: "center", paddingVertical: 12, borderBottomWidth: 1 },
  cartItemName: { flex: 1, fontSize: 15, fontFamily: "Inter_500Medium" },
  cartItemQty: { fontSize: 14, fontFamily: "Inter_400Regular", marginRight: 12 },
  cartItemPrice: { fontSize: 15, fontFamily: "Inter_700Bold" },
  cartTotal: { flexDirection: "row", justifyContent: "space-between", paddingTop: 14, marginTop: 4, borderTopWidth: 1, marginBottom: 8 },
  cartTotalLabel: { fontSize: 16, fontFamily: "Inter_500Medium" },
  cartTotalAmount: { fontSize: 20, fontFamily: "Inter_700Bold" },
  floatingCart: {
    position: "absolute", left: 24, right: 24, borderRadius: 16, padding: 16,
    flexDirection: "row", alignItems: "center", gap: 10,
    shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 12, elevation: 6,
  },
  floatingCartText: { flex: 1, color: "#FFFFFF", fontSize: 16, fontFamily: "Inter_700Bold" },
  floatingBadge: { backgroundColor: "rgba(255,255,255,0.3)", borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2 },
  floatingBadgeText: { color: "#FFFFFF", fontSize: 13, fontFamily: "Inter_700Bold" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  editSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingTop: 12, gap: 14 },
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
});
