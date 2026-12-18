import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { SERVER_IP, setSecureToken } from "../services/apiClient";

export default function DangNhap({ onAuthSuccess }: { onAuthSuccess: () => void }) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  useEffect(() => {
    const loadSavedPhone = async () => {
      // Bảo mật: Tuyệt đối không lưu mật khẩu thô trong AsyncStorage; dọn sạch nếu phiên bản cũ từng lưu
      await AsyncStorage.removeItem("saved_password");
      const savedPhone = await AsyncStorage.getItem("saved_phone");
      if (savedPhone) {
        setPhone(savedPhone);
        setRememberMe(true);
      }
    };
    loadSavedPhone();
  }, []);

  const handleLogin = async () => {
    const cleanPhone = phone.trim();
    if (!cleanPhone || !password.trim()) {
      setErrorMessage("Vui lòng nhập số điện thoại và mật khẩu!");
      return;
    }

    setErrorMessage("");
    setIsLoading(true);

    try {
      const res = await fetch(`${SERVER_IP}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: cleanPhone, password }),
      });

      const data = await res.json();

      if (res.ok) {
        const user = data.user || data;
        await AsyncStorage.setItem("user_name", user.name || "Nhân sự");
        await AsyncStorage.setItem("user_role", (user.role || "STAFF").toUpperCase());
        if (user.phone) await AsyncStorage.setItem("user_phone", String(user.phone));
        if (data.token) await setSecureToken(data.token);

        await AsyncStorage.removeItem("saved_password");
        if (rememberMe) {
          await AsyncStorage.setItem("saved_phone", cleanPhone);
        } else {
          await AsyncStorage.removeItem("saved_phone");
        }

        onAuthSuccess();
      } else {
        setErrorMessage(data.error || data.message || "Sai số điện thoại hoặc mật khẩu!");
      }
    } catch {
      setErrorMessage("Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng!");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#0B132B" }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            paddingHorizontal: 22,
            paddingVertical: 32,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Khối Thương hiệu */}
          <View style={{ alignItems: "center", marginBottom: 28 }}>
            <View
              style={{
                width: 78,
                height: 78,
                borderRadius: 24,
                backgroundColor: "#2563EB",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 16,
                borderWidth: 2,
                borderColor: "rgba(191, 215, 255, 0.45)",
                shadowColor: "#2563EB",
                shadowOffset: { width: 0, height: 10 },
                shadowOpacity: 0.4,
                shadowRadius: 16,
                elevation: 8,
              }}
            >
              <Ionicons name="sparkles" size={34} color="#FFFFFF" />
            </View>
            <View
              style={{
                backgroundColor: "rgba(37, 99, 235, 0.25)",
                paddingHorizontal: 12,
                paddingVertical: 4,
                borderRadius: 99,
                marginBottom: 10,
                borderWidth: 1,
                borderColor: "rgba(147, 197, 253, 0.3)",
              }}
            >
              <Text
                style={{
                  color: "#93C5FD",
                  fontSize: 11,
                  fontWeight: "800",
                  letterSpacing: 1,
                }}
              >
                ĐỒNG BỘ WEB & KHO MYSQL
              </Text>
            </View>
            <Text
              style={{
                fontSize: 28,
                fontWeight: "900",
                color: "#FFFFFF",
                marginBottom: 6,
                letterSpacing: -0.5,
              }}
            >
              Quản Lý Giặt Chăn
            </Text>
            <Text style={{ fontSize: 14, color: "#94A3B8", textAlign: "center" }}>
              Điều phối đơn quầy, đại lý & lịch đặt Web thời gian thực
            </Text>
          </View>

          {/* Thẻ Form Đăng nhập */}
          <View
            style={{
              backgroundColor: "#FFFFFF",
              padding: 24,
              borderRadius: 28,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 16 },
              shadowOpacity: 0.2,
              shadowRadius: 24,
              elevation: 10,
            }}
          >
            {errorMessage !== "" && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: "#FEF2F2",
                  borderWidth: 1,
                  borderColor: "#FECACA",
                  padding: 12,
                  borderRadius: 14,
                  marginBottom: 16,
                  gap: 8,
                }}
              >
                <Ionicons name="alert-circle" size={18} color="#DC2626" />
                <Text style={{ color: "#DC2626", fontSize: 13, fontWeight: "700", flex: 1 }}>
                  {errorMessage}
                </Text>
              </View>
            )}

            <Text
              style={{
                fontSize: 12,
                fontWeight: "800",
                color: "#475569",
                marginBottom: 8,
                letterSpacing: 0.5,
              }}
            >
              SỐ ĐIỆN THOẠI TÀI KHOẢN
            </Text>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "#F8FAFC",
                borderWidth: 1,
                borderColor: "#E2E8F0",
                borderRadius: 16,
                paddingHorizontal: 14,
                marginBottom: 18,
              }}
            >
              <Ionicons name="call-outline" size={19} color="#64748B" />
              <TextInput
                style={{
                  flex: 1,
                  paddingHorizontal: 12,
                  paddingVertical: 14,
                  fontSize: 15,
                  fontWeight: "600",
                  color: "#0F172A",
                }}
                placeholder="Nhập số điện thoại nhân sự"
                placeholderTextColor="#94A3B8"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={setPhone}
              />
            </View>

            <Text
              style={{
                fontSize: 12,
                fontWeight: "800",
                color: "#475569",
                marginBottom: 8,
                letterSpacing: 0.5,
              }}
            >
              MẬT KHẨU ĐĂNG NHẬP
            </Text>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "#F8FAFC",
                borderWidth: 1,
                borderColor: "#E2E8F0",
                borderRadius: 16,
                paddingLeft: 14,
                marginBottom: 16,
              }}
            >
              <Ionicons name="lock-closed-outline" size={19} color="#64748B" />
              <TextInput
                style={{
                  flex: 1,
                  paddingHorizontal: 12,
                  paddingVertical: 14,
                  fontSize: 15,
                  fontWeight: "600",
                  color: "#0F172A",
                }}
                placeholder="••••••••"
                placeholderTextColor="#94A3B8"
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={{ paddingHorizontal: 14, paddingVertical: 10 }}
              >
                <Ionicons
                  name={showPassword ? "eye-outline" : "eye-off-outline"}
                  size={21}
                  color="#64748B"
                />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: 22,
                alignSelf: "flex-start",
              }}
              onPress={() => setRememberMe(!rememberMe)}
              activeOpacity={0.7}
            >
              <Ionicons
                name={rememberMe ? "checkbox" : "square-outline"}
                size={22}
                color={rememberMe ? "#2563EB" : "#94A3B8"}
              />
              <Text style={{ marginLeft: 8, fontSize: 14, color: "#334155", fontWeight: "700" }}>
                Ghi nhớ số điện thoại trên máy
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{
                backgroundColor: "#2563EB",
                borderRadius: 16,
                paddingVertical: 16,
                alignItems: "center",
                flexDirection: "row",
                justifyContent: "center",
                gap: 8,
                shadowColor: "#2563EB",
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.3,
                shadowRadius: 12,
                elevation: 5,
              }}
              onPress={handleLogin}
              disabled={isLoading}
            >
              {isLoading ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <>
                  <Text style={{ color: "#FFF", fontSize: 15, fontWeight: "900", letterSpacing: 0.4 }}>
                    ĐĂNG NHẬP HỆ THỐNG
                  </Text>
                  <Ionicons name="arrow-forward" size={18} color="#FFF" />
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
