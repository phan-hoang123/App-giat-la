import React, { useState, useEffect, useMemo } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  FlatList,
  ActivityIndicator,
  Linking,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { DonHangService } from "../services/DonHang";
import { TaiChinhService } from "../services/TaiChinh";
import { styles } from "../styles/globalStyles";
import BeautifulPopup from "../components/Popup";

interface PriceItem {
  id: number;
  name: string;
  price: number;
}

export default function KhoChan({
  initialStatusTab = "NEED_PICKUP",
}: {
  initialStatusTab?: "NEED_PICKUP" | "WEB_BOOKING" | "COMPLETED";
}) {
  const [statusTab, setStatusTab] = useState<"NEED_PICKUP" | "WEB_BOOKING" | "COMPLETED">(
    initialStatusTab
  );
  const [dateFilter, setDateFilter] = useState("ALL");
  const [orders, setOrders] = useState<any[]>([]);
  const [prices, setPrices] = useState<PriceItem[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [popup, setPopup] = useState<any>({ visible: false });
  const [selectedOrderDetail, setSelectedOrderDetail] = useState<any>(null);

  // State chế độ sửa đơn hàng (Chỉ ADMIN)
  const [isEditingOrder, setIsEditingOrder] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editPrefix, setEditPrefix] = useState("[KHÁCH LẺ] ");
  const [editSchedule, setEditSchedule] = useState("");
  const [unmatchedOriginalItems, setUnmatchedOriginalItems] = useState("");
  const [editQuantities, setEditQuantities] = useState<Record<string, number>>({});

  const [confirmPopup, setConfirmPopup] = useState<{
    visible: boolean;
    mode: "COMPLETE" | "PICKUP_WEB";
    orderData: any;
  }>({ visible: false, mode: "COMPLETE", orderData: null });

  const normalizePrices = (raw: any[]): PriceItem[] => {
    return (Array.isArray(raw) ? raw : []).map((p: any, idx: number) => ({
      id: Number(p.id ?? idx + 1),
      name: String(p.name || "").trim(),
      price: Number(String(p.price || "0").replace(/\D/g, "")) || 0,
    }));
  };

  const fetchOrders = async (silent = false) => {
    if (!silent) setIsLoading(true);
    const data = await DonHangService.getAllOrders();
    setOrders(data);
    if (!silent) setIsLoading(false);
  };

  const loadPrices = async (): Promise<PriceItem[]> => {
    const raw = await DonHangService.getPrices();
    const normalized = normalizePrices(raw);
    setPrices(normalized);
    return normalized;
  };

  useEffect(() => {
    fetchOrders();
    loadPrices();
    AsyncStorage.getItem("user_role")
      .then((role) => setIsAdmin((role || "").toUpperCase() === "ADMIN"))
      .catch(() => setIsAdmin(false));
  }, []);

  useEffect(() => {
    setStatusTab(initialStatusTab);
  }, [initialStatusTab]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchOrders(true), loadPrices()]);
    setRefreshing(false);
  };

  const closeDetailModal = () => {
    setSelectedOrderDetail(null);
    setIsEditingOrder(false);
    setIsSavingEdit(false);
  };

  const openEditMode = async (order: any) => {
    if (!isAdmin || !order || order.status === "COMPLETED") return;

    let priceList = prices;
    if (priceList.length === 0) {
      priceList = await loadPrices();
    }

    const { isAgent, isWeb, aggregatedItems, combinedNotesText, scheduleText } =
      DonHangService.parseOrderItems(order.itemsArr || [order.items || ""]);

    setEditName(order.customer_name || "");
    setEditPhone(
      order.customer_phone && order.customer_phone !== "Chưa có SĐT"
        ? order.customer_phone
        : ""
    );
    setEditAddress(order.address || "");
    setEditNote(combinedNotesText || "");
    setEditSchedule(scheduleText || "");
    setEditPrefix(
      isAgent ? "[ĐIỂM THU] " : isWeb ? "[WEB ĐẶT LỊCH] " : "[KHÁCH LẺ] "
    );

    const qtyMap: Record<string, number> = {};
    const unmatched: string[] = [];

    Object.entries(aggregatedItems).forEach(([rawName, qty]) => {
      const targetNorm = rawName.trim().toLowerCase();
      const matched = priceList.find((p) => p.name.trim().toLowerCase() === targetNorm);
      if (matched) {
        const key = String(matched.id);
        qtyMap[key] = (qtyMap[key] || 0) + qty;
      } else if (rawName.trim()) {
        unmatched.push(qty > 1 ? `${qty} ${rawName.trim()}` : rawName.trim());
      }
    });

    setEditQuantities(qtyMap);
    setUnmatchedOriginalItems(unmatched.join(", "));
    setIsEditingOrder(true);
  };

  const adjustItemQty = (priceId: number, delta: number) => {
    const key = String(priceId);
    setEditQuantities((prev) => {
      const next = Math.max(0, (prev[key] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return { ...prev, [key]: next };
    });
  };

  const editTotalAmount = useMemo(() => {
    return prices.reduce(
      (sum, p) => sum + (editQuantities[String(p.id)] || 0) * p.price,
      0
    );
  }, [prices, editQuantities]);

  const editTotalItemsCount = useMemo(() => {
    return Object.values(editQuantities).reduce((sum, q) => sum + q, 0);
  }, [editQuantities]);

  const handleSaveOrderEdit = async () => {
    if (!isAdmin || !selectedOrderDetail) return;

    const trimmedName = editName.trim();
    if (!trimmedName) {
      setPopup({
        visible: true,
        type: "ERROR",
        title: "Thiếu thông tin",
        message: "Vui lòng nhập tên khách hàng.",
      });
      return;
    }

    const chosenItems = prices.filter((p) => (editQuantities[String(p.id)] || 0) > 0);
    if (chosenItems.length === 0 || editTotalAmount <= 0) {
      setPopup({
        visible: true,
        type: "ERROR",
        title: "Chưa chọn món",
        message: "Vui lòng chọn ít nhất 1 món trong bảng giá.",
      });
      return;
    }

    const itemsPart = chosenItems
      .map((p) => `${editQuantities[String(p.id)]} ${p.name.trim()}`)
      .join(" + ");

    let finalItems = `${editPrefix}${itemsPart}`;
    if (editSchedule) {
      finalItems += ` | Hẹn lấy: ${editSchedule}`;
    }
    if (editNote.trim()) {
      finalItems += ` - Ghi chú: ${editNote.trim()}`;
    }

    const ids: number[] =
      Array.isArray(selectedOrderDetail.originalIds) &&
      selectedOrderDetail.originalIds.length > 0
        ? selectedOrderDetail.originalIds
        : [selectedOrderDetail.id];

    const primaryId = ids[0];
    const extraIds = ids.slice(1);

    try {
      setIsSavingEdit(true);
      await DonHangService.updateOrder(primaryId, {
        customer_name: trimmedName,
        customer_phone: editPhone.trim(),
        address: editAddress.trim(),
        items: finalItems,
        total_amount: editTotalAmount,
        merged_ids: extraIds,
      });

      closeDetailModal();
      setPopup({
        visible: true,
        type: "SUCCESS",
        title: "Đã Cập Nhật",
        message: "Đã lưu thay đổi đơn hàng theo bảng giá mới!",
      });
      fetchOrders(true);
    } catch (err: any) {
      setIsSavingEdit(false);
      setPopup({
        visible: true,
        type: "ERROR",
        title: "Không thể lưu",
        message: err?.message || "Có lỗi khi cập nhật đơn hàng.",
      });
    }
  };

  const handleCompleteOrder = async (
    orderIds: number[],
    totalAmount: number,
    customerName: string,
    customerPhone: string
  ) => {
    try {
      const { allTransactionsRecorded } = await DonHangService.markOrdersAsCompleted(orderIds);
      if (totalAmount > 0 && !allTransactionsRecorded) {
        await TaiChinhService.createTransaction(
          "IN",
          totalAmount,
          `${customerName} ${customerPhone ? `(${customerPhone})` : ""}`
        );
      }
      setPopup({
        visible: true,
        type: "SUCCESS",
        title: "Đã Xong",
        message: "Đã thu tiền và trả đồ!",
      });
      setSearchQuery("");
      fetchOrders();
    } catch (err: any) {
      setPopup({
        visible: true,
        type: "ERROR",
        title: "Lỗi",
        message: err?.message || "Có lỗi mạng hoặc phân quyền khi trả hàng.",
      });
    }
  };

  const handleConfirmWebPickup = async (orderIds: number[], customerName: string) => {
    try {
      await DonHangService.confirmWebBookingPickup(orderIds);
      setPopup({
        visible: true,
        type: "SUCCESS",
        title: "Đã Nhận Đồ",
        message: `Đã đưa đơn đặt lịch Web của ${customerName} vào Kho Giặt!`,
      });
      setStatusTab("NEED_PICKUP");
      fetchOrders();
    } catch {
      setPopup({
        visible: true,
        type: "ERROR",
        title: "Lỗi",
        message: "Không thể xác nhận lịch đặt Web lúc này.",
      });
    }
  };

  const webBookingCount = orders.filter((o) => o.status === "WEB_BOOKING").length;
  const activeKhoCount = orders.filter(
    (o) => o.status === "NEED_PICKUP" || o.status === "PROCESSING"
  ).length;
  const sortedOrders = DonHangService.processOrdersForKho(
    orders,
    statusTab,
    dateFilter,
    searchQuery
  );

  const renderOrder = ({ item: order }: { item: any }) => {
    const { isAgent, isWeb, itemArr, combinedNotesText, scheduleText, isUrgent } =
      DonHangService.parseOrderItems(order.itemsArr);
    const isWebPending = order.status === "WEB_BOOKING";

    return (
      <View style={styles.khoOrderWrapper}>
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => {
            setIsEditingOrder(false);
            setSelectedOrderDetail(order);
          }}
          style={[
            styles.khoOrderCard,
            {
              borderColor: isWebPending
                ? "#93C5FD"
                : isUrgent
                  ? "#FECACA"
                  : isAgent
                    ? "#FDE68A"
                    : "#E2E8F0",
              backgroundColor: isWebPending ? "#F8FAFF" : "#FFFFFF",
            },
          ]}
        >
          {/* DÒNG 1: HUY HIỆU + TÊN KHÁCH + GIÁ */}
          <View style={styles.khoOrderRow1}>
            <View style={styles.khoOrderInfoCol}>
              <View style={[styles.khoOrderNameRow, { flexWrap: "wrap", gap: 5 }]}>
                {(isWeb || isWebPending) && (
                  <View
                    style={{
                      backgroundColor: "#DBEAFE",
                      paddingHorizontal: 7,
                      paddingVertical: 2,
                      borderRadius: 6,
                    }}
                  >
                    <Text
                      allowFontScaling={false}
                      style={{ fontSize: 10, fontWeight: "900", color: "#1D4ED8" }}
                    >
                      🌐 LỊCH WEB
                    </Text>
                  </View>
                )}
                {isAgent && (
                  <View style={styles.khoAgentBadge}>
                    <Text style={styles.khoAgentBadgeText} allowFontScaling={false}>
                      ĐẠI LÝ
                    </Text>
                  </View>
                )}
                {isUrgent && (
                  <View
                    style={{
                      backgroundColor: "#FEE2E2",
                      paddingHorizontal: 7,
                      paddingVertical: 2,
                      borderRadius: 6,
                    }}
                  >
                    <Text
                      allowFontScaling={false}
                      style={{ fontSize: 10, fontWeight: "900", color: "#DC2626" }}
                    >
                      🔥 GẤP
                    </Text>
                  </View>
                )}
                <Text
                  style={styles.khoCustomerName}
                  numberOfLines={1}
                  allowFontScaling={false}
                >
                  {order.customer_name}
                </Text>
              </View>

              <Text
                style={[styles.khoOrderDate, { marginTop: 3 }]}
                numberOfLines={1}
                allowFontScaling={false}
              >
                {`#${order.order_code} • ${new Date(order.created_at).toLocaleDateString("vi-VN")}${
                  combinedNotesText ? ` • ${combinedNotesText}` : ""
                }`}
              </Text>

              {scheduleText !== "" && (
                <View
                  style={{
                    marginTop: 5,
                    alignSelf: "flex-start",
                    backgroundColor: "#EEF2FF",
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 7,
                  }}
                >
                  <Text
                    allowFontScaling={false}
                    style={{ fontSize: 11, fontWeight: "800", color: "#4338CA" }}
                  >
                    ⏰ Hẹn lấy: {scheduleText}
                  </Text>
                </View>
              )}
            </View>

            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[
                styles.khoOrderPrice,
                {
                  color: order.total_amount > 0 ? "#FF5B37" : "#64748B",
                  fontSize: order.total_amount > 0 ? 16 : 12,
                },
              ]}
            >
              {order.total_amount > 0
                ? `${order.total_amount.toLocaleString("vi-VN")}đ`
                : "Cân tại nơi"}
            </Text>
          </View>

          <View style={[styles.khoDivider, { marginVertical: 8 }]} />

          {/* DÒNG 2: DANH SÁCH MÓN ĐỒ */}
          <View style={styles.khoTagsRow}>
            {itemArr.slice(0, 2).map((item: string, idx: number) => (
              <View key={idx} style={styles.khoTagItem}>
                <Text style={styles.khoTagText} numberOfLines={1} allowFontScaling={false}>
                  {item}
                </Text>
              </View>
            ))}
            {itemArr.length > 2 && (
              <View style={styles.khoTagMore}>
                <Text style={styles.khoTagMoreText} allowFontScaling={false}>
                  {`+${itemArr.length - 2} món`}
                </Text>
              </View>
            )}
          </View>

          {/* DÒNG 3: LIÊN HỆ & NÚT XỬ LÝ */}
          <View style={styles.khoAddressRow}>
            <View style={styles.khoAddressCol}>
              {order.customer_phone ? (
                <TouchableOpacity
                  onPress={(e) => {
                    e.stopPropagation();
                    const safeDial = String(order.customer_phone || "").replace(/[^\d+]/g, "");
                    if (safeDial.length >= 8) {
                      Linking.openURL(`tel:${safeDial}`);
                    }
                  }}
                >
                  <Text
                    allowFontScaling={false}
                    style={{
                      fontSize: 12,
                      color: "#2563EB",
                      fontWeight: "800",
                      marginBottom: 2,
                    }}
                  >
                    📞 {order.customer_phone}
                  </Text>
                </TouchableOpacity>
              ) : null}
              {order.address && !order.address.includes("mang tới") ? (
                <Text style={styles.khoAddressText} numberOfLines={2} allowFontScaling={false}>
                  📍 {order.address}
                </Text>
              ) : !order.customer_phone ? (
                <Text style={styles.khoAddressEmpty} allowFontScaling={false}>
                  Chạm thẻ để xem chi tiết lô
                </Text>
              ) : null}
            </View>

            <View style={styles.khoActionCol}>
              {isWebPending ? (
                <TouchableOpacity
                  style={{
                    backgroundColor: "#2563EB",
                    paddingVertical: 9,
                    paddingHorizontal: 13,
                    borderRadius: 11,
                    alignItems: "center",
                  }}
                  onPress={(e) => {
                    e.stopPropagation();
                    setConfirmPopup({
                      visible: true,
                      mode: "PICKUP_WEB",
                      orderData: {
                        ids: order.originalIds,
                        amount: order.total_amount,
                        name: order.customer_name,
                        phone: order.customer_phone,
                      },
                    });
                  }}
                >
                  <Text
                    allowFontScaling={false}
                    numberOfLines={1}
                    style={{ color: "#FFF", fontSize: 12, fontWeight: "900" }}
                  >
                    Nhận Vào Kho
                  </Text>
                </TouchableOpacity>
              ) : order.status !== "COMPLETED" ? (
                <TouchableOpacity
                  style={[
                    styles.khoReturnBtn,
                    { backgroundColor: "#10B981", borderRadius: 11, paddingHorizontal: 14 },
                  ]}
                  onPress={(e) => {
                    e.stopPropagation();
                    setConfirmPopup({
                      visible: true,
                      mode: "COMPLETE",
                      orderData: {
                        ids: order.originalIds,
                        amount: order.total_amount,
                        name: order.customer_name,
                        phone: order.customer_phone,
                      },
                    });
                  }}
                >
                  <Text style={styles.khoReturnBtnText} numberOfLines={1} allowFontScaling={false}>
                    ✔ Trả Hàng
                  </Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.khoCompletedBtn}>
                  <Text
                    style={[styles.khoCompletedBtnText, { color: "#10B981" }]}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    ✓ Đã giao
                  </Text>
                </View>
              )}
            </View>
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.khoContainer}>
      <View style={styles.moduleHeaderTop}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.moduleTitle} numberOfLines={1} allowFontScaling={false}>
            Kho Chăn & Lịch Đặt Web
          </Text>
          <Text
            style={{ fontSize: 12, color: "#64748B", fontWeight: "600", marginTop: 2 }}
            numberOfLines={1}
            allowFontScaling={false}
          >
            Trong kho: {activeKhoCount} • Lịch Web mới: {webBookingCount}
          </Text>
        </View>
        <TouchableOpacity onPress={() => fetchOrders()} style={styles.refreshBtn}>
          <Ionicons name="refresh" size={19} color="#2563EB" />
        </TouchableOpacity>
      </View>

      <View style={styles.khoSearchWrapper}>
        <View
          style={[
            styles.khoSearchBox,
            { backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#E2E8F0" },
          ]}
        >
          <Ionicons name="search-outline" size={18} color="#64748B" style={{ marginRight: 8 }} />
          <TextInput
            style={styles.khoSearchInput}
            placeholder="Tìm tên khách, SĐT, mã đơn..."
            placeholderTextColor="#94A3B8"
            allowFontScaling={false}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery !== "" && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <Ionicons name="close-circle" size={19} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {searchQuery === "" && (
        <View style={styles.khoFilterWrapper}>
          <View style={[styles.khoStatusRow, { gap: 6 }]}>
            <TouchableOpacity
              style={[
                styles.statusTab,
                {
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  paddingHorizontal: 6,
                  minHeight: 42,
                },
                statusTab === "NEED_PICKUP" && {
                  backgroundColor: "#EFF6FF",
                  borderColor: "#2563EB",
                },
              ]}
              onPress={() => setStatusTab("NEED_PICKUP")}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                allowFontScaling={false}
                style={[
                  styles.statusTabText,
                  { textAlign: "center" },
                  statusTab === "NEED_PICKUP" && { color: "#2563EB", fontWeight: "900" },
                ]}
              >
                Trong kho ({activeKhoCount})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.statusTab,
                {
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "row",
                  gap: 4,
                  paddingHorizontal: 6,
                  minHeight: 42,
                },
                statusTab === "WEB_BOOKING" && {
                  backgroundColor: "#DBEAFE",
                  borderColor: "#1D4ED8",
                },
              ]}
              onPress={() => setStatusTab("WEB_BOOKING")}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                allowFontScaling={false}
                style={[
                  styles.statusTabText,
                  { textAlign: "center" },
                  statusTab === "WEB_BOOKING" && { color: "#1D4ED8", fontWeight: "900" },
                ]}
              >
                Lịch Web
              </Text>
              {webBookingCount > 0 && (
                <View
                  style={{
                    backgroundColor: "#FF5B37",
                    borderRadius: 99,
                    paddingHorizontal: 6,
                    paddingVertical: 1,
                  }}
                >
                  <Text
                    allowFontScaling={false}
                    style={{ color: "#FFF", fontSize: 10, fontWeight: "900" }}
                  >
                    {webBookingCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.statusTab,
                {
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  paddingHorizontal: 6,
                  minHeight: 42,
                },
                statusTab === "COMPLETED" && {
                  backgroundColor: "#ECFDF5",
                  borderColor: "#10B981",
                },
              ]}
              onPress={() => setStatusTab("COMPLETED")}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                allowFontScaling={false}
                style={[
                  styles.statusTabText,
                  { textAlign: "center" },
                  statusTab === "COMPLETED" && { color: "#059669", fontWeight: "900" },
                ]}
              >
                Đã trả
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.khoDateFilterContent}
          >
            {[
              { id: "ALL", label: "Tất cả" },
              { id: "TODAY", label: "Hôm nay" },
              { id: "WEEK", label: "Tuần này" },
            ].map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[
                  styles.khoDateFilterBtn,
                  { backgroundColor: dateFilter === t.id ? "#0F172A" : "#F1F5F9" },
                ]}
                onPress={() => setDateFilter(t.id)}
              >
                <Text
                  numberOfLines={1}
                  allowFontScaling={false}
                  style={[
                    styles.khoDateFilterText,
                    { color: dateFilter === t.id ? "#FFF" : "#64748B" },
                  ]}
                >
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {isLoading ? (
        <View style={styles.khoLoading}>
          <ActivityIndicator size="large" color="#2563EB" />
        </View>
      ) : (
        <FlatList
          style={styles.khoFlatList}
          showsVerticalScrollIndicator={false}
          data={sortedOrders}
          keyExtractor={(item, idx) => `${item.id || idx}`}
          renderItem={renderOrder}
          contentContainerStyle={styles.khoListContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563EB" />
          }
          ListEmptyComponent={
            <View style={styles.khoListEmpty}>
              <Ionicons name="file-tray-outline" size={54} color="#CBD5E1" />
              <Text style={styles.khoListEmptyText} allowFontScaling={false}>
                {statusTab === "WEB_BOOKING"
                  ? "Chưa có lịch hẹn lấy đồ mới nào từ Web."
                  : "Không tìm thấy đơn hàng nào khớp bộ lọc."}
              </Text>
            </View>
          }
        />
      )}

      {/* POPUP CHI TIẾT & SỬA ĐƠN HÀNG THEO BẢNG GIÁ */}
      <Modal
        visible={!!selectedOrderDetail}
        animationType="slide"
        transparent={true}
        statusBarTranslucent={true}
        onRequestClose={closeDetailModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.khoPopupOverlayBottom}
        >
          <TouchableOpacity
            style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
            activeOpacity={1}
            onPress={closeDetailModal}
          />
          <View
            style={[
              styles.khoPopupBoxBottom,
              isEditingOrder && { maxHeight: "90%" },
            ]}
          >
            <View style={styles.khoPopupHeader}>
              <Text style={styles.khoPopupTitle} numberOfLines={1} allowFontScaling={false}>
                {isEditingOrder
                  ? `Sửa đơn #${selectedOrderDetail?.order_code}`
                  : `Chi tiết #${selectedOrderDetail?.order_code}`}
              </Text>
              <TouchableOpacity
                onPress={closeDetailModal}
                style={styles.khoPopupCloseBtn}
              >
                <Ionicons name="close" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>

            {!isEditingOrder ? (
              <>
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: 20 }}
                >
                  {selectedOrderDetail?.itemsArr?.map((raw: string, idx: number) => {
                    const cleanedText = raw
                      .replace(/\[ĐIỂM THU\]\s*/g, "")
                      .replace(/\[KHÁCH LẺ\]\s*/g, "")
                      .replace(/\[WEB ĐẶT LỊCH\]\s*/g, "🌐 Đặt từ Web: ");
                    return (
                      <View
                        key={idx}
                        style={[
                          styles.khoPopupItemRow,
                          {
                            borderBottomWidth:
                              idx === selectedOrderDetail.itemsArr.length - 1 ? 0 : 1,
                            borderBottomColor: "#E2E8F0",
                          },
                        ]}
                      >
                        <Text style={styles.khoPopupItemText} allowFontScaling={false}>
                          {cleanedText}
                        </Text>
                      </View>
                    );
                  })}
                </ScrollView>

                <View style={{ flexDirection: "row", gap: 10 }}>
                  {isAdmin && selectedOrderDetail?.status !== "COMPLETED" && (
                    <TouchableOpacity
                      style={{
                        flex: 1,
                        backgroundColor: "#2563EB",
                        paddingVertical: 14,
                        borderRadius: 14,
                        alignItems: "center",
                        justifyContent: "center",
                        flexDirection: "row",
                        gap: 6,
                      }}
                      onPress={() => openEditMode(selectedOrderDetail)}
                    >
                      <Ionicons name="create-outline" size={18} color="#FFF" />
                      <Text
                        allowFontScaling={false}
                        style={{ color: "#FFF", fontSize: 15, fontWeight: "800" }}
                      >
                        Sửa đơn
                      </Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[
                      styles.khoPopupActionBtn,
                      isAdmin &&
                        selectedOrderDetail?.status !== "COMPLETED" && {
                          flex: 1,
                          marginTop: 0,
                          backgroundColor: "#F1F5F9",
                        },
                    ]}
                    onPress={closeDetailModal}
                  >
                    <Text
                      style={[
                        styles.khoPopupActionText,
                        isAdmin &&
                          selectedOrderDetail?.status !== "COMPLETED" && {
                            color: "#334155",
                          },
                      ]}
                      allowFontScaling={false}
                    >
                      Đóng lại
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <>
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{ paddingBottom: 16 }}
                >
                  {/* THÔNG TIN KHÁCH HÀNG */}
                  <Text
                    allowFontScaling={false}
                    style={{
                      fontSize: 12,
                      fontWeight: "800",
                      color: "#64748B",
                      marginBottom: 8,
                      textTransform: "uppercase",
                    }}
                  >
                    Thông tin khách hàng
                  </Text>

                  <TextInput
                    style={{
                      backgroundColor: "#F8FAFC",
                      borderWidth: 1,
                      borderColor: "#E2E8F0",
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      fontSize: 14,
                      color: "#0F172A",
                      marginBottom: 8,
                    }}
                    placeholder="Tên khách hàng"
                    placeholderTextColor="#94A3B8"
                    allowFontScaling={false}
                    value={editName}
                    onChangeText={setEditName}
                  />

                  <TextInput
                    style={{
                      backgroundColor: "#F8FAFC",
                      borderWidth: 1,
                      borderColor: "#E2E8F0",
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      fontSize: 14,
                      color: "#0F172A",
                      marginBottom: 8,
                    }}
                    placeholder="Số điện thoại"
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                    allowFontScaling={false}
                    value={editPhone}
                    onChangeText={setEditPhone}
                  />

                  <TextInput
                    style={{
                      backgroundColor: "#F8FAFC",
                      borderWidth: 1,
                      borderColor: "#E2E8F0",
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      fontSize: 14,
                      color: "#0F172A",
                      marginBottom: 8,
                    }}
                    placeholder="Địa chỉ"
                    placeholderTextColor="#94A3B8"
                    allowFontScaling={false}
                    value={editAddress}
                    onChangeText={setEditAddress}
                  />

                  <TextInput
                    style={{
                      backgroundColor: "#F8FAFC",
                      borderWidth: 1,
                      borderColor: "#E2E8F0",
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      fontSize: 14,
                      color: "#0F172A",
                      marginBottom: 14,
                    }}
                    placeholder="Ghi chú (VD: Lấy ngay, giặt kỹ...)"
                    placeholderTextColor="#94A3B8"
                    allowFontScaling={false}
                    value={editNote}
                    onChangeText={setEditNote}
                  />

                  {/* NỘI DUNG CŨ THAM CHIẾU NẾU KHÁCH ĐẶT TỪ WEB CHƯA KHỚP BẢNG GIÁ */}
                  {unmatchedOriginalItems !== "" && (
                    <View
                      style={{
                        backgroundColor: "#EFF6FF",
                        borderWidth: 1,
                        borderColor: "#BFDBFE",
                        borderRadius: 12,
                        padding: 10,
                        marginBottom: 12,
                      }}
                    >
                      <Text
                        allowFontScaling={false}
                        style={{ fontSize: 11, fontWeight: "800", color: "#1D4ED8" }}
                      >
                        Khách ghi nhận ban đầu:
                      </Text>
                      <Text
                        allowFontScaling={false}
                        style={{ fontSize: 13, color: "#1E3A8A", marginTop: 2 }}
                      >
                        {unmatchedOriginalItems}
                      </Text>
                    </View>
                  )}

                  {/* CHỌN MÓN THEO BẢNG GIÁ */}
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 8,
                    }}
                  >
                    <Text
                      allowFontScaling={false}
                      style={{
                        fontSize: 12,
                        fontWeight: "800",
                        color: "#64748B",
                        textTransform: "uppercase",
                      }}
                    >
                      Chọn món theo bảng giá
                    </Text>
                    <Text
                      allowFontScaling={false}
                      style={{ fontSize: 12, fontWeight: "800", color: "#2563EB" }}
                    >
                      Đã chọn: {editTotalItemsCount} món
                    </Text>
                  </View>

                  {prices.map((p) => {
                    const qty = editQuantities[String(p.id)] || 0;
                    const isSelected = qty > 0;
                    return (
                      <View
                        key={p.id}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          paddingVertical: 10,
                          paddingHorizontal: 12,
                          marginBottom: 8,
                          borderRadius: 14,
                          borderWidth: 1,
                          borderColor: isSelected ? "#93C5FD" : "#E2E8F0",
                          backgroundColor: isSelected ? "#F0F7FF" : "#FFFFFF",
                        }}
                      >
                        <View style={{ flex: 1, paddingRight: 10 }}>
                          <Text
                            allowFontScaling={false}
                            numberOfLines={2}
                            style={{
                              fontSize: 14,
                              fontWeight: isSelected ? "800" : "600",
                              color: "#0F172A",
                            }}
                          >
                            {p.name}
                          </Text>
                          <Text
                            allowFontScaling={false}
                            style={{
                              fontSize: 12,
                              fontWeight: "700",
                              color: "#059669",
                              marginTop: 2,
                            }}
                          >
                            {p.price.toLocaleString("vi-VN")}đ
                          </Text>
                        </View>

                        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                          <TouchableOpacity
                            onPress={() => adjustItemQty(p.id, -1)}
                            disabled={qty === 0}
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 10,
                              backgroundColor: qty > 0 ? "#E2E8F0" : "#F1F5F9",
                              alignItems: "center",
                              justifyContent: "center",
                              opacity: qty > 0 ? 1 : 0.45,
                            }}
                          >
                            <Ionicons name="remove" size={18} color="#0F172A" />
                          </TouchableOpacity>

                          <Text
                            allowFontScaling={false}
                            style={{
                              minWidth: 22,
                              textAlign: "center",
                              fontSize: 15,
                              fontWeight: "900",
                              color: isSelected ? "#2563EB" : "#64748B",
                            }}
                          >
                            {qty}
                          </Text>

                          <TouchableOpacity
                            onPress={() => adjustItemQty(p.id, 1)}
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 10,
                              backgroundColor: "#2563EB",
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <Ionicons name="add" size={18} color="#FFF" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </ScrollView>

                {/* TỔNG TIỀN & NÚT LƯU */}
                <View
                  style={{
                    borderTopWidth: 1,
                    borderTopColor: "#E2E8F0",
                    paddingTop: 12,
                    marginTop: 4,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 12,
                    }}
                  >
                    <Text
                      allowFontScaling={false}
                      style={{ fontSize: 14, fontWeight: "700", color: "#475569" }}
                    >
                      Tổng tiền mới
                    </Text>
                    <Text
                      allowFontScaling={false}
                      style={{ fontSize: 18, fontWeight: "900", color: "#FF5B37" }}
                    >
                      {editTotalAmount.toLocaleString("vi-VN")}đ
                    </Text>
                  </View>

                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <TouchableOpacity
                      disabled={isSavingEdit}
                      onPress={() => setIsEditingOrder(false)}
                      style={{
                        flex: 1,
                        backgroundColor: "#F1F5F9",
                        paddingVertical: 14,
                        borderRadius: 14,
                        alignItems: "center",
                      }}
                    >
                      <Text
                        allowFontScaling={false}
                        style={{ color: "#334155", fontSize: 14, fontWeight: "800" }}
                      >
                        Quay lại
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      disabled={isSavingEdit}
                      onPress={handleSaveOrderEdit}
                      style={{
                        flex: 1.4,
                        backgroundColor: "#10B981",
                        paddingVertical: 14,
                        borderRadius: 14,
                        alignItems: "center",
                        justifyContent: "center",
                        opacity: isSavingEdit ? 0.7 : 1,
                      }}
                    >
                      {isSavingEdit ? (
                        <ActivityIndicator size="small" color="#FFF" />
                      ) : (
                        <Text
                          allowFontScaling={false}
                          style={{ color: "#FFF", fontSize: 14, fontWeight: "900" }}
                        >
                          Lưu thay đổi
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              </>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* POPUP XÁC NHẬN TRẢ HÀNG HOẶC NHẬN ĐỒ WEB */}
      <Modal
        visible={confirmPopup.visible}
        animationType="fade"
        transparent={true}
        statusBarTranslucent={true}
      >
        <View style={styles.khoConfirmOverlay}>
          <View style={styles.khoConfirmBox}>
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 20,
                backgroundColor:
                  confirmPopup.mode === "PICKUP_WEB" ? "#EFF6FF" : "#ECFDF5",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 14,
              }}
            >
              <Ionicons
                name={
                  confirmPopup.mode === "PICKUP_WEB"
                    ? "bag-check-outline"
                    : "checkmark-circle-outline"
                }
                size={34}
                color={confirmPopup.mode === "PICKUP_WEB" ? "#2563EB" : "#10B981"}
              />
            </View>
            <Text style={styles.khoConfirmTitle} allowFontScaling={false}>
              {confirmPopup.mode === "PICKUP_WEB"
                ? "Xác nhận đã lấy đồ?"
                : "Xác nhận Trả Hàng?"}
            </Text>
            <Text style={styles.khoConfirmDesc} allowFontScaling={false}>
              {confirmPopup.mode === "PICKUP_WEB"
                ? "Đơn đặt lịch từ Web sẽ được chuyển vào Kho Giặt để bắt đầu xử lý."
                : "Hệ thống sẽ đánh dấu hoàn tất và tự động ghi phiếu thu tiền vào sổ quỹ."}
            </Text>
            <View style={styles.khoConfirmActionRow}>
              <TouchableOpacity
                style={styles.khoConfirmBtnNo}
                onPress={() =>
                  setConfirmPopup({ visible: false, mode: "COMPLETE", orderData: null })
                }
              >
                <Text style={styles.khoConfirmBtnNoText} allowFontScaling={false}>
                  Đóng
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.khoConfirmBtnYes,
                  {
                    backgroundColor:
                      confirmPopup.mode === "PICKUP_WEB" ? "#2563EB" : "#10B981",
                  },
                ]}
                onPress={() => {
                  const { ids, amount, name, phone } = confirmPopup.orderData;
                  if (confirmPopup.mode === "PICKUP_WEB") {
                    handleConfirmWebPickup(ids, name);
                  } else {
                    handleCompleteOrder(ids, amount, name, phone);
                  }
                  setConfirmPopup({ visible: false, mode: "COMPLETE", orderData: null });
                }}
              >
                <Text style={styles.khoConfirmBtnYesText} allowFontScaling={false}>
                  {confirmPopup.mode === "PICKUP_WEB" ? "Đã lấy đồ" : "Trả luôn"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <BeautifulPopup {...popup} onClose={() => setPopup({ ...popup, visible: false })} />
    </View>
  );
}