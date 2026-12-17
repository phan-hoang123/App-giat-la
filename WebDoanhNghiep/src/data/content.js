// ------------------------------------------------------------------
//  Dữ liệu chuẩn đồng nhất với Hệ thống Quản lý Giặt Chăn Tươi Duynh
//  & Bảng giá thực tế trong CSDL MySQL (tự động cập nhật khi Admin đổi giá)
// ------------------------------------------------------------------

export const img = (id, w = 1400, q = 80) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=${q}`;

export const BRAND = {
  name: 'TƯƠI DUYNH',
  shortCode: 'TD',
  suffix: 'GIẶT LÀ',
  fullName: 'GIẶT LÀ TƯƠI DUYNH',
  slogan: 'Chạm vào sự tinh khiết – Chăm sóc từng chiếc chăn sợi vải',
  area: 'Giặt Chăn Đệm Tươi Duynh · Thu gom & giao trả tận nhà',
  hotline: '0367 393 784',
  hotlineRaw: '0367393784',
  zalo: 'https://zalo.me/0367393784',
  email: 'giatlatuoiduynh@gmail.com',
  address: 'Cơ sở Giặt Là Tươi Duynh – Nhận thu gom tận nơi & các điểm đại lý',
  hours: '7:00 – 22:00 · Tất cả các ngày trong tuần',
};

export const NAV_LINKS = [
  { label: 'Dịch vụ', href: '#dich-vu' },
  { label: 'Quy trình', href: '#quy-trinh' },
  { label: 'Bảng giá', href: '#bang-gia' },
  { label: 'Đánh giá', href: '#danh-gia' },
  { label: 'Đặt lịch', href: '#dat-lich' },
];

export const IMAGES = {
  hero: '1517677208171-0bc6725a3e60',
  linen: '1528458909336-e7a0adfed0a5',
  water: '1548839140-29a749e1cf4d',
  bedroom: '1631049307264-da0ec9d70304',
  shirt: '1603252109303-2751441dd157',
  bed: '1522771739844-6a9f6d5f14af',
};

export const MARQUEE_ITEMS = [
  '1 máy 1 khách riêng biệt',
  'Lồng giặt công nghiệp cỡ lớn',
  'Khử khuẩn & diệt mạt bụi',
  'Thu gom – Giao trả tận nhà',
  'Sấy khô thơm mềm không co rút',
  'Đóng túi sạch chuẩn tiệm Tươi Duynh',
];

// Danh sách bảng giá dự phòng khớp chính xác 100% với bảng `prices` thực tế trong MySQL
export const DEFAULT_MYSQL_PRICES = [
  { id: 2, name: 'Chăn to', price: 35000 },
  { id: 3, name: 'Chăn nhỏ', price: 15000 },
  { id: 8, name: 'Chăn tuyết', price: 20000 },
  { id: 15, name: 'Vỏ chăn hè', price: 10000 },
  { id: 16, name: 'Chăn xe khách', price: 7000 },
  { id: 6, name: 'Đệm 3 mảnh (5 phân)', price: 105000 },
  { id: 7, name: 'Đệm 3 mảnh (7 phân)', price: 135000 },
  { id: 4, name: 'Đệm to 3 mảnh (9 phân)', price: 155000 },
  { id: 1, name: 'Đệm trải dường', price: 35000 },
  { id: 9, name: 'Đệm trải giường', price: 20000 },
  { id: 12, name: 'Đệm ghế mỏng', price: 20000 },
  { id: 11, name: 'Màn Gối Ga Bọc đệm', price: 20000 },
  { id: 13, name: 'Mành rèm', price: 55000 },
  { id: 10, name: 'Thảm trải đất', price: 35000 },
  { id: 5, name: 'Giặt quần áo (kg)', price: 15000 },
  { id: 14, name: 'Đồ đám cưới 1 bao', price: 100000 },
];

/**
 * Tự động phân loại danh sách sản phẩm từ MySQL `prices` thành 4 nhóm hiển thị đồng nhất trên mọi thiết bị
 */
export function buildPriceGroupsFromList(rawList = DEFAULT_MYSQL_PRICES) {
  const source = Array.isArray(rawList) && rawList.length > 0 ? rawList : DEFAULT_MYSQL_PRICES;

  // Khử trùng lặp tên món + đơn giá (VD trong SQL có 2 dòng 'Đệm trải dường' 35000)
  const dedupMap = new Map();
  source.forEach((row, idx) => {
    const rawName = String(row.name || '').trim();
    const numPrice = parseInt(String(row.price || '0').replace(/\D/g, ''), 10) || 0;
    if (!rawName || numPrice <= 0) return;

    const cleanName = rawName.replace(/^Đệm trải dường$/i, 'Đệm trải giường dày');
    const key = `${cleanName.toLowerCase()}_${numPrice}`;
    if (!dedupMap.has(key)) {
      dedupMap.set(key, {
        id: `item-${cleanName.toLowerCase().replace(/[^a-z0-9\u00C0-\u1EF9]+/gi, '-')}-${numPrice}`,
        dbName: rawName,
        name: cleanName,
        price: numPrice,
        orderIndex: idx,
      });
    }
  });

  const groups = {
    blankets: { id: 'blankets', label: 'Chăn các loại', shortLabel: 'Chăn các loại', serviceId: 'chan-cac-loai', items: [] },
    mattress: { id: 'mattress', label: 'Đệm & Topper', shortLabel: 'Đệm & Topper', serviceId: 'dem-bong-ep', items: [] },
    curtains: { id: 'curtains', label: 'Rèm, Thảm & Ga gối', shortLabel: 'Rèm · Thảm · Ga', serviceId: 'rem-tham-ga-goi', items: [] },
    clothes: { id: 'clothes', label: 'Quần áo & Đồ lô', shortLabel: 'Quần áo · Đồ lô', serviceId: 'quan-ao-su-kien', items: [] },
  };

  Array.from(dedupMap.values()).forEach((it) => {
    const lower = it.name.toLowerCase();
    const isKg = lower.includes('(kg)') || lower.endsWith(' kg');
    const isBao = lower.includes('bao');

    if (lower.includes('đệm') && !lower.includes('bọc đệm')) {
      groups.mattress.items.push({
        ...it,
        unit: lower.includes('3 mảnh') ? 'bộ' : 'chiếc',
        max: 15,
      });
    } else if (lower.includes('chăn')) {
      groups.blankets.items.push({
        ...it,
        unit: 'chiếc',
        max: lower.includes('xe khách') ? 50 : 20,
      });
    } else if (
      lower.includes('rèm') ||
      lower.includes('thảm') ||
      lower.includes('màn') ||
      lower.includes('gối') ||
      lower.includes('ga') ||
      lower.includes('bọc đệm')
    ) {
      groups.curtains.items.push({
        ...it,
        unit: lower.includes('thảm') ? 'tấm' : lower.includes('rèm') ? 'bộ' : 'bộ',
        max: 20,
      });
    } else {
      groups.clothes.items.push({
        ...it,
        unit: isKg ? 'kg' : isBao ? 'bao' : 'món',
        max: isKg ? 40 : 15,
        isKg,
        step: 1,
      });
    }
  });

  return Object.values(groups).filter((g) => g.items.length > 0);
}

export const PRICE_GROUPS = buildPriceGroupsFromList(DEFAULT_MYSQL_PRICES);

export const SERVICES = [
  {
    id: 'chan-cac-loai',
    index: '01',
    groupKey: 'blankets',
    title: 'Giặt chăn đông, chăn tuyết & vỏ chăn',
    short: 'Chăn to, chăn nhỏ, chăn lông, chăn tuyết được giặt sạch sâu bằng máy công nghiệp lồng lớn, sấy tơi bông thơm lâu.',
    price: 'từ 10.000đ – 35.000đ',
    image: '1616594039964-ae9021a400a0',
    tags: ['Chăn to 35k', 'Chăn tuyết 20k', 'Chăn nhỏ 15k'],
    details: [
      'Giặt riêng từng mẻ bằng máy giặt công nghiệp công suất lớn',
      'Xử lý sạch vết ố, mồ hôi và diệt mạt bụi ẩn sâu trong ruột chăn',
      'Sấy khô tơi phồng kết hợp nước xả thơm dịu, không vón bông',
      'Gấp vuông vắn và đóng túi bóng bảo quản chống ẩm sạch sẽ',
    ],
  },
  {
    id: 'dem-bong-ep',
    index: '02',
    groupKey: 'mattress',
    title: 'Vệ sinh đệm 3 mảnh & đệm trải giường',
    short: 'Làm sạch sâu đệm bông ép 5 phân – 7 phân – 9 phân, đệm trải giường và đệm ghế mỏng, khử mùi ẩm mốc triệt để.',
    price: 'từ 20.000đ – 155.000đ',
    image: '1631049307264-da0ec9d70304',
    tags: ['Đệm 5p · 7p · 9p', 'Đệm trải giường', 'Thu gom tận nhà'],
    details: [
      'Nhận đầy đủ các cỡ đệm 3 mảnh (5 phân: 105k, 7 phân: 135k, 9 phân: 155k)',
      'Đệm trải giường & đệm ghế mỏng chỉ từ 20.000đ – 35.000đ',
      'Đánh bay vết bẩn lâu ngày, khử khuẩn và sấy khô kiệt lõi đệm',
      'Hỗ trợ xe thu gom và giao trả đệm tận cửa nhà khách hàng',
    ],
  },
  {
    id: 'rem-tham-ga-goi',
    index: '03',
    groupKey: 'curtains',
    title: 'Mành rèm, thảm trải & màn ga gối',
    short: 'Giặt mành rèm cửa, thảm trải sàn, bộ màn gối ga bọc đệm trắng sạch, mềm mại cho phòng ngủ thoáng mát.',
    price: 'từ 20.000đ – 55.000đ',
    image: '1522771739844-6a9f6d5f14af',
    tags: ['Mành rèm 55k', 'Thảm trải 35k', 'Màn gối ga 20k'],
    details: [
      'Giặt mành rèm giữ nguyên form nếp rủ, không phai màu vải',
      'Chà sạch bùn đất và lông thú trên thảm trải đất, khử mùi hôi',
      'Bộ màn, gối, ga, bọc đệm giặt êm dịu, lưu hương thơm mát dài ngày',
      'Phù hợp cho cả hộ gia đình lẫn điểm thu gom đại lý',
    ],
  },
  {
    id: 'quan-ao-su-kien',
    index: '04',
    groupKey: 'clothes',
    title: 'Giặt sấy quần áo, chăn xe & đồ sự kiện',
    short: 'Giặt quần áo tính theo kg tiết kiệm, nhận giặt trọn bao đồ đám cưới và lô chăn nhà xe số lượng lớn.',
    price: 'từ 15.000đ/kg',
    image: '1545173168-9f1947eebb7f',
    tags: ['Quần áo 15k/kg', 'Đồ đám cưới 100k/bao', 'Chăn xe khách 7k'],
    details: [
      'Giặt sấy quần áo hằng ngày sạch thơm, gấp gọn chỉ 15.000đ/kg',
      'Nhận giặt trọn gói phông bạt, khăn trải đồ đám cưới theo bao',
      'Chính sách giá ưu đãi đặc biệt cho nhà xe khách, trường mầm non & đại lý',
      'Trả hàng nhanh đúng hẹn, có lấy gấp trong ngày theo yêu cầu',
    ],
  },
];

export const PROCESS_STEPS = [
  {
    no: '01',
    title: 'Tiếp nhận & Phân loại',
    desc: 'Chăn, đệm, rèm và quần áo được kiểm tra kỹ, ghi mã phiếu riêng theo tên & SĐT khách hàng, tách riêng đồ màu và đồ trắng.',
    image: '1567113463300-102a7eb3cb26',
    bg: '#EAF2FF',
    accent: '#1D4ED8',
    meta: ['Gắn mã đơn riêng', 'Tách màu & chất liệu'],
  },
  {
    no: '02',
    title: 'Giặt sạch sâu lồng lớn',
    desc: 'Hệ thống máy giặt công nghiệp lồng lớn đánh bay vết bẩn sâu trong ruột chăn bông, đệm 3 mảnh và thảm dày mà không làm xô bông.',
    image: '1610557892470-55d9e80c0bce',
    bg: '#E0F2FE',
    accent: '#0369A1',
    meta: ['Máy công nghiệp', 'Sạch sâu lõi bông'],
  },
  {
    no: '03',
    title: 'Sấy khô & Lưu hương',
    desc: 'Sấy khô kiệt ẩm bất chấp trời nồm mưa phùn, kết hợp nước xả vải cao cấp giúp chăn đệm tơi phồng, thơm dễ chịu suốt nhiều tuần.',
    image: '1489274495757-95c7c837b101',
    bg: '#EEF2FF',
    accent: '#4338CA',
    meta: ['Khô kiệt 100%', 'Mềm phồng thơm lâu'],
  },
  {
    no: '04',
    title: 'Đóng túi & Giao tận nhà',
    desc: 'Gấp gọn gàng, bọc túi bóng kín chống bụi ẩm và giao trả tận nhà hoặc điểm đại lý đúng khung giờ khách đã hẹn.',
    image: '1604176354204-9268737828e4',
    bg: '#E6F9F0',
    accent: '#047857',
    meta: ['Đóng túi sạch kín', 'Giao nhận tận nơi'],
  },
];

export const BEFORE_AFTER = [
  { id: 'bed', label: 'Chăn đông & Ga gối', image: IMAGES.bed, note: 'Bụi bẩn, ẩm mùi sau mùa đông → trắng sạch, tơi phồng thơm mát' },
  { id: 'shirt', label: 'Quần áo & Rèm vải', image: IMAGES.shirt, note: 'Ố vàng, nhăn nhàu → sáng màu, phẳng phiu gọn gàng' },
];

export const REASONS = [
  { k: '01', title: 'Giặt riêng sạch sẽ', desc: 'Đồ của từng gia đình được quản lý theo mã đơn riêng, đảm bảo vệ sinh tuyệt đối.' },
  { k: '02', title: 'Chuyên trị chăn đệm cỡ lớn', desc: 'Đầy đủ máy công nghiệp cho chăn to, đệm bông ép 3 mảnh 5–9 phân, thảm và rèm cửa.' },
  { k: '03', title: 'Giá bình dân, minh bạch', desc: 'Niêm yết rõ ràng từ 10.000đ – 35.000đ/chiếc chăn, ưu đãi riêng cho điểm thu gom & đại lý.' },
  { k: '04', title: 'Thu gom & Trả tận nhà', desc: 'Đặt lịch online 30 giây hoặc gọi 0367 393 784, nhân viên tới tận nhà nhận và giao lại.' },
];

export const SCENTS = [
  { id: 'comfort', label: 'Hương Comfort dịu nhẹ' },
  { id: 'downy', label: 'Hương nắng mai thơm lâu' },
  { id: 'gentle', label: 'Ít nước xả (cho bé)' },
  { id: 'none', label: 'Không hương liệu' },
];

export const TESTIMONIALS = [
  {
    name: 'Chị Hương',
    place: 'Kha Lý',
    service: 'Giặt chăn to & vỏ chăn hè',
    text: 'Mỗi đợt cuối vụ mình gửi cả 5–6 chiếc chăn đông sang tiệm Tươi Duynh. Chăn trả về phồng êm, bọc túi bóng kín đáo cất tủ cả năm mở ra vẫn thơm.',
    color: 'from-[#2563EB] to-[#93C5FD]',
  },
  {
    name: 'Anh Tuấn',
    place: 'Vạn Đồn',
    service: 'Đệm 3 mảnh & Mành rèm',
    text: 'Bộ đệm bông ép 7 phân nặng thế mà tiệm vẫn đến tận nhà chở đi giặt sạch bong, phơi sấy khô cong không còn tí mùi ẩm nào. Giá cực kỳ hợp lý!',
    color: 'from-[#0B132B] to-[#2563EB]',
  },
  {
    name: 'Cô Tâm',
    place: 'Thọ Vân',
    service: 'Điểm thu gom đại lý',
    text: 'Hợp tác thu gom chăn đệm với Tươi Duynh rất yên tâm. Ghi chép từng hộ rõ ràng trên phần mềm, không bao giờ nhầm lẫn chăn của khách.',
    color: 'from-[#7C3AED] to-[#C4B5FD]',
  },
  {
    name: 'Nhà xe Hoàng Hải',
    place: 'Ô Trình',
    service: 'Giặt lô chăn xe khách',
    text: 'Xe chạy liên tục cần giặt mấy chục chiếc chăn mỏng lấy nhanh trong ngày, Tươi Duynh luôn ưu tiên xử lý kịp chuyến, sạch thơm và giá rất tốt.',
    color: 'from-[#0E7490] to-[#67E8F9]',
  },
  {
    name: 'Chị Trang',
    place: 'Thụy Dũng',
    service: 'Màn gối ga & Quần áo',
    text: 'Mùa mưa nồm chỉ cần đặt lịch hoặc nhắn Zalo 0367 393 784 là có người qua lấy, hôm sau quần áo chăn ga đã khô ráo thơm phức giao tận cửa.',
    color: 'from-[#BE185D] to-[#F9A8D4]',
  },
];

// Khu vực phục vụ thực tế đồng bộ từ danh bạ khách hàng trong CSDL Tươi Duynh
export const DISTRICTS = [
  'Kha Lý',
  'Xóm 1',
  'Xóm Đoài',
  'Xóm Hoa',
  'Xóm Đông',
  'Xóm Quận',
  'Ô Trình',
  'Hoa Quận',
  'Thọ Vân',
  'Vạn Đồn',
  'Thụy Dũng',
  'Thụy An',
  'Quỳnh Lý',
  'Hồng Quỳnh',
  'Lưu Đồn',
  'Khu vực khác',
];

export const TIME_SLOTS = [
  '07:30 – 09:30',
  '09:30 – 11:30',
  '14:00 – 16:00',
  '16:00 – 18:00',
  '18:00 – 20:30',
];

export const formatVND = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(n)) + 'đ';
