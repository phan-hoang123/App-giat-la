import AsyncStorage from "@react-native-async-storage/async-storage";

export async function authFetch(url: string, options: RequestInit = {}) {
  const token = await AsyncStorage.getItem("user_token");
  const headers: Record<string, string> = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...((options.headers as Record<string, string>) || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  return fetch(url, { ...options, headers });
}