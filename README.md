# Giải đấu bóng đá

Web hiển thị bảng xếp hạng, lịch thi đấu xoay tua và nhập tỉ số cho một giải bóng đá. Next.js + Upstash Redis.

## Tính năng

- **Bảng xếp hạng**: điểm, hiệu số, phong độ 5 trận gần nhất; bấm hàng của đội để xem toàn bộ trận đã có tỉ số trong giải, theo vòng đấu mới nhất.
- **Lịch thi đấu**: chia theo vòng; ai cũng nhập được tỉ số.
- **Quản trị** (cần đăng nhập): thêm/xóa đội kèm người chơi, tải hoặc xóa logo đội, đổi tên giải, bật trạng thái Done, tạo lịch xoay tua, khóa/mở khóa tỉ số.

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

- Toàn bộ dữ liệu giải lưu ở một khóa Redis `tournament:state`.
- Khi deploy lại, dữ liệu được giữ nếu vẫn kết nối cùng cơ sở dữ liệu Redis và giữ nguyên khóa này. Kiểm tra các biến Redis của môi trường Production và sao lưu dữ liệu trước khi triển khai; nếu chưa cấu hình Redis, dữ liệu trong bộ nhớ không được giữ khi deploy hoặc restart.
- Lần đầu chạy, app dùng danh sách 14 đội mẫu trong `lib/tournament.ts`; dữ liệu được ghi vào Redis khi có thao tác đầu tiên.
- Thêm/xóa đội hoặc tạo lại lịch sẽ xóa toàn bộ kết quả hiện có.
- Trong quản trị, chọn **Logo** ở đội để tải ảnh PNG, JPEG hoặc WebP (tối đa 5 MB); ảnh được thu nhỏ và lưu cùng dữ liệu giải. Chỉ tải ảnh bạn có quyền sử dụng.
- Đội chưa có ảnh dùng huy hiệu SVG theo màu áo, không phải logo chính thức.
