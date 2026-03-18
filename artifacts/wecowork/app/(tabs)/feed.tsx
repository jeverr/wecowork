import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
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

interface Post {
  id: number;
  userId: number;
  userName: string;
  title: string;
  content: string;
  isPinned: boolean;
  isImportant: boolean;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

function PostCard({ post, onPress, onDelete, onPin, isOwn, isAdmin }: {
  post: Post;
  onPress: () => void;
  onDelete: () => void;
  onPin: () => void;
  isOwn: boolean;
  isAdmin: boolean;
}) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];

  const timeAgo = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    const h = Math.floor(m / 60);
    const d = Math.floor(h / 24);
    if (d > 0) return `${d}d siden`;
    if (h > 0) return `${h}t siden`;
    if (m > 0) return `${m}m siden`;
    return "Lige nu";
  };

  const initials = post.userName.split(" ").map(n => n[0]).slice(0, 2).join("").toUpperCase();
  const avatarColors = ["#4A90D9", "#10B981", "#F59E0B", "#8B5CF6", "#EF4444", "#EC4899"];
  const avatarColor = avatarColors[post.userId % avatarColors.length];

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.postCard,
        { backgroundColor: theme.backgroundCard, borderColor: post.isPinned ? theme.accent : theme.border, opacity: pressed ? 0.95 : 1 },
      ]}
    >
      {post.isPinned && (
        <View style={[styles.pinnedBanner, { backgroundColor: theme.accentLight }]}>
          <Feather name="pin" size={12} color={theme.accent} />
          <Text style={[styles.pinnedText, { color: theme.accent }]}>Fastgjort</Text>
        </View>
      )}
      {post.isImportant && (
        <View style={[styles.importantBanner, { backgroundColor: "#FEF3C7" }]}>
          <Feather name="alert-triangle" size={12} color="#F59E0B" />
          <Text style={[styles.importantText, { color: "#F59E0B" }]}>Vigtigt</Text>
        </View>
      )}
      <View style={styles.postHeader}>
        <View style={[styles.avatar, { backgroundColor: avatarColor }]}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
        <View style={styles.postMeta}>
          <Text style={[styles.postAuthor, { color: theme.text }]}>{post.userName}</Text>
          <Text style={[styles.postTime, { color: theme.textMuted }]}>{timeAgo(post.createdAt)}</Text>
        </View>
        <View style={styles.actionBtns}>
          {isAdmin && (
            <Pressable
              onPress={(e) => { e.stopPropagation(); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPin(); }}
              style={[styles.actionBtn, { backgroundColor: post.isPinned ? theme.accentLight : "transparent" }]}
              hitSlop={8}
            >
              <Feather
                name="pin"
                size={15}
                color={post.isPinned ? theme.accent : theme.textMuted}
              />
            </Pressable>
          )}
          {(isOwn || isAdmin) && (
            <Pressable
              onPress={(e) => { e.stopPropagation(); onDelete(); }}
              style={styles.actionBtn}
              hitSlop={8}
            >
              <Feather name="trash-2" size={15} color={theme.textMuted} />
            </Pressable>
          )}
        </View>
      </View>
      <Text style={[styles.postTitle, { color: theme.text }]}>{post.title}</Text>
      <Text style={[styles.postContent, { color: theme.textSecondary }]} numberOfLines={3}>
        {post.content}
      </Text>
      <View style={styles.postFooter}>
        <View style={styles.commentCount}>
          <Feather name="message-circle" size={14} color={theme.textMuted} />
          <Text style={[styles.commentCountText, { color: theme.textMuted }]}>{post.commentCount}</Text>
        </View>
        <Feather name="chevron-right" size={16} color={theme.textMuted} />
      </View>
    </Pressable>
  );
}

