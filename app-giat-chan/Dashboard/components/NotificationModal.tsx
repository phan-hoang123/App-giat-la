import React from "react";
import { View, Text, TouchableOpacity, ScrollView, Modal, Linking } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export default function NotificationModal({
  visible,
  onClose,
  urgentOrders,
  onOpenWebBookings,
}: {
  visible: boolean;
  onClose: () => void;
  urgentOrders: any[];
  onOpenWebBookings?: () => void;
}) {
  return (
    <Modal visible={visible} animationType="fade" transparent={true} statusBarTranslucent={true}>
      <TouchableOpacity
        style={{ flex: 1, backgroundColor: "rgba(15, 23, 42, 0.45)" }}
        activeOpacity={1}
        onPress={onClose}
      />

      <View
        style={{
          position: "absolute",
          top: 92,
          right: 16,
          left: 16,
          maxWidth: 360,
          alignSelf: "flex-end",
          maxHeight: "68%",
          backgroundColor: "#FFFFFF",
          borderRadius: 24,
          padding: 18,
          elevation: 16,
          shadowColor: "#0F172A",
          shadowOffset: { width: 0, height: 12 },
          shadowOpacity: 0.2,
          shadowRadius: 20,
          borderWidth: 1,
          borderColor: "#E2E8F0",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 14,
            paddingBottom: 12,
            borderBottomWidth: 1,
            borderBottomColor: "#F1F5F9",
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                backgroundColor: "#EFF6FF",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="notifications" size={18} color="#2563EB" />
            </View>
            <Text style={{ fontSize: 17, fontWeight: "900", color: "#0F172A" }}>
              Thông báo & Lịch gấp
            </Text>
          </View>
          {urgentOrders.length > 0 && (
            <View
              style={{
                backgroundColor: "#FEE2E2",
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 99,
              }}
            >
              <Text style={{ fontSize: 12, color: "#DC2626", fontWeight: "800" }}>
                {urgentOrders.length} cần xử lý
              </Text>
            </View>
          )}
        </View>

        {urgentOrders.length === 0 ? (
          <View style={{ paddingVertical: 28, alignItems: "center" }}>
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                backgroundColor: "#ECFDF5",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 10,
              }}
            >
              <Ionicons name="checkmark-done-circle" size={32} color="#10B981" />
            </View>
            <Text style={{ color: "#334155", fontSize: 14, textAlign: "center", fontWeight: "800" }}>
              Tất cả lịch hẹn & đơn gấp đã xử lý gọn!
            </Text>
          </View>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false}>
            {urgentOrders.map((order, idx) => (
              <View
                key={idx}
                style={{
                  paddingVertical: 12,
                  borderBottomWidth: idx === urgentOrders.length - 1 ? 0 : 1,
                  borderBottomColor: "#F1F5F9",
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 6,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
                    <View
                      style={{
                        backgroundColor: order.isWebBooking ? "#DBEAFE" : "#FEF2F2",
                        paddingHorizontal: 7,
                        paddingVertical: 2,
                        borderRadius: 6,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: "900",
                          color: order.isWebBooking ? "#1D4ED8" : "#DC2626",
                        }}
                      >
                        {order.isWebBooking ? "LỊCH WEB" : "LẤY NGAY"}
                      </Text>
                    </View>
                    <Text
                      style={{ fontWeight: "900", color: "#0F172A", fontSize: 14, flexShrink: 1 }}
                      numberOfLines={1}
                    >
                      {order.name}
                    </Text>
                  </View>
                  <Text style={{ color: "#64748B", fontSize: 11, fontWeight: "700" }}>
                    {order.time}
                  </Text>
                </View>

                {order.phone ? (
                  <TouchableOpacity
                    onPress={() => Linking.openURL(`tel:${order.phone}`)}
                    style={{ marginBottom: 6 }}
                  >
                    <Text style={{ color: "#2563EB", fontSize: 12, fontWeight: "700" }}>
                      📞 {order.phone} {order.address ? `• ${order.address}` : ""}
                    </Text>
                  </TouchableOpacity>
                ) : null}

                <View
                  style={{
                    backgroundColor: "#F8FAFC",
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: "#E2E8F0",
                  }}
                >
                  <Text style={{ color: "#1E293B", fontSize: 12, fontWeight: "700" }} numberOfLines={2}>
                    {order.items}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>
        )}

        {onOpenWebBookings && urgentOrders.some((o) => o.isWebBooking) && (
          <TouchableOpacity
            onPress={() => {
              onClose();
              onOpenWebBookings();
            }}
            style={{
              marginTop: 12,
              backgroundColor: "#2563EB",
              paddingVertical: 11,
              borderRadius: 12,
              alignItems: "center",
            }}
          >
            <Text style={{ color: "#FFF", fontWeight: "800", fontSize: 13 }}>
              Mở danh sách Lịch đặt Web →
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </Modal>
  );
}
