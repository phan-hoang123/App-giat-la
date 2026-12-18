import { authFetch } from "./apiClient";

export class DonHangService {
  // 1. Lấy bảng giá
  static async getPrices() {
    try {
      const res = await authFetch("/api/prices");
      return res.ok ? await res.json() : [];
    } catch {
      return [];
    }
  }

  // 2. Tạo đơn hàng mới
  static async createOrder(payload: any) {
    const res = await authFetch("/api/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || "Không thể tạo đơn hàng");
    }
    return true;
  }

  // 2b. Sửa đơn hàng theo bảng giá (Chỉ ADMIN)
  static async updateOrder(
    orderId: number,
    payload: {
      customer_name: string;
      customer_phone: string;
      address: string;
      items: string;
      total_amount: number;
      merged_ids?: number[];
    }
  ) {
    const res = await authFetch(`/api/orders/${orderId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Không thể cập nhật đơn hàng");
    }
    return data;
  }

  // 3. Lấy tất cả đơn hàng (Dành cho Kho Chăn)
  static async getAllOrders() {
    try {
      const res = await authFetch("/api/orders");
      return res.ok ? await res.json() : [];
    } catch {
      return [];
    }
  }

  // 4. Cập nhật trạng thái đơn hàng (Khi trả hàng — Chỉ ADMIN, hỗ trợ ghi phiếu thu nguyên tử từ Backend)
  static async markOrdersAsCompleted(
    orderIds: number[]
  ): Promise<{ allTransactionsRecorded: boolean }> {
    const results = await Promise.all(
      orderIds.map(async (id) => {
        const res = await authFetch(`/api/orders/${id}/status`, {
          method: "PUT",
          body: JSON.stringify({ newStatus: "COMPLETED" }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Không thể cập nhật trạng thái trả hàng");
        }
        return Boolean(data.transactionRecorded);
      })
    );
    return {
      allTransactionsRecorded: results.length > 0 && results.every(Boolean),
    };
  }

  // 4b. Xác nhận đã lấy đồ từ Lịch đặt Web -> Đưa vào Kho giặt (NEED_PICKUP)
  static async confirmWebBookingPickup(orderIds: number[]) {
    await Promise.all(
      orderIds.map(async (id) => {
        const res = await authFetch(`/api/orders/${id}/confirm-booking`, {
          method: "PUT",
          body: JSON.stringify({ newStatus: "NEED_PICKUP" }),
        });
        if (!res.ok) {
          const fb = await authFetch(`/api/orders/${id}/status`, {
            method: "PUT",
            body: JSON.stringify({ newStatus: "NEED_PICKUP" }),
          });
          if (!fb.ok) {
            const errData = await fb.json().catch(() => ({}));
            throw new Error(errData.error || "Không thể tiếp nhận lịch đặt Web");
          }
        }
      })
    );
    return true;
  }

  // 5. Thống kê sản lượng theo ngày
  static async getHistoryStats() {
    const orders = await this.getAllOrders();
    const statsByDate: { [key: string]: any } = {};

    orders.forEach((o: any) => {
      if (o.status === "CANCELLED") return;
      const d = new Date(o.created_at);
      const dateStr = d.toLocaleDateString("vi-VN");

      if (!statsByDate[dateStr]) {
        statsByDate[dateStr] = { date: d, orders: 0, items: {}, total: 0 };
      }
      statsByDate[dateStr].orders += 1;

      let mainItemsLine = (o.items || "").split("\n")[0].replace(/\[.*?\]\s*/g, "");
      mainItemsLine = mainItemsLine.split("| Hẹn lấy:")[0];
      mainItemsLine = mainItemsLine.split(/[-📝?]*\s*Ghi chú/i)[0].trim();

      mainItemsLine.split("+").forEach((p: string) => {
        const match = p.trim().match(/^(\d+)\s+(.+)$/);
        if (match) {
          const qty = parseInt(match[1], 10);
          const itemName = match[2].trim();
          statsByDate[dateStr].total += qty;
          statsByDate[dateStr].items[itemName] =
            (statsByDate[dateStr].items[itemName] || 0) + qty;
        }
      });
    });

    return Object.keys(statsByDate)
      .map((k) => ({ dateStr: k, ...statsByDate[k] }))
      .sort((a, b) => b.date.getTime() - a.date.getTime());
  }

  static processOrdersForKho(
    orders: any[],
    statusTab: string,
    dateFilter: string,
    searchQuery: string
  ) {
    const filteredOrders = orders.filter((o) => {
      if (o.status === "CANCELLED") return false;
      const query = searchQuery.toLowerCase().trim();

      if (query !== "") {
        const nameLower = (o.customer_name || "").toLowerCase();
        const codeLower = (o.order_code || "").toLowerCase();
        const matchPrefix =
          nameLower.startsWith(query) ||
          nameLower.includes(` ${query}`) ||
          codeLower.includes(query);

        const initials = nameLower
          .split(" ")
          .filter((word: string) => word.length > 0)
          .map((word: string) => word.charAt(0))
          .join("");
        const matchInitials = initials.includes(query.replace(/\s/g, ""));

        const safePhone =
          o.customer_phone && o.customer_phone !== "Chưa có SĐT"
            ? o.customer_phone.toLowerCase()
            : "";
        const matchPhone = safePhone.startsWith(query) || safePhone.includes(query);

        if (!matchPrefix && !matchInitials && !matchPhone) return false;
      } else {
        if (statusTab === "WEB_BOOKING") {
          if (o.status !== "WEB_BOOKING") return false;
        } else if (statusTab === "NEED_PICKUP") {
          if (o.status === "COMPLETED" || o.status === "WEB_BOOKING") return false;
        } else if (statusTab === "COMPLETED") {
          if (o.status !== "COMPLETED") return false;
        }
      }

      if (dateFilter !== "ALL") {
        const orderTime = new Date(o.created_at).getTime();
        const now = new Date();
        const startOfToday = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate()
        ).getTime();
        if (dateFilter === "TODAY" && orderTime < startOfToday) return false;

        const dWeek = new Date(now);
        const startOfWeek = new Date(
          dWeek.setDate(dWeek.getDate() - dWeek.getDay() + (dWeek.getDay() === 0 ? -6 : 1))
        ).setHours(0, 0, 0, 0);
        if (dateFilter === "WEEK" && orderTime < startOfWeek) return false;
      }

      return true;
    });

    // Gộp đơn hàng cùng nhóm (trừ WEB_BOOKING giữ riêng từng mã lịch hẹn)
    const groupedMap = new Map();
    filteredOrders.forEach((o) => {
      const dateStr = new Date(o.created_at).toLocaleDateString("vi-VN");
      const uniqueKey =
        o.status === "WEB_BOOKING"
          ? `WEB_${o.id}_${o.order_code}`
          : `${o.status}_${o.customer_phone ? o.customer_phone.replace(/\D/g, "") : o.customer_name}_${dateStr}`;

      if (!groupedMap.has(uniqueKey)) {
        groupedMap.set(uniqueKey, { ...o, originalIds: [o.id], itemsArr: [o.items || ""] });
      } else {
        const existing = groupedMap.get(uniqueKey);
        existing.total_amount += o.total_amount;
        existing.originalIds.push(o.id);
        existing.itemsArr.push(o.items || "");
        if (new Date(o.created_at).getTime() < new Date(existing.created_at).getTime()) {
          existing.created_at = o.created_at;
        }
      }
    });

    return Array.from(groupedMap.values()).sort((a, b) => {
      const aText = a.itemsArr.join(" ").toLowerCase();
      const bText = b.itemsArr.join(" ").toLowerCase();
      if (aText.includes("lấy ngay") && !bText.includes("lấy ngay")) return -1;
      if (!aText.includes("lấy ngay") && bText.includes("lấy ngay")) return 1;
      if (aText.includes("cuối năm") && !bText.includes("cuối năm")) return 1;
      if (!aText.includes("cuối năm") && bText.includes("cuối năm")) return -1;

      if (statusTab === "NEED_PICKUP") {
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }

  static parseOrderItems(itemsArr: string[]) {
    const first = itemsArr[0] || "";
    const isAgent = first.includes("[ĐIỂM THU]");
    const isWeb = first.includes("[WEB");
    const aggregatedItems: { [key: string]: number } = {};
    const finalNotes = new Set<string>();
    const schedules = new Set<string>();
    let isUrgent = false;

    itemsArr.forEach((rawItem: string) => {
      const cleanText = (rawItem || "")
        .replace(/\[ĐIỂM THU\]\s*/g, "")
        .replace(/\[KHÁCH LẺ\]\s*/g, "")
        .replace(/\[WEB ĐẶT LỊCH\]\s*/g, "")
        .replace(/\[WEB\]\s*/g, "")
        .trim();

      const parts = cleanText.split(/[-📝?\n]*\s*Ghi chú(?: chung)?:\s*/i);
      let summaryStr = parts[0].trim();
      const noteStr = parts[1] ? parts[1].trim() : "";

      if (summaryStr.includes("| Hẹn lấy:")) {
        const schedSplit = summaryStr.split("| Hẹn lấy:");
        summaryStr = schedSplit[0].trim();
        if (schedSplit[1]?.trim()) schedules.add(schedSplit[1].trim());
      }

      if (noteStr) {
        noteStr.split(",").forEach((n: string) => {
          const cleanNote = n.trim();
          if (cleanNote) {
            finalNotes.add(cleanNote);
            if (
              cleanNote.toLowerCase().includes("lấy ngay") ||
              cleanNote.toLowerCase().includes("express")
            ) {
              isUrgent = true;
            }
          }
        });
      }

      const firstLine = summaryStr.split("\n")[0].trim();
      firstLine.split(/\+|,/).forEach((part: string) => {
        const match = part.trim().match(/^(\d+)\s+(.+)$/);
        if (match) {
          const itemName = match[2].trim();
          aggregatedItems[itemName] =
            (aggregatedItems[itemName] || 0) + parseInt(match[1], 10);
        } else if (part.trim() && !part.includes("Chi tiết lô:")) {
          aggregatedItems[part.trim()] = (aggregatedItems[part.trim()] || 0) + 1;
        }
      });
    });

    const itemArr = Object.keys(aggregatedItems).map((k) =>
      aggregatedItems[k] > 1 || /^\d/.test(k) ? `${aggregatedItems[k]} ${k}` : k
    );
    const combinedNotesText = Array.from(finalNotes).join(", ");
    const scheduleText = Array.from(schedules).join(" • ");

    return {
      isAgent,
      isWeb,
      itemArr,
      aggregatedItems,
      combinedNotesText,
      scheduleText,
      isUrgent,
    };
  }

  static async getOrders(): Promise<any[]> {
    try {
      const response = await authFetch("/api/orders", {
        method: "GET",
      });
      if (!response.ok) throw new Error("Lỗi khi lấy dữ liệu đơn hàng từ server");
      const data = await response.json();
      return Array.isArray(data) ? data : data.data || [];
    } catch (error) {
      console.error("DonHangService.getOrders Lỗi:", error);
      return [];
    }
  }
}