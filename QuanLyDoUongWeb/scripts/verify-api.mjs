/**
 * Script kiểm thử tự động 5 luồng nghiệp vụ QuanLyDoUongWeb (kết nối API thật tới QuanLyDoUongDB)
 * Chạy sau khi đã điền backend/.env và khởi động backend tại http://localhost:5000.
 *
 * Chế độ mặc định (chỉ đọc + test lỗi ROLLBACK, KHÔNG tạo thêm dữ liệu mẫu):
 *   node scripts/verify-api.mjs
 *
 * Chế độ đầy đủ (bao gồm tạo 1 đơn Size L + 2 topping, 1 đơn test chống gian lận giá 0đ, 1 phiếu nhập test):
 *   node scripts/verify-api.mjs --commit-writes
 */

const BASE_URL = process.env.API_URL || 'http://localhost:5000';
const COMMIT_WRITES = process.argv.includes('--commit-writes');

function assert(cond, msg) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
}

async function req(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

async function main() {
  console.log(`=== KIỂM THỬ API TẠI ${BASE_URL} (commit-writes=${COMMIT_WRITES}) ===\n`);

  // 0. Health check
  const health = await req('/api/health');
  assert(health.status === 200 && health.body?.status === 'ok', `Health check lỗi: ${JSON.stringify(health.body)}`);
  console.log(`[PASS] 0. Kết nối DB: ${health.body.database.databaseName} (${health.body.database.totalOrders} hóa đơn)`);

  // Check guardrails: empty items & wrong-branch employee
  const emptyOrder = await req('/api/orders', {
    method: 'POST',
    body: JSON.stringify({ branchId: 1, employeeId: 1, customerId: null, paymentMethod: 'Tiền mặt', items: [] }),
  });
  assert(emptyOrder.status === 400 && emptyOrder.body?.error?.code === 'EMPTY_ITEMS', 'Phải chặn giỏ hàng rỗng');

  const wrongEmp = await req('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      branchId: 1,
      employeeId: 5, // Nhân viên CN2
      customerId: null,
      paymentMethod: 'Tiền mặt',
      items: [{ drinkId: 1, quantity: 1, options: { size: 'M', duong: '70%', da: 'Ít đá', topping: [] } }],
    }),
  });
  assert(wrongEmp.status === 400 && wrongEmp.body?.error?.code === 'EMPLOYEE_WRONG_BRANCH', 'Phải chặn nhân viên sai chi nhánh');
  console.log('[PASS] Guardrails: chặn JSON rỗng & chặn nhân viên sai chi nhánh');

  // Snapshot before tests
  const invBefore = await req('/api/inventory?branchId=1');
  assert(invBefore.status === 200, 'Không đọc được tồn kho CN1');
  const stockMap = (res) => new Map(res.body.data.map((r) => [Number(r.MaNL), Number(r.SoLuongTon)]));
  const beforeMap = stockMap(invBefore);

  const ordersBefore = await req('/api/orders?page=1&pageSize=1');
  const totalOrdersBefore = ordersBefore.body.pagination.totalItems;

  // Luồng 3: Đặt vượt tồn kho -> Trigger ném 50001/50003, ROLLBACK toàn bộ
  const overOrder = await req('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      branchId: 1,
      employeeId: 3,
      customerId: 1,
      paymentMethod: 'Tiền mặt',
      items: [{ drinkId: 1, quantity: 99999, options: { size: 'L', duong: '100%', da: 'Bình thường', topping: [] } }],
    }),
  });
  assert(overOrder.status === 409 && ['SQL_50001', 'SQL_50003'].includes(overOrder.body?.error?.code), `Kỳ vọng 409 SQL_50003, nhận ${overOrder.status}: ${JSON.stringify(overOrder.body)}`);
  const ordersAfterFail = await req('/api/orders?page=1&pageSize=1');
  const invAfterFail = await req('/api/inventory?branchId=1');
  assert(ordersAfterFail.body.pagination.totalItems === totalOrdersBefore, 'Sinh hóa đơn mồ côi khi Trigger báo lỗi!');
  for (const [maNL, qty] of stockMap(invAfterFail)) {
    assert(qty === beforeMap.get(maNL), `Tồn kho MaNL=${maNL} bị thay đổi dù ROLLBACK!`);
  }
  console.log(`[PASS] Luồng 3 (ROLLBACK): ${overOrder.body.error.message}`);

  // Luồng 5: Báo cáo PIVOT, DENSE_RANK, OPENJSON, Temporal History
  const [pivot, topDrinks, toppings, sizes, history] = await Promise.all([
    req('/api/reports/pivot-category-branch'),
    req('/api/reports/top-drinks?limit=3'),
    req('/api/reports/toppings'),
    req('/api/reports/sizes'),
    req('/api/drinks/1/history'),
  ]);
  assert(pivot.status === 200 && pivot.body.rows.length > 0, 'Báo cáo PIVOT rỗng');
  assert(topDrinks.status === 200 && topDrinks.body.data.length > 0, 'Báo cáo DENSE_RANK rỗng');
  assert(toppings.status === 200 && toppings.body.data.length > 0, 'Báo cáo OPENJSON rỗng');
  assert(sizes.status === 200 && sizes.body.data.length > 0, 'Báo cáo size rỗng');
  assert(history.status === 200 && history.body.data.length >= 1, 'Temporal history rỗng');
  console.log(`[PASS] Luồng 5: PIVOT (${pivot.body.rows.length} DM), DENSE_RANK (${topDrinks.body.data.length} dòng), OPENJSON (${toppings.body.data.length} topping), Temporal (${history.body.data.length} phiên bản MaDU=1)`);

  if (!COMMIT_WRITES) {
    console.log('\nĐã bỏ qua Luồng 1, 2, 4 (chế độ an toàn không ghi DB). Chạy lại với --commit-writes để kiểm thử ghi thật.');
    return;
  }

  // Luồng 1: Đặt 1 đơn Size L + 2 Topping cho khách hàng #1
  const drinks = await req('/api/drinks');
  const drink1 = drinks.body.data.find((d) => Number(d.MaDU) === 1);
  const recipe1 = await req('/api/drinks/1/recipe');
  const cust1Before = await req('/api/customers?search=0980000001&pageSize=1');
  const customer = cust1Before.body.data[0];
  const pointsBefore = Number(customer.DiemTichLuy);

  const order1 = await req('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      branchId: 1,
      employeeId: 3,
      customerId: customer.MaKH,
      paymentMethod: 'Chuyển khoản',
      items: [
        {
          drinkId: 1,
          quantity: 1,
          options: {
            size: 'L',
            duong: '70%',
            da: 'Ít đá',
            topping: ['Trân châu đen', 'Kem cheese mặn'],
          },
        },
      ],
    }),
  });
  assert(order1.status === 201, `Tạo đơn thất bại: ${JSON.stringify(order1.body)}`);
  const expectedTotal = Number(drink1.GiaCoBan) + 5000 + 8000 + 10000;
  assert(order1.body.data.TongTien === expectedTotal, `Sai tổng tiền: ${order1.body.data.TongTien} != ${expectedTotal}`);
  assert(order1.body.data.DiemHienTai === pointsBefore + Math.floor(expectedTotal / 10000), 'Điểm tích lũy cộng sai');

  const invAfter1 = stockMap(await req('/api/inventory?branchId=1'));
  for (const r of recipe1.body.data) {
    const diff = Number((beforeMap.get(Number(r.MaNL)) - invAfter1.get(Number(r.MaNL))).toFixed(2));
    const expectedDiff = Number((Number(r.DinhLuongChuan) * 1.3).toFixed(2));
    assert(diff === expectedDiff, `Trừ kho MaNL=${r.MaNL} sai: ${diff} != ${expectedDiff}`);
  }
  assert(Number((beforeMap.get(12) - invAfter1.get(12)).toFixed(2)) === 30, 'Trừ kho Trân châu đen phải là 30g');
  assert(Number((beforeMap.get(13) - invAfter1.get(13)).toFixed(2)) === 40, 'Trừ kho Kem cheese mặn phải là 40g');
  console.log(`[PASS] Luồng 1: Đơn #${order1.body.orderId} = ${expectedTotal}đ, trừ kho Size L ×1.3 + 2 topping chuẩn, +${Math.floor(expectedTotal / 10000)} điểm`);

  // Luồng 2: Chống gian lận giá (cố tình gửi giá 0đ)
  const tamperOrder = await req('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      branchId: 1,
      employeeId: 3,
      customerId: null,
      paymentMethod: 'Tiền mặt',
      items: [
        {
          drinkId: 1,
          quantity: 1,
          GiaCoBan: 0,
          options: {
            size: { ten: 'L', gia: 0 },
            duong: { ten: '50%', gia: 0 },
            da: { ten: 'Ít đá', gia: 0 },
            topping: [{ ten: 'Trân châu đen', gia: 0 }],
          },
        },
      ],
    }),
  });
  assert(tamperOrder.status === 201, `Đơn test giá thất bại: ${JSON.stringify(tamperOrder.body)}`);
  const expectedTamper = Number(drink1.GiaCoBan) + 5000 + 8000;
  assert(tamperOrder.body.data.TongTien === expectedTamper, `LỖ HỔNG GIÁ: ${tamperOrder.body.data.TongTien} != ${expectedTamper}`);
  console.log(`[PASS] Luồng 2 (chống sửa giá 0đ): Backend vẫn thu đúng ${expectedTamper}đ từ DB (Đơn #${tamperOrder.body.orderId})`);

  // Luồng 4: Tạo phiếu nhập test & kiểm chứng Trigger cộng kho
  const invBeforeImp = stockMap(await req('/api/inventory?branchId=1'));
  const imp = await req('/api/stock-imports', {
    method: 'POST',
    body: JSON.stringify({
      branchId: 1,
      employeeId: 1,
      supplierId: 1,
      note: 'Phiếu nhập kiểm thử tự động',
      items: [{ ingredientId: 1, quantity: 100, unitPrice: 180 }],
    }),
  });
  assert(imp.status === 201 && imp.body.data.TongTienNhap === 18000, `Phiếu nhập sai: ${JSON.stringify(imp.body)}`);
  const invAfterImp = stockMap(await req('/api/inventory?branchId=1'));
  assert(Number((invAfterImp.get(1) - invBeforeImp.get(1)).toFixed(2)) === 100, 'Trigger cộng kho sai');
  console.log(`[PASS] Luồng 4: Phiếu nhập #${imp.body.data.MaPN} cộng đúng +100g Hồng trà khô, TongTienNhap = 18.000đ`);

  console.log('\n=== TẤT CẢ 5 LUỒNG KIỂM THỬ ĐỀU PASS! ===');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
