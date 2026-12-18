import React, { useState, useEffect, useRef, useCallback } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  SafeAreaView,
  StatusBar,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  LayoutAnimation,
  Platform,
  UIManager,
  Modal,
  Animated,
  Alert,
  Keyboard,
  RefreshControl,
} from "react-native";
import { styles } from "../styles/globalStyles";
import { getSecureToken, removeSecureToken, SERVER_IP } from "../services/apiClient";
import { ThongKeService } from "../services/ThongKe";
import { Ionicons } from "@expo/vector-icons";

import NotificationModal from "../components/NotificationModal";
import KhachLe from "./KhachLe";
import DaiLy from "./DaiLy";
import KhoChan from "./KhoChan";
import CRM from "./CRM";
import ThuChi from "./ThuChi";
import BaoCao from "./BaoCao";
import LichSuDonHang from "./LichSuDonHang";
import CaiDat from "./CaiDat";
import CaNhan from "./CaNhan";
import MaQR from "./MaQR";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const originalFetch = global.fetch;
const originalSetItem = AsyncStorage.setItem;
const originalRemoveItem = AsyncStorage.removeItem;

const QUICK_ACTIONS = [
  {
    id: "CREATE_RETAIL",
    name: "Khách lẻ",
    sub: "Tạo đơn quầy",
    icon: "person-add" as const,
    bg: "#EFF6FF",
    tint: "#2563EB",
  },
  {
    id: "CREATE_AGENT",
    name: "Đại lý",
    sub: "Thu gom lô",
    icon: "bus" as const,
    bg: "#FEF3C7",
    tint: "#D97706",
  },
  {
    id: "PRODUCTION_HISTORY",
    name: "Sản lượng",
    sub: "7 ngày qua",
    icon: "bar-chart" as const,
    bg: "#EEF2FF",
    tint: "#4F46E5",
  },
  {
    id: "REPORTS",
    name: "Báo cáo",
    sub: "Dòng tiền",
    icon: "trending-up" as const,
    bg: "#FCE7F3",
    tint: "#DB2777",
  },
  {
    id: "SETTINGS",
    name: "Bảng giá",
    sub: "Niêm yết",
    icon: "pricetags" as const,
    bg: "#ECFDF5",
    tint: "#059669",
  },
  {
    id: "QR_CODE",
    name: "Mã VietQR",
    sub: "Thanh toán",
    icon: "qr-code" as const,
    bg: "#F0FDF4",
    tint: "#16A34A",
  },
];

const BOTTOM_TABS = [
  { id: "HOME", label: "Trang chủ", activeIcon: "home" as const, icon: "home-outline" as const },
  { id: "ORDERS", label: "Kho Chăn", activeIcon: "layers" as const, icon: "layers-outline" as const },
  { id: "CRM", label: "Khách", activeIcon: "people" as const, icon: "people-outline" as const },
  { id: "FINANCE", label: "Sổ quỹ", activeIcon: "wallet" as const, icon: "wallet-outline" as const },
  { id: "ACCOUNT", label: "Cá nhân", activeIcon: "person" as const, icon: "person-outline" as const },
];

