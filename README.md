# Giải đấu bóng đá

Web hiển thị bảng xếp hạng, lịch thi đấu xoay tua và nhập tỉ số cho một giải bóng đá. Next.js + Upstash Redis.

## Tính năng

- **Bảng xếp hạng**: điểm, hiệu số, phong độ 5 trận gần nhất; bấm hàng của đội để xem các trận đã có tỉ số và các trận chưa đá.
- **Lịch thi đấu**: chia theo vòng; ai cũng nhập được tỉ số.
- **Giao diện**: chọn sáng hoặc tối; lựa chọn được lưu trên trình duyệt.
- **Quản trị** (cần đăng nhập): thêm/xóa đội, sửa tên đội và người chơi, tải hoặc xóa logo đội, đổi tên giải, bật trạng thái Done, tạo lịch xoay tua, khóa/mở khóa tỉ số.
- **Vòng bảng và loại trực tiếp**: chia bảng thủ công hoặc ngẫu nhiên, chọn số đội đi tiếp mỗi bảng và số đội cùng hạng kế tiếp có thành tích tốt nhất.

## Tạo giải vòng bảng

1. Đăng nhập quản trị, chọn **Tạo giải mới**. Giải mới bắt đầu với danh sách đội và lịch trống; dữ liệu giải cũ không thay đổi. Dùng danh sách **Giải đấu** để chuyển giữa các giải.
2. Thêm các đội vào giải mới. Ở **Tạo vòng bảng**, chọn số đội mỗi bảng, số đội đi tiếp mỗi bảng và số đội cùng hạng kế tiếp tốt nhất; các bảng phải có cùng số đội. Có thể chia ngẫu nhiên rồi chỉnh từng đội trước khi tạo lịch.
3. Nhập kết quả các trận vòng bảng. Bảng xếp hạng và vị trí đi tiếp hiển thị tạm tính; thứ tự xét điểm, hiệu số, bàn thắng rồi tên đội.
4. Sau khi tất cả trận có tỉ số, admin chốt đội đi tiếp và tạo vòng loại trực tiếp. Các đội được xếp hạt giống theo thành tích vòng bảng; nếu số đội không phải lũy thừa của 2, hạt giống cao nhất được miễn vòng đầu.
5. Nhập tỉ số không hòa cho từng trận loại trực tiếp, rồi admin tạo vòng tiếp theo. Sau trận chung kết, nhà vô địch được hiển thị trên bảng xếp hạng. Kết quả vòng bảng và các vòng đã dùng để tạo vòng sau không thể sửa.

## Chạy local

```bash
pnpm install
```

Tạo `.env.local`:

```
ADMIN_PASSWORD=mat-khau-cua-ban
```

```bash
pnpm dev
```

Mở http://localhost:3000. Khi chưa cấu hình Redis, dữ liệu chỉ lưu tạm trong bộ nhớ và mất khi restart.

## Deploy lên Vercel

1. Push code lên GitHub.
2. Vào [Vercel](https://vercel.com/new) và import repo.
3. Trong project, vào **Storage** (hoặc Marketplace), thêm **Upstash Redis** và nối vào project. Hai biến `KV_REST_API_URL` và `KV_REST_API_TOKEN` được thêm tự động (cũng hỗ trợ `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
4. Vào **Settings → Environment Variables**, thêm `ADMIN_PASSWORD` với mật khẩu admin.
5. Bấm **Redeploy** để áp dụng biến môi trường.

## Biến môi trường

| Biến                                    | Mô tả                               |
| --------------------------------------- | ----------------------------------- |
| `ADMIN_PASSWORD`                        | Mật khẩu đăng nhập admin (bắt buộc) |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | Kết nối Upstash Redis               |

## Ghi chú

- Giải gốc lưu ở khóa Redis `tournament:state`; giải mới lưu ở khóa riêng `tournament:state:<id>` và danh sách ID ở `tournament:ids`. Sao lưu cả các khóa này.
- Khi deploy lại, dữ liệu được giữ nếu vẫn kết nối cùng cơ sở dữ liệu Redis và giữ nguyên khóa này. Kiểm tra các biến Redis của môi trường Production và sao lưu dữ liệu trước khi triển khai; nếu chưa cấu hình Redis, dữ liệu trong bộ nhớ không được giữ khi deploy hoặc restart.
- Lần đầu chạy, app dùng danh sách 14 đội mẫu trong `lib/tournament.ts`; dữ liệu được ghi vào Redis khi có thao tác đầu tiên.
- Với lịch xoay tua, thêm/xóa đội hoặc tạo lại lịch sẽ xóa toàn bộ kết quả hiện có. Sau khi tạo vòng bảng, không thể thêm/xóa đội hoặc thay lịch của giải đó.
- Sửa tên đội hoặc người chơi không xóa lịch và kết quả, kể cả sau khi tạo vòng bảng. Tên đội được dùng làm tiêu chí cuối khi các đội bằng điểm, hiệu số và bàn thắng, nên đổi tên có thể thay đổi thứ tự xếp hạng.
- Trong quản trị, chọn **Logo** ở đội để tải ảnh PNG, JPEG hoặc WebP (tối đa 5 MB); ảnh được thu nhỏ và lưu cùng dữ liệu giải. Chỉ tải ảnh bạn có quyền sử dụng.
- Đội chưa có ảnh dùng huy hiệu SVG theo màu áo, không phải logo chính thức.