export default function FeedScreen() {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const topPad = isWeb ? 67 : insets.top;
  const bottomPad = isWeb ? 34 : insets.bottom;
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);

  const { data: posts = [], isLoading, refetch } = useQuery<Post[]>({
    queryKey: ["posts"],
    queryFn: () => apiFetch("/posts"),
  });

  const createMutation = useMutation({
    mutationFn: (data: { title: string; content: string }) =>
      apiFetch("/posts", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["posts"] });
      setShowCreate(false);
      setNewTitle("");
      setNewContent("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/posts/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["posts"] });
      setDeleteTarget(null);
    },
  });

  const pinMutation = useMutation({
    mutationFn: ({ id, isPinned }: { id: number; isPinned: boolean }) =>
      apiFetch(`/posts/${id}`, { method: "PATCH", body: JSON.stringify({ isPinned }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["posts"] }),
  });

  const handleCreate = () => {
    if (!newTitle.trim() || !newContent.trim()) return;
    createMutation.mutate({ title: newTitle.trim(), content: newContent.trim() });
  };

  const isAdmin = user?.role === "admin";

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 16, backgroundColor: theme.backgroundCard, borderBottomColor: theme.border }]}>
        <View>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Feed</Text>
          <Text style={[styles.headerSub, { color: theme.textMuted }]}>Intern kommunikation</Text>
        </View>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowCreate(true);
          }}
          style={[styles.createBtn, { backgroundColor: theme.primary }]}
        >
          <Feather name="edit-3" size={18} color="#FFFFFF" />
        </Pressable>
      </View>

      {/* Posts */}
      <FlatList
        data={posts}
        keyExtractor={p => String(p.id)}
        contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 100, gap: 12 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={theme.accent} />}
        ListEmptyComponent={() => (
          <View style={[styles.emptyBox, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]}>
            <Feather name="message-square" size={40} color={theme.textMuted} />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>Ingen opslag endnu</Text>
            <Text style={[styles.emptyText, { color: theme.textMuted }]}>Vær den første til at skrive noget</Text>
          </View>
        )}
        renderItem={({ item }) => (
          <PostCard
            post={item}
            isOwn={item.userId === user?.id}
            isAdmin={isAdmin}
            onPress={() => router.push({ pathname: "/post/[id]", params: { id: item.id } })}
            onDelete={() => setDeleteTarget(item.id)}
            onPin={() => pinMutation.mutate({ id: item.id, isPinned: !item.isPinned })}
          />
        )}
      />

      {/* Create post modal */}
      <Modal visible={showCreate} transparent animationType="slide" onRequestClose={() => setShowCreate(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setShowCreate(false)}>
          <Pressable style={[styles.modalSheet, { backgroundColor: theme.backgroundCard }]} onPress={e => e.stopPropagation()}>
            <View style={styles.cartHandle} />
            <Text style={[styles.modalTitle, { color: theme.text }]}>Nyt opslag</Text>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Titel</Text>
              <TextInput
                style={[styles.inputField, { backgroundColor: theme.backgroundSecondary, color: theme.text, borderColor: theme.border }]}
                value={newTitle}
                onChangeText={setNewTitle}
                placeholder="Hvad handler dit opslag om?"
                placeholderTextColor={theme.textMuted}
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Indhold</Text>
              <TextInput
                style={[styles.textAreaField, { backgroundColor: theme.backgroundSecondary, color: theme.text, borderColor: theme.border }]}
                value={newContent}
                onChangeText={setNewContent}
                placeholder="Skriv dit opslag her..."
                placeholderTextColor={theme.textMuted}
                multiline
                numberOfLines={5}
                textAlignVertical="top"
              />
            </View>
            <WecoButton title="Del opslag" onPress={handleCreate} loading={createMutation.isPending} fullWidth size="lg" style={{ marginTop: 8 }} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Delete confirm modal */}
      <Modal visible={deleteTarget !== null} transparent animationType="fade" onRequestClose={() => setDeleteTarget(null)}>
        <Pressable style={styles.confirmOverlay} onPress={() => setDeleteTarget(null)}>
          <Pressable style={[styles.confirmDialog, { backgroundColor: theme.backgroundCard, borderColor: theme.border }]} onPress={e => e.stopPropagation()}>
            <Text style={[styles.confirmTitle, { color: theme.text }]}>Slet opslag</Text>
            <Text style={[styles.confirmMsg, { color: theme.textSecondary }]}>Er du sikker på at du vil slette dette opslag?</Text>
            <View style={styles.confirmActions}>
              <Pressable onPress={() => setDeleteTarget(null)} style={[styles.confirmCancelBtn, { borderColor: theme.border }]}>
                <Text style={[styles.confirmCancelText, { color: theme.textSecondary }]}>Annuller</Text>
              </Pressable>
              <Pressable onPress={() => deleteTarget !== null && deleteMutation.mutate(deleteTarget)} style={styles.confirmDeleteBtn}>
                <Text style={styles.confirmDeleteText}>Slet</Text>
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
    paddingBottom: 16,
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  headerTitle: { fontSize: 28, fontFamily: "Inter_700Bold" },
  headerSub: { fontSize: 14, fontFamily: "Inter_400Regular", marginTop: 2 },
  createBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  postCard: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  pinnedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: "flex-start",
    marginBottom: 8,
  },
  pinnedText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  importantBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: "flex-start",
    marginBottom: 8,
  },
  importantText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  postHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFFFFF", fontSize: 14, fontFamily: "Inter_700Bold" },
  postMeta: { flex: 1 },
  postAuthor: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  postTime: { fontSize: 12, fontFamily: "Inter_400Regular" },
  actionBtns: { flexDirection: "row", alignItems: "center", gap: 4 },
  actionBtn: { padding: 6, borderRadius: 8 },
  postTitle: { fontSize: 17, fontFamily: "Inter_700Bold", marginBottom: 6 },
  postContent: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 21, marginBottom: 12 },
  postFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  commentCount: { flexDirection: "row", alignItems: "center", gap: 5 },
  commentCountText: { fontSize: 13, fontFamily: "Inter_400Regular" },
  emptyBox: { alignItems: "center", gap: 8, padding: 40, borderRadius: 16, borderWidth: 1 },
  emptyTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingTop: 12, gap: 16 },
  cartHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: "#D1D5DB", alignSelf: "center", marginBottom: 8 },
  modalTitle: { fontSize: 22, fontFamily: "Inter_700Bold" },
  inputGroup: { gap: 6 },
  inputLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  inputField: { borderRadius: 12, borderWidth: 1, padding: 14, fontSize: 16, fontFamily: "Inter_400Regular" },
  textAreaField: { borderRadius: 12, borderWidth: 1, padding: 14, fontSize: 15, fontFamily: "Inter_400Regular", minHeight: 120 },
  confirmOverlay: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(0,0,0,0.45)", paddingHorizontal: 32 },
  confirmDialog: { width: "100%", borderRadius: 18, borderWidth: 1, padding: 24 },
  confirmTitle: { fontSize: 18, fontFamily: "Inter_700Bold", marginBottom: 8 },
  confirmMsg: { fontSize: 15, fontFamily: "Inter_400Regular", lineHeight: 22, marginBottom: 20 },
  confirmActions: { flexDirection: "row", gap: 10 },
  confirmCancelBtn: { flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1, alignItems: "center" },
  confirmCancelText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  confirmDeleteBtn: { flex: 1, paddingVertical: 13, borderRadius: 12, backgroundColor: "#EF4444", alignItems: "center" },
  confirmDeleteText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#FFFFFF" },
});
