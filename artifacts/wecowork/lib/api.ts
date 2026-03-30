import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

function getApiBase(): string {
  if (Platform.OS === "web") {
    return "/api";
  }
  // EXPO_PUBLIC_API_URL: full override URL for production EAS builds (e.g. https://myapp.replit.app/api)
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  // EXPO_PUBLIC_DOMAIN: domain-only fallback (set automatically by build script in dev/production)
  return `https://${process.env.EXPO_PUBLIC_DOMAIN ?? ""}/api`;
}

export const API_BASE = getApiBase();

export async function apiFetch(path: string, options?: RequestInit) {
  const token = await AsyncStorage.getItem("auth_token");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options?.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Netværksfejl";
    throw new Error(`Kunne ikke kontakte serveren: ${msg}`);
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error((data as { message?: string }).message || `API fejl ${res.status}`);
  }
  if (res.status === 204) return null;

  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Uventet svar fra serveren`);
  }
}
