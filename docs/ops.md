# Vận hành Forge

Forge chạy trên Mac của chủ dự án bằng Docker Desktop, gồm ba dịch vụ trong `docker-compose.yml`:

| Dịch vụ | Việc | Ghi chú |
|---|---|---|
| `postgres` | Postgres 18, dữ liệu ở volume `forge_pgdata` | Chỉ mở `127.0.0.1:54329` cho máy Mac. Cổng 5432 là của Postgres khác, không đụng. |
| `tailscale` | Node Tailscale tên `forge`, bật Funnel | Trạng thái node ở volume `forge_tsstate`. Cấu hình serve ở `deploy/tailscale/serve.json`. |
| `api` | API Hono + bản build web (`apps/web/dist`) | Dùng chung mạng của `tailscale`. Lúc khởi động chạy migration trước, rồi mới chạy API. |

Địa chỉ công khai: **https://forge.tail165c5b.ts.net**

## File bí mật

Bí mật thật **chỉ** nằm ở `~/.config/forge/forge.env` (chmod 600, ngoài repo, không commit, không copy đi đâu):

```
POSTGRES_PASSWORD=...   # chỉ dùng ký tự A-Z a-z 0-9 . _ ~ - (mật khẩu được ghép vào DATABASE_URL)
TS_AUTHKEY=tskey-auth-...
AI_API_KEY=...          # để trống nếu 9router không cần key
AI_MODEL_DEFAULT=...
```

`.env.example` trong repo chỉ liệt kê tên biến kèm giá trị giả. Thiếu `POSTGRES_PASSWORD`, `TS_AUTHKEY` hoặc `AI_MODEL_DEFAULT` thì Compose dừng ngay và báo tên biến.

Mọi lệnh bên dưới chạy ở thư mục gốc của repo. Lệnh nào cũng có `--env-file` và `-p forge`.

Đừng chạy `docker compose --env-file ~/.config/forge/forge.env -p forge config` khi không có `--quiet`, vì lệnh đó in mật khẩu ra màn hình.

## Việc chủ dự án làm trong Tailscale admin (một lần)

Mở https://login.tailscale.com/admin:

1. **DNS**: bật **MagicDNS** và **HTTPS Certificates**.
2. **Access controls**: cho phép Funnel. Policy file phải có `nodeAttrs` cấp `funnel` cho node, ví dụ:
   ```json
   "nodeAttrs": [{ "target": ["autogroup:member"], "attr": ["funnel"] }]
   ```
   Cách nhanh nhất: chạy `tailscale funnel` một lần trên máy bất kỳ, rồi bấm link Tailscale đưa ra để nó tự thêm.
3. **Settings > Keys**: tạo **auth key**, rồi chép vào `TS_AUTHKEY` trong `~/.config/forge/forge.env`. Không chọn Ephemeral. Key dùng một lần là đủ, vì Compose đặt `TS_AUTH_ONCE=true` và lần sau node tự dùng lại trạng thái đã lưu.
4. **Machines**: **trước lần khởi động đầu tiên**, xoá mọi máy cũ tên `forge`. Nếu còn máy cũ, node mới sẽ thành `forge-1`, tên miền không còn khớp `ORIGIN`/`RP_ID`, và passkey hỏng.
5. **Machines > forge > ⋯ > Disable key expiry**: làm sau khi node lên lần đầu. Nếu không, khoảng 180 ngày sau node rớt khỏi tailnet.

## Khởi động, dừng, xem log

```bash
docker compose --env-file ~/.config/forge/forge.env -p forge up -d --build          # khởi động hoặc cập nhật sau khi pull code mới
docker compose --env-file ~/.config/forge/forge.env -p forge ps                     # cả ba dịch vụ phải "Up", postgres phải "(healthy)"
docker compose --env-file ~/.config/forge/forge.env -p forge logs -f api            # log API, bao gồm dòng "migrate: up to date"
docker compose --env-file ~/.config/forge/forge.env -p forge logs -f tailscale      # log node Tailscale (có thể chứa thông tin tài khoản, đừng dán công khai)
docker compose --env-file ~/.config/forge/forge.env -p forge exec tailscale tailscale funnel status   # phải thấy "Funnel on"
docker compose --env-file ~/.config/forge/forge.env -p forge stop                   # dừng, giữ nguyên dữ liệu
docker compose --env-file ~/.config/forge/forge.env -p forge down                   # dừng và xoá container, volume dữ liệu vẫn còn
```

Không bao giờ chạy `down -v` hay `docker system prune` / `docker volume prune`. Docker trên máy này còn chứa dữ liệu của dự án khác, và `-v` xoá luôn database Forge.

`api` dùng chung network namespace với `tailscale`. Lệnh `docker compose --env-file ~/.config/forge/forge.env -p forge restart tailscale` tự khởi động lại `api` theo. Nhưng nếu `tailscale` tự khởi động lại, ví dụ sau khi crash, thì `api` bị kẹt trong namespace cũ và Funnel trả 502. Khi đó chạy:

```bash
docker compose --env-file ~/.config/forge/forge.env -p forge up -d --force-recreate api
```

## Kiểm tra

```bash
curl -fsS https://forge.tail165c5b.ts.net/api/health
# {"ok":true,"db":"up","ai":"down"|"up","version":"..."}
```

Nếu Tailscale đang chạy trên Mac, MagicDNS đưa request đi qua tailnet, nên kết quả không chứng minh được Funnel hoạt động. Hãy thử thêm từ máy ngoài tailnet, ví dụ iPhone dùng 4G. Lần đầu bật Funnel, chứng chỉ và DNS công khai có thể cần tới khoảng 10 phút.

## Tạo lời mời cho chủ dự án

Chạy trong container `api`, vì container đã có sẵn `DATABASE_URL` và `ORIGIN`:

```bash
docker compose --env-file ~/.config/forge/forge.env -p forge exec api node apps/api/scripts/create-invite.ts --role owner --note "chủ dự án"
# in ra https://forge.tail165c5b.ts.net/moi/<code>
```

Mở link đó trên điện thoại để đăng ký passkey. Mỗi link chỉ dùng được một lần. Lời mời cho thành viên thì dùng `--role member`.

## Sao lưu nhanh

Bản dump chứa dữ liệu người dùng, nên ghi ra ngoài repo. Không bao giờ để trong thư mục repo, vì `COPY . .` có thể đưa nó vào image. Task 11 sẽ thay bước này bằng script sao lưu có mã hoá.

```bash
mkdir -p ~/.config/forge/backups && chmod 700 ~/.config/forge/backups
docker compose --env-file ~/.config/forge/forge.env -p forge exec -T postgres pg_dump -U forge forge > ~/.config/forge/backups/forge-$(date +%F).sql
```

## Postgres cho dev

Khi dev ở máy (`pnpm dev`, test thủ công), dùng một container Postgres riêng, dùng xong bỏ, ở `127.0.0.1:54330`:

```bash
docker run -d --name forge-pg-dev -e POSTGRES_USER=forge -e POSTGRES_PASSWORD=dev \
  -e POSTGRES_DB=forge -p 127.0.0.1:54330:5432 postgres:18-alpine
```

Không dùng cổng 5432, vì đó là Postgres của dự án khác. Cũng không dùng cổng 54329, vì đó là database production của Compose. `DATABASE_URL` trong `.env` để dev phải trỏ tới `54330`, như trong `.env.example`.
