import { Feather } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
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

export default function PostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? "light"];
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === "web";
  const bottomPad = isWeb ? 34 : insets.bottom;
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [comment, setComment] = useState("");

  const { data: post, isLoading } = useQuery({
    queryKey: ["post", id],
    queryFn: () => apiFetch(`/posts/${id}`),
    enabled: !!id,
  });

  const commentMutation = useMutation({
    mutationFn: (content: string) =>
      apiFetch(`/posts/${id}/comments`, { method: "POST", body: JSON.stringify({ content }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["post", id] });
      queryClient.invalidateQueries({ queryKey: ["posts"] });
      setComment("");
    },
    onError: (e: any) => Alert.alert("Fejl", e.message),
  });

  if (isLoading || !post) return null;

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

  const initials = (name: string) =>
    name.split(" ").map(n => n[0]).slice(0, 2).join("").toUpperCase();

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {/* Header */}
      <View style={[styles.header, { paddingTop: (isWeb ? 67 : insets.top) + 12, backgroundColor: theme.backgroundCard, borderBottomColor: theme.border }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={24} color={theme.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Opslag</Text>
        <View style={{ width: 40 }} />
      </View>

      <FlatList
        data={post.comments ?? []}
        keyExtractor={(c: any) => String(c.id)}
        contentContainerStyle={{ paddingBottom: bottomPad + 80 }}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={() => (
          <View style={styles.postContainer}>
            {post.isPinned && (
              <View style={[styles.badge, { backgroundColor: theme.accentLight }]}>
                <Feather name="pin" size={12} color={theme.accent} />
                <Text style={[styles.badgeText, { color: theme.accent }]}>Fastgjort</Text>
              </View>
            )}
            <Text style={[styles.postTitle, { color: theme.text }]}>{post.title}</Text>
            <View style={styles.postMeta}>
              <View style={[styles.avatar, { backgroundColor: "#4A90D9" }]}>
                <Text style={styles.avatarText}>{initials(post.userName)}</Text>
              </View>
              <View>
                <Text style={[styles.authorName, { color: theme.text }]}>{post.userName}</Text>
                <Text style={[styles.postTime, { color: theme.textMuted }]}>{timeAgo(post.createdAt)}</Text>
              </View>
            </View>
            <Text style={[styles.postContent, { color: theme.textSecondary }]}>{post.content}</Text>
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <Text style={[styles.commentsLabel, { color: theme.text }]}>
              {post.comments?.length ?? 0} kommentarer
            </Text>
          </View>
        )}
        renderItem={({ item }: { item: any }) => (
          <View style={[styles.commentItem, { borderBottomColor: theme.borderLight }]}>
            <View style={[styles.commentAvatar, { backgroundColor: "#10B981" }]}>
              <Text style={styles.avatarText}>{initials(item.userName)}</Text>
            </View>
            <View style={styles.commentBody}>
              <View style={styles.commentHeader}>
                <Text style={[styles.commentAuthor, { color: theme.text }]}>{item.userName}</Text>
                <Text style={[styles.commentTime, { color: theme.textMuted }]}>{timeAgo(item.createdAt)}</Text>
              </View>
              <Text style={[styles.commentContent, { color: theme.textSecondary }]}>{item.content}</Text>
            </View>
          </View>
        )}
      />

      {/* Comment input */}
      <View style={[styles.inputContainer, { backgroundColor: theme.backgroundCard, borderTopColor: theme.border, paddingBottom: bottomPad + 12 }]}>
        <TextInput
          style={[styles.commentInput, { backgroundColor: theme.background, color: theme.text, borderColor: theme.border }]}
          placeholder="Skriv en kommentar..."
          placeholderTextColor={theme.textMuted}
          value={comment}
          onChangeText={setComment}
          multiline
        />
        <Pressable
          onPress={() => comment.trim() && commentMutation.mutate(comment.trim())}
          style={[styles.sendBtn, { backgroundColor: comment.trim() ? theme.primary : theme.border }]}
        >
          <Feather name="send" size={18} color="#FFFFFF" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  backBtn: { width: 40, height: 40, justifyContent: "center" },
  headerTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  postContainer: { padding: 20, gap: 12 },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, alignSelf: "flex-start" },
  badgeText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  postTitle: { fontSize: 22, fontFamily: "Inter_700Bold", lineHeight: 30 },
  postMeta: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFFFFF", fontSize: 13, fontFamily: "Inter_700Bold" },
  authorName: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  postTime: { fontSize: 12, fontFamily: "Inter_400Regular" },
  postContent: { fontSize: 16, fontFamily: "Inter_400Regular", lineHeight: 26 },
  divider: { height: 1, marginVertical: 4 },
  commentsLabel: { fontSize: 15, fontFamily: "Inter_700Bold" },
  commentItem: { flexDirection: "row", gap: 12, paddingVertical: 14, paddingHorizontal: 20, borderBottomWidth: 1 },
  commentAvatar: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  commentBody: { flex: 1 },
  commentHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  commentAuthor: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  commentTime: { fontSize: 12, fontFamily: "Inter_400Regular" },
  commentContent: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 21 },
  inputContainer: { flexDirection: "row", alignItems: "flex-end", gap: 10, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1 },
  commentInput: { flex: 1, borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, fontFamily: "Inter_400Regular", maxHeight: 100 },
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
});
