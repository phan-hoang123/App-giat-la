import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  FlatList,
  ActivityIndicator,
  Linking,
  Modal,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  Dimensions,
  RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { styles } from "../styles/globalStyles";
import { KhachHangService } from "../services/KhachHang";

export default function CRM() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [segment, setSegment] = useState<"ALL" | "WEB" | "VIP" | "AGENT">("ALL");
  const [isLoading, setIsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<string>("Tất cả");
  const [showLocationFilter, setShowLocationFilter] = useState(false);
  const [uniqueLocations, setUniqueLocations] = useState<string[]>(["Tất cả"]);
  const [searchLocQuery, setSearchLocQuery] = useState("");

  const fetchData = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const processed = await KhachHangService.getProcessedCustomers();
      setCustomers(processed);

      const addressMap = new Map<string, string>();
      processed.forEach((c: any) => {
        if (c.address && c.address.trim() !== "") {
          const cleanAddr = c.address.trim();
          const key = cleanAddr.toLowerCase();
          if (!addressMap.has(key)) addressMap.set(key, cleanAddr);
        }
      });
      setUniqueLocations(["Tất cả", ...Array.from(addressMap.values())].sort());
    } catch (error) {
      console.error("Lỗi tải dữ liệu CRM:", error);
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData(true);
    setRefreshing(false);
  };

  const filteredCustomers = customers.filter((c) => {
    const isVip = !c.isAgent && (c.totalSpent >= 1000000 || c.totalOrders >= 5);
    if (segment === "WEB" && !c.isWebCustomer) return false;
    if (segment === "VIP" && !isVip) return false;
    if (segment === "AGENT" && !c.isAgent) return false;

    const query = searchQuery.toLowerCase().trim();
    let matchSearch = true;
    if (query) {
      const nameLower = (c.name || "").toLowerCase();
      const matchPrefix =
        nameLower.startsWith(query) || nameLower.includes(` ${query}`);
      const initials = nameLower
        .split(" ")
        .filter((w: string) => w.length > 0)
        .map((w: string) => w.charAt(0))
        .join("");
      const matchInitials = initials.includes(query.replace(/\s/g, ""));
      const safePhone =
        c.phone && c.phone !== "Chưa có SĐT" ? c.phone.toLowerCase() : "";
      const matchPhone = safePhone.startsWith(query) || safePhone.includes(query);
      matchSearch = matchPrefix || matchInitials || matchPhone;
    }

    let matchLocation = true;
    if (selectedLocation !== "Tất cả") {
      const cusAddress = (c.address || "").trim().toLowerCase();
      matchLocation = cusAddress === selectedLocation.toLowerCase();
    }

    return matchSearch && matchLocation;
  });

  return (
    <View style={styles.container}>
      <View style={styles.moduleHeaderTop}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.moduleTitle} numberOfLines={1} allowFontScaling={false}>
            Khách Hàng & Đặt Lịch Web
          </Text>
          <Text
            style={{ fontSize: 12, color: "#64748B", fontWeight: "600", marginTop: 2 }}
            numberOfLines={1}
            allowFontScaling={false}
          >
            Tổng cộng {customers.length} khách hàng
          </Text>
        </View>
        <TouchableOpacity onPress={() => fetchData()} style={styles.refreshBtn}>
          <Ionicons name="refresh" size={19} color="#2563EB" />
        </TouchableOpacity>
      </View>

      {/* THANH TÌM KIẾM & LỌC PHÂN HẠNG */}
      <View
        style={{
          backgroundColor: "#FFF",
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderBottomColor: "#E2E8F0",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: "#F8FAFC",
            borderRadius: 14,
            paddingHorizontal: 12,
            borderWidth: 1,
            borderColor: "#E2E8F0",
          }}
        >
          <Ionicons name="search-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
          <TextInput
            style={{ flex: 1, paddingVertical: 10, fontSize: 14, color: "#0F172A" }}
            placeholder="Tìm tên khách, SĐT..."
            placeholderTextColor="#94A3B8"
            allowFontScaling={false}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery !== "" && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: 10, gap: 8 }}
        >
          {[
            { id: "ALL", label: "Tất cả" },
            { id: "WEB", label: "🌐 Khách Web" },
            { id: "VIP", label: "👑 Khách VIP" },
            { id: "AGENT", label: "🏢 Đại lý" },
          ].map((item) => (
            <TouchableOpacity
              key={item.id}
              onPress={() => setSegment(item.id as any)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 99,
                backgroundColor: segment === item.id ? "#0F172A" : "#F1F5F9",
              }}
            >
              <Text
                numberOfLines={1}
                allowFontScaling={false}
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: segment === item.id ? "#FFF" : "#475569",
                }}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color="#2563EB" style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={filteredCustomers}
          keyExtractor={(item, index) => `${item.phone}_${index}`}
          contentContainerStyle={styles.crmListContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563EB" />
          }
          ListHeaderComponent={
            <View style={styles.crmListHeader}>
              <Text style={styles.crmTotalText} allowFontScaling={false}>
                HIỂN THỊ: {filteredCustomers.length} KHÁCH
              </Text>

              <TouchableOpacity
                style={[styles.crmLocFilterBtn, { backgroundColor: "#EFF6FF" }]}
                onPress={() => setShowLocationFilter(true)}
              >
                <Ionicons name="location-outline" size={13} color="#2563EB" style={{ marginRight: 4 }} />
                <Text
                  style={[styles.crmLocFilterText, { color: "#1D4ED8" }]}
                  numberOfLines={1}
                  allowFontScaling={false}
                >
                  {selectedLocation.length > 14
                    ? selectedLocation.substring(0, 14) + "..."
                    : selectedLocation}
                </Text>
                <Ionicons name="chevron-down" size={12} color="#2563EB" />
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item: cus }) => {
            const isVip = !cus.isAgent && (cus.totalSpent >= 1000000 || cus.totalOrders >= 5);
            return (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setSelectedCustomer(cus)}
                style={{
                  backgroundColor: "#FFF",
                  borderRadius: 20,
                  padding: 15,
                  marginBottom: 12,
                  borderWidth: 1,
                  borderColor: cus.pendingWebBookings > 0 ? "#93C5FD" : "#E2E8F0",
                  shadowColor: "#0F172A",
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.04,
                  shadowRadius: 10,
                  elevation: 2,
                }}
              >
                <View style={styles.crmHeader}>
                  <View
                    style={[
                      styles.crmAvatar,
                      { borderRadius: 16 },
                      cus.isAgent
                        ? styles.crmAgentAvatar
                        : cus.isWebCustomer
                          ? { backgroundColor: "#DBEAFE" }
                          : null,
                    ]}
                  >
                    <Text
                      allowFontScaling={false}
                      style={[
                        styles.crmAvatarText,
                        cus.isAgent && styles.crmAgentAvatarText,
                      ]}
                    >
                      {cus.name ? cus.name.charAt(0).toUpperCase() : "K"}
                    </Text>
                  </View>

                  <View style={styles.crmCusInfoCol}>
                    <View style={styles.crmCusNameRow}>
                      <Text
                        style={[styles.crmName, styles.crmCusNameText]}
                        numberOfLines={1}
                        allowFontScaling={false}
                      >
                        {cus.name}
                      </Text>
                      {cus.isWebCustomer && (
                        <View
                          style={{
                            backgroundColor: "#EFF6FF",
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                            borderRadius: 6,
                            borderWidth: 1,
                            borderColor: "#BFDBFE",
                          }}
                        >
                          <Text
                            allowFontScaling={false}
                            style={{ color: "#1D4ED8", fontSize: 10, fontWeight: "900" }}
                          >
                            🌐 Web
                          </Text>
                        </View>
                      )}
                      {cus.isAgent ? (
                        <View style={styles.crmBadgeAgent}>
                          <Text style={styles.crmBadgeTextAgent} allowFontScaling={false}>
                            Đại lý
                          </Text>
                        </View>
                      ) : (
                        isVip && (
                          <View style={styles.crmBadgeVip}>
                            <Text style={styles.crmBadgeTextVip} allowFontScaling={false}>
                              VIP
                            </Text>
                          </View>
                        )
                      )}
                    </View>

                    {cus.phone && cus.phone !== "Chưa có SĐT" ? (
                      <TouchableOpacity
                        activeOpacity={0.6}
                        style={styles.crmPhoneTouch}
                        onPress={() => Linking.openURL(`tel:${cus.phone}`)}
                      >
                        <Text
                          style={[styles.crmPhone, styles.crmPhoneLinkText]}
                          allowFontScaling={false}
                        >
                          📞 {cus.phone}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <Text
                        style={[styles.crmPhone, styles.crmPhoneEmptyText]}
                        allowFontScaling={false}
                      >
                        Chưa lưu SĐT
                      </Text>
                    )}

                    {cus.address ? (
                      <Text
                        style={{ fontSize: 11, color: "#64748B", marginTop: 2 }}
                        numberOfLines={1}
                        allowFontScaling={false}
                      >
                        📍 {cus.address}
                      </Text>
                    ) : null}
                  </View>

                  <Ionicons name="chevron-forward" size={18} color="#CBD5E1" />
                </View>

                {/* CHỈ SỐ MINI TRÊN THẺ KHÁCH */}
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginTop: 12,
                    paddingTop: 10,
                    borderTopWidth: 1,
                    borderTopColor: "#F1F5F9",
                  }}
                >
                  <Text
                    style={{ fontSize: 12, color: "#64748B", fontWeight: "700" }}
                    allowFontScaling={false}
                  >
                    Tổng đơn:{" "}
                    <Text style={{ color: "#0F172A", fontWeight: "900" }}>{cus.totalOrders}</Text>
                    {cus.webBookingsCount > 0 ? ` • Web: ${cus.webBookingsCount}` : ""}
                  </Text>
                  <Text
                    style={{ fontSize: 13, color: "#059669", fontWeight: "900" }}
                    allowFontScaling={false}
                  >
                    {(cus.totalSpent || 0).toLocaleString("vi-VN")}đ
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* POPUP LỌC ĐỊA ĐIỂM */}
      <Modal
        visible={showLocationFilter}
        transparent={true}
        animationType="slide"
        statusBarTranslucent={true}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.locModalOverlay}
        >
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setShowLocationFilter(false)}
          />
          <View
            style={[
              styles.locModalBox,
              {
                maxHeight: Dimensions.get("window").height * 0.82,
                paddingBottom: Platform.OS === "ios" ? 35 : 25,
              },
            ]}
          >
            <View style={styles.locModalHeader}>
              <Text style={styles.locModalTitle} allowFontScaling={false}>
                Lọc theo khu vực
              </Text>
              <TouchableOpacity
                onPress={() => setShowLocationFilter(false)}
                style={styles.locModalCloseBtn}
              >
                <Ionicons name="close" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>

            <View style={styles.locSearchWrapper}>
              <View style={styles.locSearchBox}>
                <Ionicons name="search-outline" size={16} color="#64748B" style={{ marginRight: 8 }} />
                <TextInput
                  style={styles.locSearchInput}
                  placeholder="Tìm quận, thôn, xóm, phường..."
                  placeholderTextColor="#94A3B8"
                  allowFontScaling={false}
                  value={searchLocQuery}
                  onChangeText={setSearchLocQuery}
                  autoCorrect={false}
                />
                {searchLocQuery.length > 0 && (
                  <TouchableOpacity
                    onPress={() => setSearchLocQuery("")}
                    style={styles.locSearchClearWrap}
                  >
                    <Ionicons name="close-circle" size={17} color="#94A3B8" />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <ScrollView
              style={styles.locListScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.locListContent}>
                {(() => {
                  const otherLocations = uniqueLocations
                    .filter((loc) => loc !== "Tất cả")
                    .filter(
                      (loc) =>
                        searchLocQuery === "" ||
                        loc.toLowerCase().includes(searchLocQuery.toLowerCase().trim())
                    )
                    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase(), "vi"));
                  const sortedLocations = ["Tất cả", ...otherLocations];

                  return sortedLocations.map((loc, idx) => (
                    <TouchableOpacity
                      key={idx}
                      style={[
                        styles.locItemBtn,
                        {
                          backgroundColor: selectedLocation === loc ? "#EFF6FF" : "#FFF",
                          borderColor: selectedLocation === loc ? "#BFDBFE" : "transparent",
                        },
                      ]}
                      onPress={() => {
                        setSelectedLocation(loc);
                        setShowLocationFilter(false);
                      }}
                    >
                      <Text
                        allowFontScaling={false}
                        style={{
                          color: selectedLocation === loc ? "#2563EB" : "#334155",
                          fontWeight: selectedLocation === loc ? "900" : "600",
                          fontSize: 15,
                        }}
                      >
                        {loc === "Tất cả" ? "Tất cả khu vực" : `📍 ${loc}`}
                      </Text>
                    </TouchableOpacity>
                  ));
                })()}
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* POPUP HỒ SƠ CHI TIẾT KHÁCH HÀNG */}
      <Modal
        visible={!!selectedCustomer}
        transparent={true}
        animationType="slide"
        statusBarTranslucent={true}
      >
        <View style={styles.khoPopupOverlayBottom}>
          <TouchableOpacity
            style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
            activeOpacity={1}
            onPress={() => setSelectedCustomer(null)}
          />
          <View style={[styles.khoPopupBoxBottom, { maxHeight: "86%" }]}>
            <View style={{ alignItems: "center", marginBottom: 18 }}>
              <View
                style={[
                  styles.cusModalAvatarWrap,
                  {
                    backgroundColor: selectedCustomer?.isAgent ? "#FEF3C7" : "#EFF6FF",
                    marginBottom: 10,
                  },
                ]}
              >
                <Text
                  allowFontScaling={false}
                  style={[
                    styles.cusModalAvatarText,
                    { color: selectedCustomer?.isAgent ? "#D97706" : "#2563EB" },
                  ]}
                >
                  {selectedCustomer?.name
                    ? selectedCustomer.name.charAt(0).toUpperCase()
                    : "K"}
                </Text>
              </View>
              <Text style={styles.cusModalName} allowFontScaling={false}>
                {selectedCustomer?.name}
              </Text>
              <Text style={styles.cusModalPhone} allowFontScaling={false}>
                {selectedCustomer?.phone || "Chưa có SĐT"}
              </Text>
              {selectedCustomer?.address ? (
                <Text
                  allowFontScaling={false}
                  style={{ fontSize: 12, color: "#64748B", marginTop: 4, textAlign: "center" }}
                >
                  📍 {selectedCustomer.address}
                </Text>
              ) : null}
            </View>

            <View style={[styles.cusStatsBox, { marginBottom: 16 }]}>
              <View style={styles.cusStatCol}>
                <Text style={styles.cusStatLabel} allowFontScaling={false}>
                  Tổng đơn
                </Text>
                <Text style={styles.cusStatValueVal} allowFontScaling={false}>
                  {selectedCustomer?.totalOrders}
                </Text>
              </View>
              <View style={styles.cusStatDivider} />
              <View style={styles.cusStatCol}>
                <Text style={styles.cusStatLabel} allowFontScaling={false}>
                  Đặt Web
                </Text>
                <Text
                  style={[styles.cusStatValueVal, { color: "#2563EB" }]}
                  allowFontScaling={false}
                >
                  {selectedCustomer?.webBookingsCount || 0}
                </Text>
              </View>
              <View style={styles.cusStatDivider} />
              <View style={styles.cusStatCol}>
                <Text style={styles.cusStatLabel} allowFontScaling={false}>
                  Chi tiêu
                </Text>
                <Text
                  style={styles.cusStatValueMoney}
                  adjustsFontSizeToFit
                  numberOfLines={1}
                  allowFontScaling={false}
                >
                  {selectedCustomer?.totalSpent?.toLocaleString("vi-VN")}đ
                </Text>
              </View>
            </View>

            {selectedCustomer?.recentOrders?.length > 0 && (
              <View style={{ marginBottom: 14, maxHeight: 210 }}>
                <Text
                  allowFontScaling={false}
                  style={{
                    fontSize: 12,
                    fontWeight: "900",
                    color: "#64748B",
                    marginBottom: 8,
                    textTransform: "uppercase",
                  }}
                >
                  Đơn giặt & Lịch hẹn gần đây
                </Text>
                <ScrollView showsVerticalScrollIndicator={false}>
                  {selectedCustomer.recentOrders.map((ord: any, i: number) => (
                    <View
                      key={ord.id || i}
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "center",
                        paddingVertical: 9,
                        borderBottomWidth: 1,
                        borderBottomColor: "#F1F5F9",
                      }}
                    >
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text
                          allowFontScaling={false}
                          style={{ fontSize: 12, fontWeight: "800", color: "#0F172A" }}
                        >
                          #{ord.code} • {ord.date} {ord.isWeb ? "🌐" : ""}
                        </Text>
                        <Text
                          allowFontScaling={false}
                          style={{ fontSize: 12, color: "#64748B", marginTop: 2 }}
                          numberOfLines={1}
                        >
                          {ord.items}
                        </Text>
                      </View>
                      <Text
                        allowFontScaling={false}
                        style={{ fontSize: 13, fontWeight: "900", color: "#FF5B37" }}
                      >
                        {ord.total > 0 ? `${ord.total.toLocaleString("vi-VN")}đ` : "Hẹn lấy"}
                      </Text>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            <View style={{ flexDirection: "row", gap: 10 }}>
              {selectedCustomer?.phone && selectedCustomer.phone !== "Chưa có SĐT" && (
                <TouchableOpacity
                  style={{
                    flex: 1,
                    backgroundColor: "#2563EB",
                    paddingVertical: 14,
                    borderRadius: 14,
                    alignItems: "center",
                    flexDirection: "row",
                    justifyContent: "center",
                    gap: 6,
                  }}
                  onPress={() => Linking.openURL(`tel:${selectedCustomer.phone}`)}
                >
                  <Ionicons name="call" size={16} color="#FFF" />
                  <Text
                    allowFontScaling={false}
                    style={{ color: "#FFF", fontSize: 14, fontWeight: "900" }}
                  >
                    Gọi ngay
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={{
                  flex: 1,
                  backgroundColor: "#F1F5F9",
                  paddingVertical: 14,
                  borderRadius: 14,
                  alignItems: "center",
                }}
                onPress={() => setSelectedCustomer(null)}
              >
                <Text
                  allowFontScaling={false}
                  style={{ color: "#334155", fontSize: 14, fontWeight: "800" }}
                >
                  Đóng lại
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}