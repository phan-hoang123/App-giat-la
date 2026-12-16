import { authFetch } from "./apiClient";

export class ThongKeService {
  static async getDashboardStats() {
    try {
      const [resTrans, resOrders] = await Promise.all([
        authFetch("/api/transactions"),
        authFetch("/api/orders"),
      ]);

      if (!resOrders.ok || !resTrans.ok) throw new Error("Lỗi tải dữ liệu");

      const ordersData = await resOrders.json();
      const transData = await resTrans.json();

      // 1. Các đơn khẩn cấp ("Lấy ngay" / "Express") HOẶC Lịch đặt mới từ Web Doanh Nghiệp (WEB_BOOKING)
      const urgentOrders = ordersData
        .filter(
          (o: any) =>
            o.status !== "COMPLETED" &&
            o.status !== "CANCELLED" &&
            (o.status === "WEB_BOOKING" ||
              (o.items || "").toLowerCase().includes("lấy ngay") ||
              (o.items || "").toLowerCase().includes("express"))
        )
        .map((o: any) => ({
          id: o.id,
          code: o.order_code,
          name: o.customer_name,
          phone: o.customer_phone,
          address: o.address,
          isWebBooking: o.status === "WEB_BOOKING" || (o.items || "").includes("[WEB"),
          items: (o.items || "")
            .split("\n")[0]
            .replace(/\[.*?\]\s*/g, "")
            .split(/[-📝?]*\s*Ghi chú/i)[0]
            .trim(),
          time: new Date(o.created_at).toLocaleTimeString("vi-VN", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        }));

      const webBookingsPending = ordersData.filter(
        (o: any) => o.status === "WEB_BOOKING"
      ).length;
      const activeWarehouseCount = ordersData.filter(
        (o: any) => o.status === "NEED_PICKUP" || o.status === "PROCESSING"
      ).length;

      // 2. Lọc dữ liệu ngày hôm nay
      const startOfDay = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
      const todayOrders = ordersData.filter(
        (o: any) =>
          o.status !== "CANCELLED" && new Date(o.created_at).getTime() >= startOfDay
      );

      const todayRevenue = transData
        .filter((t: any) => t.type === "IN" && new Date(t.created_at).getTime() >= startOfDay)
        .reduce((sum: number, t: any) => sum + t.amount, 0);

      // 3. Bóc tách sản lượng hôm nay tự động
      let totalItems = 0;
      const itemsMap: { [key: string]: number } = {};

      todayOrders.forEach((o: any) => {
        let mainItemsLine = (o.items || "")
          .split("\n")[0]
          .replace(/\[.*?\]\s*/g, "")
          .split("| Hẹn lấy:")[0]
          .split(/[-📝?]*\s*Ghi chú/i)[0]
          .trim();

        mainItemsLine.split("+").forEach((p: string) => {
          const match = p.trim().match(/^(\d+)\s+(.+)$/);
          if (match) {
            const qty = parseInt(match[1], 10);
            const itemName = match[2].trim();
            totalItems += qty;
            itemsMap[itemName] = (itemsMap[itemName] || 0) + qty;
          }
        });
      });

      const sortedItems = Object.keys(itemsMap)
        .map((key) => ({ name: key, qty: itemsMap[key] }))
        .sort((a, b) => b.qty - a.qty);

      return {
        urgentStats: { urgentOrders, webBookingsPending, activeWarehouseCount },
        todayStats: {
          orders: todayOrders.length,
          revenue: todayRevenue,
          totalItems,
          itemsSummary: sortedItems,
          webBookingsPending,
          activeWarehouseCount,
        },
      };
    } catch (error) {
      console.error("Lỗi tại ThongKeService:", error);
      return null;
    }
  }
}
