import AsyncStorage from '@react-native-async-storage/async-storage';
import { authFetch, removeSecureToken, setSecureToken } from './apiClient';

export class HeThongService {
  // 1. Cập nhật Bảng giá mới lên Đám mây (Chỉ ADMIN)
  static async updatePrices(prices: any[]) {
    try {
      const res = await authFetch("/api/prices", {
        method: "PUT",
        body: JSON.stringify({ prices }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  // 2. Dọn dẹp bộ nhớ đệm (Cache) của ứng dụng + hủy token trong Keystore/Keychain
  static async clearSystemCache() {
    try {
      await removeSecureToken();
      await AsyncStorage.clear();
      return true;
    } catch {
      return false;
    }
  }

  // 3. Đọc thông tin Tài khoản đang đăng nhập (Fail-closed: mặc định quyền thấp nhất 'staff')
  static async getUserProfile() {
    try {
      const phone = await AsyncStorage.getItem("user_phone");
      const name = await AsyncStorage.getItem("user_name");
      const role = await AsyncStorage.getItem("user_role");
      
      return {
        name: name || "Chưa cập nhật",
        phone: phone || "Chưa cập nhật",
        role: (role || "staff").toLowerCase(),
      };
    } catch (e) {
      console.error("Lỗi đọc dữ liệu cá nhân:", e);
      return { name: "Lỗi", phone: "Lỗi", role: "staff" };
    }
  }

  // 4. Đổi mật khẩu thật trên MySQL & xoay vòng toàn bộ phiên token cũ
  static async changeOwnPassword(oldPassword: string, newPassword: string): Promise<string> {
    const res = await authFetch("/api/me/password", {
      method: "PUT",
      body: JSON.stringify({ oldPassword, newPassword }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Không thể đổi mật khẩu lúc này!");
    }
    if (data.token) {
      await setSecureToken(data.token);
    }
    return data.message || "Đã đổi mật khẩu an toàn!";
  }
}