import { authFetch } from "./apiClient";

export class KhachHangService {
  /**
   * Tổng hợp hồ sơ khách hàng CRM 360° (bao gồm cả khách đặt lịch từ Web doanh nghiệp,
   * Khách lẻ tại quầy và Đại lý thu gom).
   */
  static async getProcessedCustomers() {
    try {
      const response = await authFetch("/api/orders");
      if (!response.ok) throw new Error("Lỗi mạng khi tải khách hàng");

      const orders = await response.json();
      const customerMap = new Map();

      orders.forEach((o: any) => {
        if (o.status === "CANCELLED") return;
        const rawPhone = o.customer_phone || "";
        let cleanPhone = rawPhone.replace(/[\s\-\.()]/g, "");
        if (cleanPhone.startsWith("+84")) {
          cleanPhone = "0" + cleanPhone.slice(3);
        }

        const name = (o.customer_name || "Khách vãng lai").trim();
        const address = (o.address || "").trim();
        const items = o.items || "";
        const code = (o.order_code || "").toUpperCase();
        const isWeb =
          o.status === "WEB_BOOKING" ||
          items.includes("[WEB") ||
          code.startsWith("WEB-") ||
          code.startsWith("AURA-");
        const isAgent = items.includes("ĐIỂM THU");

        const uniqueKey = cleanPhone !== "" ? cleanPhone : `NO_PHONE_${name.toLowerCase()}`;

        if (!customerMap.has(uniqueKey)) {
          customerMap.set(uniqueKey, {
            phone: cleanPhone !== "" ? cleanPhone : "Chưa có SĐT",
            name,
            address,
            totalOrders: 0,
            totalSpent: 0,
            webBookingsCount: 0,
            pendingWebBookings: 0,
            isAgent: false,
            isWebCustomer: false,
            lastOrderAt: o.created_at,
            recentOrders: [],
          });
        }

        const c = customerMap.get(uniqueKey);
        c.totalOrders += 1;
        c.totalSpent += Number(o.total_amount) || 0;
        if (isAgent) c.isAgent = true;
        if (isWeb) {
          c.isWebCustomer = true;
          c.webBookingsCount += 1;
          if (o.status === "WEB_BOOKING") c.pendingWebBookings += 1;
        }
        if (!c.address && address) c.address = address;
        if (
          o.created_at &&
          (!c.lastOrderAt ||
            new Date(o.created_at).getTime() > new Date(c.lastOrderAt).getTime())
        ) {
          c.lastOrderAt = o.created_at;
        }
        if (c.recentOrders.length < 6) {
          c.recentOrders.push({
            id: o.id,
            code: o.order_code,
            items: items
              .split("\n")[0]
              .replace(/\[.*?\]\s*/g, "")
              .split(/[-📝?]*\s*Ghi chú/i)[0]
              .trim(),
            total: Number(o.total_amount) || 0,
            status: o.status,
            isWeb,
            date: o.created_at
              ? new Date(o.created_at).toLocaleDateString("vi-VN")
              : "",
          });
        }
      });

      return Array.from(customerMap.values()).sort((a: any, b: any) => {
        if (a.pendingWebBookings !== b.pendingWebBookings) {
          return b.pendingWebBookings - a.pendingWebBookings;
        }
        return b.totalSpent - a.totalSpent;
      });
    } catch (error) {
      console.error("Lỗi tại KhachHangService:", error);
      return [];
    }
  }

  static async getCustomerSuggestions() {
    try {
      const response = await authFetch("/api/orders");
      if (!response.ok) return { db: new Map(), list: [] };

      const orders = await response.json();
      const db = new Map();
      const list: any[] = [];
      const seenNames = new Set();

      orders.forEach((o: any) => {
        const cleanPhone = o.customer_phone ? o.customer_phone.replace(/\D/g, "") : "";
        const realAddress =
          o.address === "Khách tự mang tới" ||
          o.address === "Đại lý tự mang tới" ||
          o.address === "Khách mang tới" ||
          o.address === "Điểm mang tới"
            ? ""
            : o.address || "";

        if (cleanPhone && !db.has(cleanPhone)) {
          db.set(cleanPhone, { name: o.customer_name, address: realAddress });
        }
        if (o.customer_name && !seenNames.has(o.customer_name.toLowerCase())) {
          seenNames.add(o.customer_name.toLowerCase());
          list.push({ name: o.customer_name, phone: cleanPhone, address: realAddress });
        }
      });

      return { db, list };
    } catch {
      return { db: new Map(), list: [] };
    }
  }
}
