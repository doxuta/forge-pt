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
AI_API_KEY=...          # key của Forge tạo trong dashboard 9router (9router bắt buộc có key cho chat/completions)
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

## 9router (cổng AI cục bộ)

API gọi 9router tại `http://host.docker.internal:20128/v1` (đặt trong `docker-compose.yml`). 9router là dịch vụ launchd của máy Mac, không nằm trong Compose.

### Trạng thái dịch vụ (đã bật ngày 2026-10-28)

- Chỉ bật `~/Library/LaunchAgents/ai.9router.plist`: chạy `9router -p 20128 --host 127.0.0.1` với KeepAlive, nên chỉ lắng nghe trên loopback. Container `api` vẫn gọi tới được qua `host.docker.internal` (đã kiểm: `fetch` từ trong container tới `/v1/models` trả 200).
- `com.9router.autostart.plist` **giữ tắt**: nó mở thêm một bản 9router không có `--host`, nên bind `0.0.0.0` (lộ cổng ra LAN cùng khóa nhà cung cấp) và hai bản tự `kill -9` nhau mỗi lần khởi động.
- `ai.9router-watchdog.plist` **giữ tắt**: cứ 2 phút nó chép OAuth token của Claude Code trong keychain vào DB của 9router. Chủ dự án quyết định có bật hay không. Không có nó thì KeepAlive của `ai.9router` vẫn lo việc crash.
- Hai plist Hermes giữ tắt. Ghi chú nằm ở `~/Library/LaunchAgents.disabled-9router-hermes/BAT-LAI.txt`.
- Kiểm tra: `lsof -nP -iTCP:20128 -sTCP:LISTEN` phải ra đúng một dòng, địa chỉ `127.0.0.1:20128`. Claude Code không đi qua 9router: `grep -c 20128 ~/.claude/settings.json` phải ra `0`.

### Key và model

- `GET /v1/models` mở không cần key, còn `POST /v1/chat/completions` không key trả `401`. Vì vậy `/api/health` báo `"ai":"up"` khi chưa có key: health chỉ ping `/models`.
- Tên model có tiền tố nhà cung cấp, ví dụ `gemini/gemini-3.8-flash`. Forge không dùng nhóm `cc/` (gói Claude).

### Việc chủ dự án làm (chưa làm, Task 10 Bước 3 đến 5 đang chờ)

1. Mở `http://127.0.0.1:20128` trên Mac, đăng nhập dashboard, vào mục **Endpoint & Key**, tạo key mới tên `forge`. Không dùng lại key của công cụ khác.
2. Sửa `~/.config/forge/forge.env` (chmod 600): đặt `AI_API_KEY=<key vừa tạo>` và `AI_MODEL_DEFAULT=<model Gemini>`. Placeholder ban đầu của cả hai là `REPLACE_LATER_TASK_10`. Danh sách model: `curl -fsS http://127.0.0.1:20128/v1/models` (chọn id bắt đầu bằng `gemini/`; ứng viên: `gemini/gemini-3.8-flash`). Đừng dán key vào chat hay commit.
3. Nạp lại cấu hình: `docker compose --env-file ~/.config/forge/forge.env -p forge up -d --force-recreate api` (`restart` không đọc lại env file).
4. Kiểm: `curl -fsS https://forge.tail165c5b.ts.net/api/health` ra `"ai":"up"`. Kiểm key thật bằng một lần gọi chat/completions có header `authorization: Bearer <key>`: phải ra `200`, không phải `401`.
5. Sau đó chạy tiếp Bước 4 (thử `json_schema` và ảnh, ghi kết quả bên dưới) và Bước 5 (tắt thử: `launchctl bootout gui/501/ai.9router`, health phải ra `"ai":"down"` trong 3 giây với `"ok":true`; bật lại: `launchctl bootstrap gui/501 /Users/xuantai/Library/LaunchAgents/ai.9router.plist`). Watchdog đang tắt, nên chạy lại đúng lệnh `bootstrap` này là cách duy nhất để 9router sống lại sau bootout; quên bước này thì Forge mất AI.

### Kết quả thử model (Bước 4)

Chưa có: cần key ở bước trên. Cần ghi lại: `json_schema` có trả JSON hợp lệ khớp schema không, có nhận ảnh base64 không, tên model, độ trễ.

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