export default function TrangChu({ onLogout }: any) {
  const [activeTab, setActiveTab] = useState("HOME");
  const [khoInitialTab, setKhoInitialTab] = useState<"NEED_PICKUP" | "WEB_BOOKING" | "COMPLETED">(
    "NEED_PICKUP"
  );
  const [activeModalScreen, setActiveModalScreen] = useState<string | null>(null);
  const [adminName, setAdminName] = useState("Sếp");
  const [userRole, setUserRole] = useState("ADMIN");
  const [refreshing, setRefreshing] = useState(false);

  const [resetKey, setResetKey] = useState(0);

  const activeScreenRef = useRef<string | null>(null);
  const activeTabRef = useRef<string>("HOME");
  const roleRef = useRef<string>("ADMIN");
  const isLoggingOutRef = useRef<boolean>(false);

  const [urgentOrders, setUrgentOrders] = useState<any[]>([]);
  const [showNoti, setShowNoti] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const slideAnim = useRef(new Animated.Value(-20)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const [todayStats, setTodayStats] = useState({
    orders: 0,
    revenue: 0,
    totalItems: 0,
    webBookingsPending: 0,
    activeWarehouseCount: 0,
    itemsSummary: [] as { name: string; qty: number }[],
  });

  const openMenu = () => {
    setShowMenu(true);
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();
  };

  const closeMenu = (action?: () => void) => {
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: -20, duration: 150, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }),
    ]).start(() => {
      setShowMenu(false);
      if (action) action();
    });
  };

  const changeTab = (tabName: string, initialKho?: "NEED_PICKUP" | "WEB_BOOKING" | "COMPLETED") => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (initialKho) setKhoInitialTab(initialKho);
    activeTabRef.current = tabName;
    setActiveTab(tabName);
  };

  const openScreen = (screenName: string | null) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    activeScreenRef.current = screenName;
    setActiveModalScreen(screenName);
  };

  const handleAppLogout = async () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    try {
      const token = await getSecureToken();
      if (token) {
        await originalFetch(`${SERVER_IP}/api/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => {});
      }
      await removeSecureToken();
    } catch {}
    if (onLogout) onLogout();
  };

  const isAllowedToEdit = () => {
    if (roleRef.current.toUpperCase() === "ADMIN") return true;
    return (
      activeTabRef.current === "HOME" &&
      (activeScreenRef.current === "CREATE_RETAIL" || activeScreenRef.current === "CREATE_AGENT")
    );
  };

  const triggerStaffBlockAlert = () => {
    Keyboard.dismiss();
    setResetKey((prev) => prev + 1);
    Alert.alert(
      "Chế độ Chỉ Xem (Nhân viên) 🔒",
      "Tài khoản Nhân viên chỉ được phép xem dữ liệu, nhận lịch Web và tạo đơn tại mục Khách lẻ / Đại lý!"
    );
  };

  useEffect(() => {
    const keyboardSub = Keyboard.addListener("keyboardDidShow", () => {
      if (!isAllowedToEdit()) {
        triggerStaffBlockAlert();
      }
    });
    return () => keyboardSub.remove();
  }, []);

  useEffect(() => {
    const interceptedFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = (init?.method || "GET").toUpperCase();
      const url = typeof input === "string" ? input : input.toString();

      if (roleRef.current.toUpperCase() !== "ADMIN" && method !== "GET") {
        const isCreatingOrder =
          (method === "POST" &&
            (url.includes("/api/orders") || url.includes("/api/addresses")) &&
            isAllowedToEdit()) ||
          (method === "PUT" && (url.includes("/confirm-booking") || url.includes("/api/me/password")));

        if (!isCreatingOrder && !url.includes("/api/login") && !url.includes("/api/logout")) {
          triggerStaffBlockAlert();
          return Promise.reject(new Error("STAFF_READ_ONLY_BLOCKED"));
        }
      }

      let finalInit = init;
      if (url.includes("/api/") && !url.includes("/api/login") && !url.includes("/api/register")) {
        const token = await getSecureToken();
        if (token) {
          const mergedHeaders: Record<string, string> = {};
          if (init?.headers instanceof Headers) {
            init.headers.forEach((v, k) => {
              mergedHeaders[k] = v;
            });
          } else if (Array.isArray(init?.headers)) {
            init.headers.forEach(([k, v]) => {
              mergedHeaders[k] = v;
            });
          } else if (init?.headers) {
            Object.assign(mergedHeaders, init.headers);
          }
          mergedHeaders["Authorization"] = `Bearer ${token}`;
          finalInit = { ...init, headers: mergedHeaders };
        }
      }

      const response = await originalFetch(input, finalInit);

      if (
        response.status === 401 &&
        url.includes("/api/") &&
        !url.includes("/api/login") &&
        !isLoggingOutRef.current
      ) {
        isLoggingOutRef.current = true;
        await removeSecureToken().catch(() => {});
        Alert.alert(
          "Phiên đăng nhập hết hạn",
          "Vui lòng đăng nhập lại để tiếp tục sử dụng.",
          [{ text: "Đăng nhập lại", onPress: () => onLogout && onLogout() }]
        );
      }

      return response;
    };

    global.fetch = interceptedFetch;
    (globalThis as any).fetch = interceptedFetch;

    const systemAuthKeys = [
      "user_name",
      "user_role",
      "user_phone",
      "user_token",
      "saved_phone",
      "saved_password",
    ];

    AsyncStorage.setItem = async (key: string, value: string) => {
      if (
        roleRef.current.toUpperCase() !== "ADMIN" &&
        !systemAuthKeys.includes(key) &&
        !isAllowedToEdit()
      ) {
        triggerStaffBlockAlert();
        return Promise.reject(new Error("STAFF_STORAGE_BLOCKED"));
      }
      return originalSetItem(key, value);
    };

    AsyncStorage.removeItem = async (key: string) => {
      if (
        roleRef.current.toUpperCase() !== "ADMIN" &&
        !systemAuthKeys.includes(key) &&
        !isAllowedToEdit()
      ) {
        triggerStaffBlockAlert();
        return Promise.reject(new Error("STAFF_STORAGE_BLOCKED"));
      }
      return originalRemoveItem(key);
    };

    return () => {
      global.fetch = originalFetch;
      (globalThis as any).fetch = originalFetch;
      AsyncStorage.setItem = originalSetItem;
      AsyncStorage.removeItem = originalRemoveItem;
    };
  }, [onLogout]);

  const loadDashboardData = useCallback(async () => {
    const data = await ThongKeService.getDashboardStats();
    if (data) {
      setTodayStats((prev) => ({ ...prev, ...data.todayStats }));
      setUrgentOrders(data.urgentStats.urgentOrders);
    }
  }, []);

  useEffect(() => {
    const syncUserInfo = async () => {
      const savedName = await AsyncStorage.getItem("user_name");
      const savedRole = await AsyncStorage.getItem("user_role");
      const savedPhone =
        (await AsyncStorage.getItem("user_phone")) ||
        (await AsyncStorage.getItem("saved_phone"));
      const token = await getSecureToken();

      if (savedName) setAdminName(savedName);
      if (savedRole) {
        const norm = savedRole.toUpperCase();
        roleRef.current = norm;
        setUserRole(norm);
      }

      if (!token) return;

      try {
        // Uu tien goi API /api/me toi gian du lieu; fallback sang /api/staff neu Backend Cloud chua cap nhat
        const meRes = await originalFetch(`${SERVER_IP}/api/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (meRes.ok) {
          const me = await meRes.json();
          if (me && me.role) {
            const latestRole = String(me.role).toUpperCase();
            roleRef.current = latestRole;
            setUserRole(latestRole);
            await originalSetItem("user_role", latestRole);
            if (me.name) {
              setAdminName(me.name);
              await originalSetItem("user_name", me.name);
            }
          }
          return;
        }

        const res = await originalFetch(`${SERVER_IP}/api/staff`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const usersList = await res.json();
          const currentUser = usersList.find(
            (u: any) => u.phone === savedPhone || u.name === savedName
          );
          if (currentUser && currentUser.role) {
            const latestRole = currentUser.role.toUpperCase();
            roleRef.current = latestRole;
            setUserRole(latestRole);
            await originalSetItem("user_role", latestRole);
          }
        }
      } catch {}
    };

    syncUserInfo();
    if (!activeModalScreen) {
      loadDashboardData();
    }
  }, [activeModalScreen, activeTab, loadDashboardData]);

  const onPullRefresh = async () => {
    setRefreshing(true);
    await loadDashboardData();
    setRefreshing(false);
  };

  if (activeModalScreen === "CREATE_RETAIL")
    return <KhachLe onBack={() => openScreen(null)} />;
  if (activeModalScreen === "CREATE_AGENT")
    return <DaiLy onBack={() => openScreen(null)} />;
  if (activeModalScreen === "SETTINGS")
    return <CaiDat key={`settings-${resetKey}`} onBack={() => openScreen(null)} />;
  if (activeModalScreen === "REPORTS")
    return <BaoCao key={`reports-${resetKey}`} onBack={() => openScreen(null)} />;
  if (activeModalScreen === "PRODUCTION_HISTORY")
    return <LichSuDonHang key={`history-${resetKey}`} onBack={() => openScreen(null)} />;
  if (activeModalScreen === "QR_CODE")
    return <MaQR key={`qr-${resetKey}`} onBack={() => openScreen(null)} />;

  const renderTabContent = () => {
    switch (activeTab) {
      case "HOME":
        return (
          <ScrollView
            style={styles.body}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 110 }}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onPullRefresh} tintColor="#2563EB" />
            }
          >
            {/* 2 THẺ TỔNG QUAN TRONG NGÀY */}
            <View style={styles.statsContainer}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => changeTab("ORDERS", "NEED_PICKUP")}
                style={styles.statCard}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 8,
                  }}
                >
                  <Text
                    style={[styles.statLabel, { marginBottom: 0 }]}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    Đơn hôm nay
                  </Text>
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 9,
                      backgroundColor: "#EFF6FF",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons name="receipt-outline" size={15} color="#2563EB" />
                  </View>
                </View>
                <Text style={styles.statValue} numberOfLines={1} allowFontScaling={false}>
                  {todayStats.orders}
                </Text>
                <Text
                  style={{ fontSize: 11, color: "#64748B", fontWeight: "700", marginTop: 4 }}
                  numberOfLines={1}
                  allowFontScaling={false}
                >
                  Đang trong kho: {todayStats.activeWarehouseCount}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => changeTab("FINANCE")}
                style={styles.statCard}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 8,
                  }}
                >
                  <Text
                    style={[styles.statLabel, { marginBottom: 0 }]}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    Thu hôm nay
                  </Text>
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 9,
                      backgroundColor: "#ECFDF5",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Ionicons name="cash-outline" size={15} color="#10B981" />
                  </View>
                </View>
                <Text
                  style={[styles.statValue, { color: "#059669" }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  allowFontScaling={false}
                >
                  {todayStats.revenue.toLocaleString("vi-VN")}đ
                </Text>
                <Text
                  style={{ fontSize: 11, color: "#10B981", fontWeight: "700", marginTop: 4 }}
                  numberOfLines={1}
                  allowFontScaling={false}
                >
                  Tự động vào sổ quỹ
                </Text>
              </TouchableOpacity>
            </View>

            {/* BANNER THÔNG BÁO ĐẶT LỊCH MỚI TỪ WEBSITE */}
            {todayStats.webBookingsPending > 0 && (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => changeTab("ORDERS", "WEB_BOOKING")}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: "#2563EB",
                  borderRadius: 20,
                  padding: 15,
                  marginBottom: 20,
                  shadowColor: "#2563EB",
                  shadowOffset: { width: 0, height: 8 },
                  shadowOpacity: 0.25,
                  shadowRadius: 14,
                  elevation: 4,
                }}
              >
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 14,
                    backgroundColor: "rgba(255,255,255,0.2)",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 12,
                  }}
                >
                  <Ionicons name="globe-outline" size={22} color="#FFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{ color: "#FFF", fontSize: 14, fontWeight: "900" }}
                    allowFontScaling={false}
                  >
                    {todayStats.webBookingsPending} lịch đặt mới từ website
                  </Text>
                  <Text
                    style={{ color: "#DBEAFE", fontSize: 12, fontWeight: "600", marginTop: 2 }}
                    allowFontScaling={false}
                  >
                    Chạm để xem địa chỉ, khung giờ hẹn & đi lấy chăn
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#FFF" />
              </TouchableOpacity>
            )}

            {/* LƯỚI 6 PHÂN HỆ NGHIỆP VỤ */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle} allowFontScaling={false}>
                Phân hệ nghiệp vụ
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 }}>
                {QUICK_ACTIONS.map((item) => (
                  <View key={item.id} style={styles.gridItemWrapper}>
                    <TouchableOpacity
                      activeOpacity={0.78}
                      style={styles.gridButton}
                      onPress={() => openScreen(item.id)}
                    >
                      <View style={[styles.iconContainer, { backgroundColor: item.bg }]}>
                        <Ionicons name={item.icon} size={23} color={item.tint} />
                      </View>
                      <Text style={styles.gridText} numberOfLines={1} allowFontScaling={false}>
                        {item.name}
                      </Text>
                      <Text
                        style={{
                          fontSize: 10,
                          color: "#94A3B8",
                          fontWeight: "600",
                          marginTop: 2,
                        }}
                        numberOfLines={1}
                        allowFontScaling={false}
                      >
                        {item.sub}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </View>

            {/* CƠ CẤU SẢN LƯỢNG GIẶT TRONG NGÀY */}
            <View style={styles.section}>
              <View style={styles.qtyHeaderBox}>
                <Text
                  style={[styles.sectionTitle, { marginBottom: 0, marginTop: 0 }]}
                  allowFontScaling={false}
                >
                  Sản lượng hôm nay
                </Text>
                <View style={styles.qtyBadge}>
                  <Text style={styles.qtyBadgeText} allowFontScaling={false}>
                    {todayStats.totalItems} món
                  </Text>
                </View>
              </View>

              <View style={styles.formCard}>
                {todayStats.itemsSummary.length === 0 ? (
                  <View style={{ alignItems: "center", paddingVertical: 14 }}>
                    <Ionicons name="layers-outline" size={30} color="#CBD5E1" />
                    <Text style={[styles.qtyEmptyText, { marginTop: 4 }]} allowFontScaling={false}>
                      Chưa ghi nhận sản phẩm nào trong ngày hôm nay
                    </Text>
                  </View>
                ) : (
                  <View>
                    {(() => {
                      const sorted = [...todayStats.itemsSummary].sort((a, b) => b.qty - a.qty);
                      const top4 = sorted.slice(0, 4);
                      const others = sorted.slice(4);
                      const otherQty = others.reduce((sum, item) => sum + item.qty, 0);
                      const displayData =
                        otherQty > 0
                          ? [...top4, { name: "Các món khác", qty: otherQty }]
                          : top4;

                      const colors = ["#2563EB", "#FF5B37", "#10B981", "#F59E0B", "#64748B"];

                      return (
                        <View>
                          <View style={styles.progressBarWrapper}>
                            {displayData.map((item, index) => (
                              <View
                                key={index}
                                style={{
                                  flex: item.qty,
                                  backgroundColor: colors[index],
                                  borderRightWidth: index === displayData.length - 1 ? 0 : 2,
                                  borderRightColor: "#FFF",
                                }}
                              />
                            ))}
                          </View>

                          <View style={styles.legendContainer}>
                            {displayData.map((item, index) => (
                              <View key={index} style={styles.legendItem}>
                                <View
                                  style={[
                                    styles.legendColorBox,
                                    { backgroundColor: colors[index] },
                                  ]}
                                />
                                <View style={styles.legendTextContainer}>
                                  <Text
                                    style={styles.legendName}
                                    numberOfLines={2}
                                    allowFontScaling={false}
                                  >
                                    {item.name}
                                  </Text>
                                  <Text style={styles.legendQtyValue} allowFontScaling={false}>
                                    {item.qty} <Text style={styles.legendQtyLabel}>món</Text>
                                  </Text>
                                </View>
                              </View>
                            ))}
                          </View>
                        </View>
                      );
                    })()}
                  </View>
                )}
              </View>
            </View>
          </ScrollView>
        );
      case "ORDERS":
        return <KhoChan key={`orders-${resetKey}-${khoInitialTab}`} initialStatusTab={khoInitialTab} />;
      case "CRM":
        return <CRM key={`crm-${resetKey}`} />;
      case "FINANCE":
        return <ThuChi key={`finance-${resetKey}`} />;
      case "ACCOUNT":
        return <CaNhan key={`account-${resetKey}`} onLogout={handleAppLogout} />;
      default:
        return null;
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle={activeTab === "HOME" ? "light-content" : "dark-content"}
        backgroundColor={activeTab === "HOME" ? "#0F172A" : "#FFFFFF"}
      />

      {activeTab === "HOME" && (
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.userInfo}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText} allowFontScaling={false}>
                  {adminName ? adminName.charAt(0).toUpperCase() : "S"}
                </Text>
              </View>
              <View style={{ justifyContent: "center", flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <View
                    style={{
                      backgroundColor:
                        userRole === "ADMIN"
                          ? "rgba(16, 185, 129, 0.2)"
                          : "rgba(245, 158, 11, 0.22)",
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                      borderRadius: 6,
                    }}
                  >
                    <Text
                      allowFontScaling={false}
                      style={{
                        color: userRole === "ADMIN" ? "#6EE7B7" : "#FCD34D",
                        fontSize: 10,
                        fontWeight: "900",
                      }}
                    >
                      {userRole === "ADMIN" ? "QUẢN LÝ" : "NHÂN VIÊN"}
                    </Text>
                  </View>
                  <Text style={styles.greeting} numberOfLines={1} allowFontScaling={false}>
                    Tiệm Giặt Chăn
                  </Text>
                </View>
                <Text style={styles.userName} numberOfLines={1} allowFontScaling={false}>
                  {adminName}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <TouchableOpacity
                onPress={() => setShowNoti(true)}
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 14,
                  backgroundColor: "rgba(255,255,255,0.1)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="notifications-outline" size={22} color="#FFF" />
                {urgentOrders.length > 0 && (
                  <View style={styles.urgentBadgeContainer}>
                    <Text style={styles.urgentBadgeText} allowFontScaling={false}>
                      {urgentOrders.length}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={openMenu}
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 14,
                  backgroundColor: "rgba(255,255,255,0.1)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="ellipsis-vertical" size={20} color="#FFF" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      <View style={{ flex: 1 }}>{renderTabContent()}</View>

      {/* THANH ĐIỀU HƯỚNG DƯỚI CÙNG */}
      <View style={styles.bottomBar}>
        {BOTTOM_TABS.map((t) => {
          const isActive = activeTab === t.id;
          const showBadge = t.id === "ORDERS" && todayStats.webBookingsPending > 0;
          return (
            <TouchableOpacity
              key={t.id}
              style={styles.tabItem}
              activeOpacity={0.75}
              onPress={() =>
                changeTab(t.id, t.id === "ORDERS" ? "NEED_PICKUP" : undefined)
              }
            >
              <View
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 4,
                  borderRadius: 99,
                  backgroundColor: isActive ? "#EFF6FF" : "transparent",
                  position: "relative",
                }}
              >
                <Ionicons
                  name={isActive ? t.activeIcon : t.icon}
                  size={21}
                  color={isActive ? "#2563EB" : "#94A3B8"}
                />
                {showBadge && (
                  <View
                    style={{
                      position: "absolute",
                      top: -2,
                      right: 4,
                      minWidth: 16,
                      height: 16,
                      borderRadius: 8,
                      backgroundColor: "#FF5B37",
                      alignItems: "center",
                      justifyContent: "center",
                      paddingHorizontal: 3,
                    }}
                  >
                    <Text
                      allowFontScaling={false}
                      style={{ color: "#FFF", fontSize: 9, fontWeight: "900" }}
                    >
                      {todayStats.webBookingsPending}
                    </Text>
                  </View>
                )}
              </View>
              <Text
                style={[styles.tabText, isActive && styles.tabTextActive]}
                numberOfLines={1}
                allowFontScaling={false}
              >
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Modal visible={showMenu} transparent={true} animationType="none" statusBarTranslucent={true}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => closeMenu()}>
          <Animated.View
            style={[
              styles.dropdownMenu,
              { width: 165, opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
            ]}
          >
            <TouchableOpacity
              style={styles.dropdownItemNoti}
              onPress={() => closeMenu(() => setShowNoti(true))}
            >
              <Ionicons name="notifications-outline" size={17} color="#0F172A" style={{ marginRight: 8 }} />
              <Text style={styles.dropdownItemTextNoti} allowFontScaling={false}>
                Thông báo
              </Text>
              {urgentOrders.length > 0 && (
                <View style={styles.dropdownNotiBadge}>
                  <Text style={styles.urgentBadgeText} allowFontScaling={false}>
                    {urgentOrders.length}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.dropdownLogoutBtn, { flexDirection: "row", alignItems: "center" }]}
              onPress={() => closeMenu(() => handleAppLogout())}
            >
              <Ionicons name="log-out-outline" size={17} color="#EF4444" style={{ marginRight: 8 }} />
              <Text style={styles.dropdownLogoutText} allowFontScaling={false}>
                Đăng xuất
              </Text>
            </TouchableOpacity>
          </Animated.View>
        </TouchableOpacity>
      </Modal>

      <NotificationModal
        visible={showNoti}
        onClose={() => setShowNoti(false)}
        urgentOrders={urgentOrders}
        onOpenWebBookings={() => changeTab("ORDERS", "WEB_BOOKING")}
      />
    </SafeAreaView>
  );
}