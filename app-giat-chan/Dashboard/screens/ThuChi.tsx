import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Modal,
  ActivityIndicator,
  FlatList,
  RefreshControl,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { styles } from "../styles/globalStyles";
import BeautifulPopup from "../components/Popup";
import { TaiChinhService } from "../services/TaiChinh";

export default function ThuChi() {
  const [transactions, setTransactions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [type, setType] = useState<"IN" | "OUT">("IN");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [popup, setPopup] = useState<any>({ visible: false });

  const fetchTransactions = async (silent = false) => {
    if (!silent) setIsLoading(true);
    setTransactions(await TaiChinhService.getAllTransactions());
    if (!silent) setIsLoading(false);
  };

  React.useEffect(() => {
    fetchTransactions();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchTransactions(true);
    setRefreshing(false);
  };

  const handleAddTransaction = async () => {
    if (!amount || !description)
      return setPopup({
        visible: true,
        type: "ERROR",
        title: "Thiếu thông tin",
        message: "Sếp điền đủ số tiền và lý do nhé!",
      });

    const isSuccess = await TaiChinhService.createTransaction(
      type,
      parseFloat(amount),
      description
    );

    if (isSuccess) {
      setModalVisible(false);
      setAmount("");
      setDescription("");
      fetchTransactions();
      setPopup({
        visible: true,
        type: "SUCCESS",
        title: "Đã Ghi Sổ",
        message: "Đã lưu giao dịch vào hệ thống an toàn!",
      });
    }
  };

  const totalIn = transactions
    .filter((t) => t.type === "IN")
    .reduce((sum, t) => sum + t.amount, 0);
  const totalOut = transactions
    .filter((t) => t.type === "OUT")
    .reduce((sum, t) => sum + t.amount, 0);
  const balance = totalIn - totalOut;

  return (
    <View style={styles.container}>
      <View style={styles.moduleHeaderTop}>
        <Text style={styles.moduleTitle}>Sổ Quỹ Thu Chi</Text>
        <TouchableOpacity
          onPress={() => setModalVisible(true)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: "#2563EB",
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: 12,
            gap: 5,
          }}
        >
          <Ionicons name="add-circle-outline" size={17} color="#FFF" />
          <Text style={{ color: "#FFF", fontWeight: "800", fontSize: 13 }}>Lập phiếu</Text>
        </TouchableOpacity>
      </View>

      {/* THẺ VÍ TÀI CHÍNH HIỆN ĐẠI */}
      <View
        style={{
          backgroundColor: "#0B132B",
          margin: 16,
          padding: 20,
          borderRadius: 24,
          shadowColor: "#0B132B",
          shadowOffset: { width: 0, height: 10 },
          shadowOpacity: 0.22,
          shadowRadius: 16,
          elevation: 6,
        }}
      >
        <Text
          style={{
            color: "#93C5FD",
            fontSize: 11,
            fontWeight: "800",
            letterSpacing: 0.8,
            marginBottom: 4,
          }}
        >
          SỐ DƯ QUỸ HIỆN TẠI (THU - CHI)
        </Text>
        <Text
          style={{
            color: balance >= 0 ? "#FFFFFF" : "#FCA5A5",
            fontSize: 30,
            fontWeight: "900",
            marginBottom: 16,
            letterSpacing: -0.6,
          }}
        >
          {balance.toLocaleString("vi-VN")} đ
        </Text>

        <View
          style={{
            flexDirection: "row",
            backgroundColor: "rgba(255,255,255,0.08)",
            padding: 12,
            borderRadius: 16,
            gap: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: "#94A3B8", fontSize: 11, fontWeight: "700" }}>
              Tổng Thu (+)
            </Text>
            <Text style={{ color: "#34D399", fontSize: 15, fontWeight: "900", marginTop: 3 }}>
              +{totalIn.toLocaleString("vi-VN")}đ
            </Text>
          </View>
          <View style={{ width: 1, backgroundColor: "rgba(255,255,255,0.12)" }} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: "#94A3B8", fontSize: 11, fontWeight: "700" }}>
              Tổng Chi (-)
            </Text>
            <Text style={{ color: "#FDA4AF", fontSize: 15, fontWeight: "900", marginTop: 3 }}>
              -{totalOut.toLocaleString("vi-VN")}đ
            </Text>
          </View>
        </View>
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color="#2563EB" style={{ marginTop: 30 }} />
      ) : (
        <FlatList
          data={transactions}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={styles.listContentContainer}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563EB" />
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.transCard,
                {
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: "#E2E8F0",
                  elevation: 1,
                },
              ]}
            >
              <View
                style={[
                  styles.transIconBox,
                  {
                    borderRadius: 14,
                    backgroundColor: item.type === "IN" ? "#ECFDF5" : "#FEF2F2",
                  },
                ]}
              >
                <Ionicons
                  name={item.type === "IN" ? "arrow-down-outline" : "arrow-up-outline"}
                  size={20}
                  color={item.type === "IN" ? "#059669" : "#DC2626"}
                />
              </View>
              <View style={styles.transInfoContainer}>
                <Text style={styles.transDesc} numberOfLines={2}>
                  {item.description}
                </Text>
                <Text style={styles.transCode}>
                  #{item.trans_code} • {new Date(item.created_at).toLocaleString("vi-VN")}
                </Text>
              </View>
              <Text
                style={[
                  styles.transAmount,
                  { color: item.type === "IN" ? "#059669" : "#DC2626" },
                ]}
              >
                {item.type === "IN" ? "+" : "-"}
                {item.amount.toLocaleString("vi-VN")}đ
              </Text>
            </View>
          )}
        />
      )}

      <Modal
        visible={modalVisible}
        animationType="fade"
        transparent={true}
        statusBarTranslucent={true}
      >
        <View style={styles.modalOverlayFull}>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={styles.keyboardAvoidingContainer}
          >
            <View style={[styles.modalContentForm, { borderRadius: 24 }]}>
              <Text style={styles.modalTitle}>
                Lập Phiếu {type === "IN" ? "Thu" : "Chi"}
              </Text>
              <View style={[styles.typeBtnContainer, { marginTop: 12 }]}>
                <TouchableOpacity
                  style={[styles.typeBtnInactive, type === "IN" && styles.typeBtnIn]}
                  onPress={() => setType("IN")}
                >
                  <Text
                    style={[
                      styles.typeText,
                      type === "IN" ? { color: "#059669" } : { color: "#94A3B8" },
                    ]}
                  >
                    Thu Tiền (+)
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.typeBtnInactive, type === "OUT" && styles.typeBtnOut]}
                  onPress={() => setType("OUT")}
                >
                  <Text
                    style={[
                      styles.typeText,
                      type === "OUT" ? { color: "#DC2626" } : { color: "#94A3B8" },
                    ]}
                  >
                    Chi Tiền (-)
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Số tiền (VNĐ)</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="VD: 500000..."
                  placeholderTextColor="#94A3B8"
                  keyboardType="numeric"
                  value={amount}
                  onChangeText={setAmount}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Lý do thu / chi</Text>
                <TextInput
                  style={[styles.modalInput, styles.modalInputMultiline]}
                  placeholder="Nhập nội dung giao dịch..."
                  placeholderTextColor="#94A3B8"
                  multiline
                  value={description}
                  onChangeText={setDescription}
                />
              </View>

              <View style={styles.modalActionRow}>
                <TouchableOpacity
                  style={[styles.modalActionBtn, styles.cancelBtn, { borderRadius: 14 }]}
                  onPress={() => setModalVisible(false)}
                >
                  <Text style={styles.cancelBtnText}>Hủy bỏ</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.modalActionBtn,
                    {
                      backgroundColor: type === "IN" ? "#10B981" : "#EF4444",
                      borderRadius: 14,
                    },
                  ]}
                  onPress={handleAddTransaction}
                >
                  <Text style={styles.saveBtnText}>Lưu Sổ Quỹ</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
      <BeautifulPopup {...popup} onClose={() => setPopup({ ...popup, visible: false })} />
    </View>
  );
}
