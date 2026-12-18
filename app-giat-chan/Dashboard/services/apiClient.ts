import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

export const SERVER_IP =
  (typeof process !== "undefined" && (process as any).env?.EXPO_PUBLIC_API_URL) ||
  "http://20.48.3.215:5001";

const TOKEN_KEY = "user_token";
let secureStoreSupportPromise: Promise<boolean> | null = null;

function checkSecureStoreAvailable(): Promise<boolean> {
  if (!secureStoreSupportPromise) {
    secureStoreSupportPromise = SecureStore.isAvailableAsync().catch(() => false);
  }
  return secureStoreSupportPromise;
}

/**
 * Đọc Bearer Token từ vùng mã hóa phần cứng (Android Keystore / iOS Keychain).
 * Tự động di chuyển và xóa bản lưu plaintext cũ trong AsyncStorage nếu còn tồn đọng.
 */
export async function getSecureToken(): Promise<string | null> {
  if (await checkSecureStoreAvailable()) {
    const encryptedToken = await SecureStore.getItemAsync(TOKEN_KEY);
    if (encryptedToken) {
      return encryptedToken;
    }
    const legacyPlainToken = await AsyncStorage.getItem(TOKEN_KEY);
    if (legacyPlainToken) {
      await SecureStore.setItemAsync(TOKEN_KEY, legacyPlainToken, {
        keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
      });
      await AsyncStorage.removeItem(TOKEN_KEY);
      return legacyPlainToken;
    }
    return null;
  }

  if (typeof sessionStorage !== "undefined") {
    return sessionStorage.getItem(TOKEN_KEY);
  }
  return AsyncStorage.getItem(TOKEN_KEY);
}

/**
 * Lưu Bearer Token vào vùng mã hóa phần cứng và xóa sạch khỏi AsyncStorage dạng rõ.
 */
export async function setSecureToken(token: string): Promise<void> {
  if (await checkSecureStoreAvailable()) {
    await SecureStore.setItemAsync(TOKEN_KEY, token, {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    });
    await AsyncStorage.removeItem(TOKEN_KEY);
    return;
  }

  if (typeof sessionStorage !== "undefined") {
    sessionStorage.setItem(TOKEN_KEY, token);
    await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
    return;
  }
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

/**
 * Xóa hoàn toàn Bearer Token khỏi mọi tầng lưu trữ trên thiết bị.
 */
export async function removeSecureToken(): Promise<void> {
  if (await checkSecureStoreAvailable()) {
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
  }
  if (typeof sessionStorage !== "undefined") {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {}
  }
  await AsyncStorage.removeItem(TOKEN_KEY).catch(() => {});
}

export async function clearStoredSession() {
  await removeSecureToken();
  await AsyncStorage.multiRemove([
    "user_token",
    "user_name",
    "user_role",
    "user_phone",
    "saved_password", // Dọn sạch mật khẩu thô từ bản cũ nếu từng lưu
  ]);
}

export async function authFetch(path: string, options: RequestInit = {}) {
  const token = await getSecureToken();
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
    const token = await getSecureToken();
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
