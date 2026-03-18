import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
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

  const [cart, setCart] = useState<Map<number, CartItem>>(new Map());
  const [showCart, setShowCart] = useState(false);
  const queryClient = useQueryClient();

  const { data: products = [], isLoading, refetch } = useQuery<Product[]>({
    queryKey: ["products"],
    queryFn: () => apiFetch("/products"),
  });

  const purchaseMutation = useMutation({
    mutationFn: (items: { productId: number; quantity: number }[]) =>
      apiFetch("/purchases", { method: "POST", body: JSON.stringify({ items }) }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["purchases"] });
      setCart(new Map());
      setShowCart(false);
      Alert.alert(
        "Køb gennemført!",
        `Total: ${data.totalAmount.toFixed(2)} kr.\n\nTak for dit køb!`,
        [{ text: "OK" }]
      );
    },
    onError: (e: any) => Alert.alert("Fejl", e.message),
  });

  const addToCart = (product: Product) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCart(prev => {
      const next = new Map(prev);
      const existing = next.get(product.id);
      if (existing) {
        next.set(product.id, { product, quantity: existing.quantity + 1 });
      } else {
        next.set(product.id, { product, quantity: 1 });
      }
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

  const cartTotal = Array.from(cart.values()).reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const cartCount = Array.from(cart.values()).reduce((sum, item) => sum + item.quantity, 0);

  const handleCheckout = () => {
    if (cart.size === 0) return;
    Alert.alert(
      "Bekræft køb",
      `Total: ${cartTotal.toFixed(2)} kr.`,
      [
        { text: "Annuller", style: "cancel" },
        {
          text: "Køb nu",
          onPress: () => {
            purchaseMutation.mutate(
              Array.from(cart.values()).map(item => ({
                productId: item.product.id,
                quantity: item.quantity,
              }))
            );
          },
        },
      ]
    );
  };

  const categories = [...new Set(products.map(p => p.category ?? "Andet"))];

  const groupedProducts = categories.reduce((acc, cat) => {
    acc[cat] = products.filter(p => (p.category ?? "Andet") === cat && p.isAvailable);
    return acc;
  }, {} as Record<string, Product[]>);

  const renderProduct = ({ item }: { item: Product }) => {
    const cartItem = cart.get(item.id);
    return (
      <View style={[styles.productCard, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
        <View style={[styles.productEmoji, { backgroundColor: theme.accentLight }]}>
          <Feather name="package" size={20} color={theme.accent} />
        </View>
        <View style={styles.productInfo}>
          <Text style={[styles.productName, { color: theme.text }]}>{item.name}</Text>
          {item.description && (
            <Text style={[styles.productDesc, { color: theme.textMuted }]} numberOfLines={1}>
              {item.description}
            </Text>
          )}
          <Text style={[styles.productPrice, { color: theme.accent }]}>{item.price.toFixed(2)} kr.</Text>
        </View>
        <View style={styles.qtyControl}>
          {cartItem ? (
            <>
              <Pressable
                onPress={() => removeFromCart(item.id)}
                style={[styles.qtyBtn, { backgroundColor: theme.border }]}
              >
                <Feather name="minus" size={14} color={theme.text} />
              </Pressable>
              <Text style={[styles.qtyText, { color: theme.text }]}>{cartItem.quantity}</Text>
              <Pressable
                onPress={() => addToCart(item)}
                style={[styles.qtyBtn, { backgroundColor: theme.primary }]}
              >
                <Feather name="plus" size={14} color="#FFFFFF" />
              </Pressable>
            </>
          ) : (
            <Pressable
              onPress={() => addToCart(item)}
              style={[styles.addBtn, { backgroundColor: theme.primary }]}
            >
              <Feather name="plus" size={16} color="#FFFFFF" />
            </Pressable>
          )}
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
          <Text style={[styles.headerSub, { color: theme.textMuted }]}>Køb direkte i appen</Text>
        </View>
        {cartCount > 0 && (
          <Pressable
            onPress={() => setShowCart(true)}
            style={[styles.cartBtn, { backgroundColor: theme.primary }]}
          >
            <Feather name="shopping-cart" size={18} color="#FFFFFF" />
            <View style={styles.cartBadge}>
              <Text style={styles.cartBadgeText}>{cartCount}</Text>
            </View>
          </Pressable>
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
            return (
              <Text style={[styles.categoryHeader, { color: theme.textSecondary }]}>{item.title}</Text>
            );
          }
          return renderProduct({ item: (item as any).product });
        }}
      />

      {/* Cart sheet */}
      {showCart && (
        <Pressable
          style={styles.overlay}
          onPress={() => setShowCart(false)}
        >
          <Pressable
            style={[styles.cartSheet, { backgroundColor: theme.backgroundCard }]}
            onPress={e => e.stopPropagation()}
          >
            <View style={styles.cartHandle} />
            <Text style={[styles.cartTitle, { color: theme.text }]}>Kurv ({cartCount})</Text>
            {Array.from(cart.values()).map(({ product, quantity }) => (
              <View key={product.id} style={[styles.cartItem, { borderBottomColor: theme.border }]}>
                <Text style={[styles.cartItemName, { color: theme.text }]}>{product.name}</Text>
                <Text style={[styles.cartItemQty, { color: theme.textMuted }]}>x{quantity}</Text>
                <Text style={[styles.cartItemPrice, { color: theme.accent }]}>
                  {(product.price * quantity).toFixed(2)} kr.
                </Text>
              </View>
            ))}
            <View style={[styles.cartTotal, { borderTopColor: theme.border }]}>
              <Text style={[styles.cartTotalLabel, { color: theme.textSecondary }]}>Total</Text>
              <Text style={[styles.cartTotalAmount, { color: theme.text }]}>{cartTotal.toFixed(2)} kr.</Text>
            </View>
            <WecoButton
              title="Betal nu"
              onPress={handleCheckout}
              loading={purchaseMutation.isPending}
              fullWidth
              size="lg"
              style={{ marginTop: 8 }}
            />
            <WecoButton
              title="Fortsæt med at handle"
              onPress={() => setShowCart(false)}
              variant="ghost"
              fullWidth
              style={{ marginTop: 8 }}
            />
          </Pressable>
        </Pressable>
      )}

      {/* Floating cart button */}
      {cartCount > 0 && !showCart && (
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setShowCart(true);
          }}
          style={[styles.floatingCart, { backgroundColor: theme.primary, bottom: bottomPad + 100 }]}
        >
          <Feather name="shopping-cart" size={20} color="#FFFFFF" />
          <Text style={styles.floatingCartText}>{cartTotal.toFixed(2)} kr.</Text>
          <View style={styles.floatingBadge}>
            <Text style={styles.floatingBadgeText}>{cartCount}</Text>
          </View>
        </Pressable>
      )}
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
  cartBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  cartBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    backgroundColor: "#EF4444",
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  cartBadgeText: { color: "#FFFFFF", fontSize: 11, fontFamily: "Inter_700Bold" },
  categoryHeader: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginTop: 20,
    marginBottom: 10,
  },
  productCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  productEmoji: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  productInfo: { flex: 1 },
  productName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  productDesc: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  productPrice: { fontSize: 15, fontFamily: "Inter_700Bold", marginTop: 4 },
  qtyControl: { flexDirection: "row", alignItems: "center", gap: 10 },
  qtyBtn: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  qtyText: { fontSize: 16, fontFamily: "Inter_700Bold", minWidth: 20, textAlign: "center" },
  addBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  cartSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingTop: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
  cartHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D1D5DB",
    alignSelf: "center",
    marginBottom: 16,
  },
  cartTitle: { fontSize: 20, fontFamily: "Inter_700Bold", marginBottom: 16 },
  cartItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  cartItemName: { flex: 1, fontSize: 15, fontFamily: "Inter_500Medium" },
  cartItemQty: { fontSize: 14, fontFamily: "Inter_400Regular", marginRight: 12 },
  cartItemPrice: { fontSize: 15, fontFamily: "Inter_700Bold" },
  cartTotal: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 14,
    marginTop: 4,
    borderTopWidth: 1,
    marginBottom: 8,
  },
  cartTotalLabel: { fontSize: 16, fontFamily: "Inter_500Medium" },
  cartTotalAmount: { fontSize: 20, fontFamily: "Inter_700Bold" },
  floatingCart: {
    position: "absolute",
    left: 24,
    right: 24,
    borderRadius: 16,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  floatingCartText: { flex: 1, color: "#FFFFFF", fontSize: 16, fontFamily: "Inter_700Bold" },
  floatingBadge: {
    backgroundColor: "rgba(255,255,255,0.3)",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  floatingBadgeText: { color: "#FFFFFF", fontSize: 13, fontFamily: "Inter_700Bold" },
});
