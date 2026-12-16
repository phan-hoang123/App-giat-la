import AsyncStorage from "@react-native-async-storage/async-storage";

export const SERVER_IP =
  (typeof process !== "undefined" && (process as any).env?.EXPO_PUBLIC_API_URL) ||
  "http://20.48.3.215:5001";

export async function clearStoredSession() {
  await AsyncStorage.multiRemove([
    "user_token",
    "user_name",
    "user_role",
    "user_phone",
    "saved_password", // Dọn sạch mật khẩu thô từ bản cũ nếu từng lưu
  ]);
}

export async function authFetch(path: string, options: RequestInit = {}) {
  const token = await AsyncStorage.getItem("user_token");
  const headers: Record<string, string> = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...((options.headers as Record<string, string>) || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const res = await fetch(`${SERVER_IP}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    await clearStoredSession();
  }

  return res;
}

export async function logoutSession() {
  try {
    const token = await AsyncStorage.getItem("user_token");
    if (token) {
      await fetch(`${SERVER_IP}/api/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  } catch {
    // Bỏ qua lỗi mạng khi đăng xuất
  } finally {
    await clearStoredSession();
  }
}
