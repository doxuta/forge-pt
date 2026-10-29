# Vận hành Forge

Forge chạy trên Mac của chủ dự án bằng Docker Desktop, gồm ba dịch vụ trong `docker-compose.yml`:

| Dịch vụ | Việc | Ghi chú |
|---|---|---|
| `postgres` | Postgres 18, dữ liệu ở volume `forge_pgdata` | Chỉ mở `127.0.0.1:54329` cho máy Mac. Cổng 5432 là của Postgres khác, không đụng. |
| `tailscale` | Node Tailscale tên `forge`, bật Funnel | Trạng thái node ở volume `forge_tsstate`. Cấu hình serve ở `deploy/tailscale/serve.json`. |
| `api` | API Hono + bản build web (`apps/web/dist`) | Ở mạng mặc định của Compose, không mở cổng nào ra máy Mac; `tailscale` serve chuyển tiếp tới `http://api:3000`. Lúc khởi động chạy migration trước, rồi mới chạy API. |

Địa chỉ công khai: **https://forge.tail165c5b.ts.net**

## File bí mật

Bí mật thật **chỉ** nằm ở `~/.config/forge/forge.env` (chmod 600, ngoài repo, không commit, không copy đi đâu):

```
POSTGRES_PASSWORD=...   # chỉ dùng ký tự A-Z a-z 0-9 . _ ~ - (mật khẩu được ghép vào DATABASE_URL)
TS_AUTHKEY=tskey-auth-...
AI_API_KEY=...          # key của Forge tạo trong dashboard 9router (9router bắt buộc có key cho chat/completions)
AI_MODEL_DEFAULT=...
VAPID_PUBLIC_KEY=...    # tùy chọn, đi cùng VAPID_PRIVATE_KEY; xem mục "Thông báo đẩy (VAPID)"
VAPID_PRIVATE_KEY=...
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

`tailscale` và `api` là hai container độc lập trên mạng mặc định của Compose: serve gọi `api` theo tên dịch vụ (`deploy/tailscale/serve.json`). `tailscale` khởi động lại kiểu nào (lệnh `restart`, crash, Docker tự bật lại) thì `api` vẫn chạy nguyên, và health trả `ok` lại sau khoảng 10 đến 30 giây (đã thử ngày 2026-10-28 với cả `docker compose ... restart tailscale` lẫn `docker restart forge-tailscale-1`). Sau khi sửa `serve.json`, xem nó đã được nạp chưa bằng `docker compose --env-file ~/.config/forge/forge.env -p forge exec tailscale tailscale serve status` (phải thấy `proxy http://api:3000`).

## Khởi động lại Mac

Docker Desktop tự mở khi đăng nhập (bật ngày 2026-10-28 theo yêu cầu của chủ dự án): `"AutoStart": true` trong `~/Library/Group Containers/group.com.docker/settings-store.json`, và `/Applications/Docker.app` có trong Login Items của macOS. Nếu cài đặt này bị tắt, sau mỗi lần khởi động lại (mất điện, macOS tự cập nhật) cả ba container nằm im, https://forge.tail165c5b.ts.net không vào được, và backup đêm nào cũng lỗi `postgres not ready after 5 minutes` cho tới khi có người mở Docker bằng tay. Kiểm: `osascript -e 'tell application "System Events" to get the name of every login item'` phải có `Docker`.

Kể cả khi đã bật, Forge và backup đêm chỉ chạy lại **sau khi chủ dự án đăng nhập vào Mac**: FileVault giữ ổ đĩa khoá tới lúc đăng nhập, còn Docker Desktop và LaunchAgent backup đều cần phiên đăng nhập của người dùng. Khởi động lại không ai đăng nhập thì Forge vẫn tắt. Các container có `restart: unless-stopped` nên tự lên khi Docker lên.

## 9router (cổng AI cục bộ)

API gọi 9router tại `http://host.docker.internal:20128/v1` (đặt trong `docker-compose.yml`). 9router là dịch vụ launchd của máy Mac, không nằm trong Compose.

### Trạng thái dịch vụ (đã bật ngày 2026-10-28)

- Chỉ bật `~/Library/LaunchAgents/ai.9router.plist`: chạy `9router -p 20128 --host 127.0.0.1` với KeepAlive, nên chỉ lắng nghe trên loopback. Container `api` vẫn gọi tới được qua `host.docker.internal` (đã kiểm: `fetch` từ trong container tới `/v1/models` trả 200).
- `com.9router.autostart.plist` **giữ tắt**: nó mở thêm một bản 9router không có `--host`, nên bind `0.0.0.0` (lộ cổng ra LAN cùng khóa nhà cung cấp) và hai bản tự `kill -9` nhau mỗi lần khởi động.
- `ai.9router-watchdog.plist` **giữ tắt**: cứ 2 phút nó chép OAuth token của Claude Code trong keychain vào DB của 9router. Chủ dự án quyết định có bật hay không. Không có nó thì KeepAlive của `ai.9router` vẫn lo việc crash.
- Hai plist Hermes giữ tắt. Ghi chú nằm ở `~/Library/LaunchAgents.disabled-9router-hermes/BAT-LAI.txt`.
- Kiểm tra: `lsof -nP -iTCP:20128 -sTCP:LISTEN` phải ra đúng một dòng, địa chỉ `127.0.0.1:20128`. Claude Code không đi qua 9router: `grep -c 20128 ~/.claude/settings.json` phải ra `0`.

### Key và model

- `GET /v1/models` mở không cần key, còn `POST /v1/chat/completions` không key trả `401`. Vì vậy `/api/health` báo `"ai":"up"` cả khi key sai: health chỉ ping `/models`.
- Tên model có tiền tố nhà cung cấp, ví dụ `gemini/gemini-3-flash-preview`. Forge không dùng nhóm `cc/` (gói Claude).
- Key `forge` (tạo ngày 2026-10-28) nằm trong bảng `apiKeys` của `~/.9router/db/data.sqlite`, cùng định dạng dashboard tạo (`sk-<machineId>-<6 ký tự>-<hmac8>`), và chỉ nằm trong `forge.env`. Thu hồi: tắt hoặc xoá key `forge` trong dashboard, mục **Endpoint & Key**. Bản DB trước khi thêm key: `~/.9router/db/backups/manual-before-forge-key/`.
- `AI_MODEL_DEFAULT=gemini/gemini-3-flash-preview`. Đổi model: sửa `forge.env` rồi chạy `docker compose --env-file ~/.config/forge/forge.env -p forge up -d --force-recreate api` (`restart` không đọc lại env file).

### Kết quả thử model và tắt thử (2026-10-28)

Đo thẳng trên 9router đang chạy:

| Model | JSON (schema nằm trong prompt) | Ảnh base64 | Ghi chú |
| --- | --- | --- | --- |
| `gemini/gemini-3-flash-preview` (đang dùng) | đúng schema 6/6 lần, ~1,8 giây | đọc đúng, ~1,3 giây | khoảng 210–260 token suy nghĩ ẩn mỗi lần gọi |
| `gemini/gemini-3.5-flash-lite` | đúng schema 2/2, ~0,9 giây | đọc đúng, ~2 giây | phương án dự phòng nhanh |
| `gemini/gemini-3.6-flash` | — | đọc đúng nhưng chậm (54 giây) | |
| `gemini/gemini-3.8-flash`, `3.7-flash`, `3.1-pro-preview` | — | — | lúc thử chỉ trả 429/503 ("high demand", hết quota) |

Những điều Forge phải tính đến, đã sửa trong `apps/api/src/ai/gateway.ts` ngày 2026-10-28:

- Không có `"stream": false` thì 9router trả SSE (`data: {...}`), kể cả với POST thường. Gateway luôn gửi `stream: false`.
- Với Gemini, 9router **bỏ** `response_format` (`json_schema`): model trả văn markdown. Đường Gemini của 9router cũng chỉ giữ system message **cuối cùng**. Vì vậy gateway vẫn gửi `response_format`, và còn nêu schema ngay trong system message cuối của nơi gọi (chưa có thì tự thêm một cái). Nơi gọi vẫn phải tự parse và kiểm JSON.
- Gemini báo bị cắt cụt bằng `finish_reason: "max_tokens"`, không phải `"length"`. Gateway coi cả hai là `AiTruncatedError`.
- Token suy nghĩ ẩn của Gemini 3 tính vào `max_tokens`: đặt 300–400 thì có lần bị cắt, đặt 1000 thì ổn. Đặt `maxTokens` từ 1024 trở lên.
- Quota Gemini miễn phí trả 429 (9router báo thành `503`) sau khoảng 15 lần gọi trong vài phút. Một người dùng vài lần mỗi bữa thì đủ; không bắn nhiều lần gọi cho một thao tác.
- 9router báo `prompt_tokens` khoảng 2.300 cho prompt khoảng 60 token, vì nó tự thêm ngữ cảnh.

Tắt thử (Bước 5): sau `launchctl bootout gui/501/ai.9router`, health ra `{"ok":true,"db":"up","ai":"down"}` trong 1,1 giây. Sau `launchctl bootstrap gui/501 /Users/xuantai/Library/LaunchAgents/ai.9router.plist` thì `ai` về `up`, và 9router vẫn chỉ nghe ở `127.0.0.1:20128`. Watchdog đang tắt, nên chạy lại đúng lệnh `bootstrap` này là cách duy nhất để 9router sống lại sau bootout.

## Thông báo đẩy (VAPID)

Nhắc cân sáng, nhắc check-in tuần và nhắc tập đi qua Web Push, cần một cặp khóa VAPID. Khóa chỉ đọc từ biến môi trường (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`), nằm ở `~/.config/forge/forge.env`. Không có khóa thì mục "Nhắc nhở" trong Cài đặt ẩn và mọi thứ khác chạy bình thường.

**Tạo khóa một lần (Chủ dự án làm).** Claude không đọc, không ghi file này.

1. Chạy ở thư mục bất kỳ, không phải trong repo: `npx web-push generate-vapid-keys --json`.
2. Thêm hai dòng `VAPID_PUBLIC_KEY=…` và `VAPID_PRIVATE_KEY=…` (giá trị lấy từ kết quả lệnh trên) vào `~/.config/forge/forge.env`. Đừng dán khóa vào repo, chat hay log.
3. Sao lưu `~/.config/forge/forge.env` cùng khóa giải mã backup (mục "Backup"). Mất khóa thì mọi đăng ký thông báo ở mọi thiết bị (iPhone) phải bật lại.
4. Khởi động lại API theo mục "Khởi động, dừng, xem log" (`docker compose --env-file ~/.config/forge/forge.env -p forge up -d --build`). Kiểm tra: mở Forge, Cài đặt hiện mục "Nhắc nhở".

**Container ra được dịch vụ push của Apple.** Lệnh này in `403` (Apple từ chối vì không có chữ ký, nhưng chứng tỏ kết nối ra được):

```bash
docker run --rm node:22-slim node -e "fetch('https://web.push.apple.com/',{method:'POST'}).then(r=>console.log(r.status))"
```

**Không đổi khóa tùy tiện.** Đổi khóa thì mọi đăng ký cũ hỏng: Apple trả `403 VapidPkHashMismatch`, Forge xóa đăng ký đó ở máy chủ và gỡ đăng ký trên máy khi mở app. Sau đó mở Forge › Cài đặt › Nhắc nhở › bấm "Bật nhắc nhở" lại (Chủ dự án làm; iOS đòi một cử chỉ bấm).

**Khi nào nhắc được gửi.**

- Mac ngủ hay tắt thì không có nhắc. Mac thức lại trong cửa sổ của lời nhắc thì gửi đúng một lần; quá cửa sổ thì bỏ qua, không gửi dồn.
- Cửa sổ: cân 07:00–10:00; check-in thứ Hai 07:00–11:00 (thay nhắc cân của sáng thứ Hai); tập 60 phút trước "Giờ hay tập" (mặc định 18:00).
- Tối đa 2 nhắc mỗi ngày, không nhắc trong 21:00–06:00.
- Vòng lặp chạy mỗi 5 phút trong tiến trình API; không cron, không launchd.

**Kiểm tra nhanh.** Không được có lỗi lặp lại:

```bash
docker compose --env-file ~/.config/forge/forge.env -p forge logs api | grep "forge tick"
```

## Bật nhắc nhở trên iPhone

Chủ dự án làm, một lần, sau khi đã thêm khóa VAPID và khởi động lại API (mục trên).

1. iPhone chạy iOS 16.4 trở lên. Thông báo dạng declarative cần iOS 18.4 trở lên; máy cũ hơn dùng `push-sw.js`.
2. Mở https://forge.tail165c5b.ts.net trong Safari › Chia sẻ › Thêm vào Màn hình chính.
3. Mở Forge **từ biểu tượng** trên Màn hình chính (không mở trong Safari) › Cài đặt › Nhắc nhở › "Bật nhắc nhở" › Cho phép.
4. Bấm "Gửi thử", rồi khóa máy: thông báo tiếng Việt hiện ra; bấm vào thì mở đúng Forge, không mở Safari. (Tùy chọn, trước bước 2: thử "Bật nhắc nhở" và "Gửi thử" từ Safari trên Mac ở địa chỉ Funnel, để loại lỗi máy chủ trước khi thử trên iPhone.)
5. Đặt "Giờ hay tập" trong Cài đặt để nhắc tập đến đúng lúc.
6. Tắt: nút "Tắt nhắc nhở" trong Forge, hoặc Cài đặt iPhone › Forge › Thông báo.
7. Xóa app khỏi Màn hình chính rồi cài lại: lần gửi sau nhận 410, Forge xóa đăng ký cũ. Mở app mới và bật lại.
8. Không thấy thông báo: kiểm tra Tập trung (Focus) và Tóm tắt theo lịch của iOS; xem log `forge tick` (lệnh ở mục trên); kiểm tra Mac đang thức.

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

Image runtime chỉ có Node, không có pnpm, nên trong container chỉ dùng dạng lệnh `node apps/api/scripts/create-invite.ts ...` ở trên. Trên máy dev (có pnpm và `DATABASE_URL`, `ORIGIN` trong `.env`) dạng `pnpm --filter @forge/api invite:create -- --role owner` cũng chạy được: script bỏ dấu `--` mà pnpm chuyển tiếp.

## Nghiệm thu trên iPhone (Phần 0)

Chủ dự án làm trên iPhone thật. Tắt Wi-Fi, dùng 4G, để chứng minh Funnel hoạt động từ ngoài tailnet. Đánh dấu từng mục:

**Lưu ý trước khi bắt đầu:** Safari và app cài ra màn hình chính là hai môi trường tách biệt. Đăng nhập, service worker và IndexedDB của tab Safari không chuyển sang app đã cài (iOS không tài liệu hoá điều ngược lại). Vì vậy việc onboarding và ghi buổi tập thật phải làm trong app đã cài, không làm trong tab Safari.

1. [ ] Mở `https://forge.tail165c5b.ts.net` trong Safari → thấy màn "Đăng nhập Forge".
2. [ ] Trên Mac tạo lời mời (mục "Tạo lời mời cho chủ dự án" ở trên). Mở link trên iPhone, bấm "Tạo passkey và bắt đầu", xác thực Face ID → vào màn "Hôm nay".
3. [ ] Thêm vào màn hình chính (Chia sẻ > Thêm vào Màn hình chính). Mở từ icon → không còn thanh Safari, icon là quả tạ ấm. Khi còn mạng, **chờ thấy "Đã sẵn sàng dùng offline"** ở lần mở đầu tiên này (service worker của app đã cài chỉ báo đúng một lần, ở lần cài đầu; bấm "Đóng" cho thông báo). Không thấy thì đợi hoặc mở lại khi còn mạng, đừng bỏ qua.
   - [ ] Nếu app hiện "Đăng nhập Forge" (đăng nhập Safari không sang app), bấm "Đăng nhập bằng passkey" và xác thực Face ID. Đây là lần thử đăng nhập passkey trong chế độ standalone.
   - [ ] Trong app đã cài, vào tab "Cài đặt", kéo xuống mục "Tài khoản", bấm "Đăng xuất" → về màn "Đăng nhập Forge". Bấm "Đăng nhập bằng passkey" lần nữa → vào lại "Hôm nay". Bước này luôn làm, kể cả khi app đã tự đăng nhập, để chắc chắn đăng nhập trong standalone chạy.
4. [ ] Tắt hẳn app (vuốt khỏi bộ chuyển app) rồi mở lại → vẫn đăng nhập.
5. [ ] Chỉ bật chế độ máy bay **sau khi đã thấy "Đã sẵn sàng dùng offline" ở bước 3** (thông báo đó không hiện lại ở các lần mở sau) → mở lại app vẫn được, vẫn thấy thanh tab ở dưới. App không còn nhãn "Đang offline" (đã bỏ, vì trong app cài ra màn hình chính iPhone báo sai). Sau vài giây các thẻ cần mạng tự ẩn (tuần này, chỉ tiêu hôm nay, kế hoạch "nếu… thì…"), còn thẻ buổi tiếp theo hiện buổi đã lưu trên máy hoặc báo "Cần mạng để tải". Thử "Đăng xuất" (Cài đặt › Tài khoản) lúc đang offline: vẫn về màn "Đăng nhập Forge"; việc đăng xuất với server được hoàn tất vào lần tiếp theo bạn mở app ở màn "Hôm nay" khi có mạng, và app không tự đăng nhập lại (sẽ thấy "Đăng nhập Forge").
6. [ ] Deploy một thay đổi nhỏ trên Mac (`docker compose --env-file ~/.config/forge/forge.env -p forge up -d --build`). Sau đó **đưa app về màn hình chính rồi mở lại (hoặc vuốt tắt hẳn rồi mở lại)**; app đang nằm nền không tự điều hướng nên trình duyệt chỉ kiểm tra bản mới khi app được hiện lại → thấy "Có bản mới", bấm "Cập nhật" → nhận bản mới.
7. [ ] Bật "Start Docker Desktop when you sign in" trước (mục "Khởi động lại Mac" ở trên). Khởi động lại Mac rồi đăng nhập → trong 2 phút `curl -fsS https://forge.tail165c5b.ts.net/api/health` trả `ok`, `ai` là `up`.

Sau khi nghiệm thu xong, làm bài thử gym theo [ops/gym-test.md](ops/gym-test.md).

## Backup (sao lưu mã hoá hằng đêm)

Postgres giữ dữ liệu sức khoẻ, nên bản sao lưu luôn được mã hoá bằng [age](https://github.com/FiloSottile/age). Bản dump thô đi ra khỏi container qua stdout của `docker compose exec`, được mã hoá ngay trên máy host trong một pipe, và không bao giờ được ghi xuống đĩa. Ổ đĩa Mac đã bật FileVault (`fdesetup status` ra `FileVault is On.`, kiểm ngày 2026-10-28). Nếu một ngày nó tắt, bật lại ở System Settings > Privacy & Security > FileVault.

Cách hoạt động:

- `scripts/backup.sh`: chờ `pg_isready` tối đa khoảng 5 phút (sau khi Mac thức dậy Docker có thể chưa lên), chạy `pg_dump -Fc` trong container `postgres`, mã hoá bằng `age -R ~/.config/forge/backup.pub`, ghi ra file `.tmp` rồi `mv`. Đích (theo `FORGE_BACKUP_DEST`, ở plist là): `~/Library/Mobile Documents/com~apple~CloudDocs/ForgeBackups/nightly/forge-YYYY-MM-DD-HHMMSS.dump.age` (iCloud Drive; tên có giờ nên không bao giờ ghi đè). Sau khi ghi xong, xoá `forge-*.dump.age` cũ hơn 30 ngày, chỉ trong thư mục đích. Lỗi nào cũng in một dòng `backup: ERROR ...` có giờ vào log và hiện thêm một thông báo macOS "Sao lưu Forge lỗi" (gửi bằng `osascript`, chỉ là cố gắng tốt nhất: Focus hay cài đặt thông báo có thể chặn nó, và nó không đổi mã thoát); thành công thì dòng cuối là `backup: ok <file> <số byte>`.
- **Thư mục `nightly/` do chính job launchd tạo và sở hữu.** macOS chỉ cho `/bin/bash` chạy dưới launchd liệt kê, ghi đè, xoá những file/thư mục do chính nó tạo (nhãn `com.apple.macl`); thư mục `ForgeBackups/` cấp trên và file do tiến trình khác tạo thì nó không liệt kê hay xoá được (`Operation not permitted`). Vì vậy **chạy tay/tương tác đừng ghi vào `nightly/`** (file đó job sẽ không dọn được), và không cần cấp Full Disk Access cho `/bin/bash`. `FORGE_BACKUP_DEST` (đường dẫn tuyệt đối, bắt buộc, script không có giá trị mặc định) chọn thư mục đích: plist đặt nó là `nightly/`, còn chạy tay thì phải trỏ chỗ khác (xem mục "Chạy tay").
- `deploy/launchd/com.forge.backup.plist`: chạy script lúc 03:00 mỗi ngày. Nếu Mac ngủ đúng giờ đó, launchd chạy bù khi máy thức. Nếu Mac tắt hẳn thì lần đó bị bỏ qua. Plist đặt sẵn `PATH` (launchd không có PATH của shell) và `WorkingDirectory`; log ở `~/Library/Logs/forge-backup.log`.
- Hai khoá age nằm ở `~/.config/forge/` (chmod 600, ngoài repo): `backup.pub` để mã hoá, `backup.key` để giải mã. **`backup.key` là bí mật.** Mất nó thì mọi bản sao lưu thành rác; lộ nó thì ai có file `.age` cũng đọc được dữ liệu.

### Việc chủ dự án làm (chưa làm)

1. **Cất một bản `backup.key` ở ngoài máy này**, ví dụ trong trình quản lý mật khẩu hoặc một USB cất kỹ. Đừng để nó trong iCloud Drive cạnh các file `.age`, vì như vậy mã hoá không còn tác dụng. Đừng dán nội dung vào chat hay commit.
2. (Tuỳ chọn) File cũ `ForgeBackups/forge-2026-10-28.dump.age` ở thư mục cấp trên là bản thử từ lần chạy tay đầu tiên, job không dọn được. Xoá tay trong Finder khi thấy tiện.

### Cài lịch chạy

```bash
cp deploy/launchd/com.forge.backup.plist ~/Library/LaunchAgents/
launchctl bootstrap gui/501 ~/Library/LaunchAgents/com.forge.backup.plist
launchctl list | grep com.forge.backup                              # phải có một dòng
launchctl kickstart -k gui/501/com.forge.backup                     # chạy thử ngay
launchctl print gui/501/com.forge.backup | grep "last exit code"    # phải ra 0
```

Plist ghi cứng đường dẫn thư mục repo đang chứa stack (`WorkingDirectory` và đường dẫn `scripts/backup.sh`). Khi chuyển sang checkout khác (ví dụ merge nhánh rồi xoá worktree), làm đúng thứ tự trong mục "Chuyển sang repo chính sau khi merge" bên dưới. Quên bước này thì mỗi đêm backup lỗi `No such file`.

Gỡ lịch: `launchctl bootout gui/501/com.forge.backup && rm ~/Library/LaunchAgents/com.forge.backup.plist`.

### Chạy tay

Ghi vào thư mục riêng, không phải `nightly/` (xem trên). Bản dump vẫn được mã hoá, nhưng thư mục này nằm ngoài iCloud nên chỉ là bản trên máy:

```bash
mkdir -p ~/.config/forge/backups && chmod 700 ~/.config/forge/backups
FORGE_BACKUP_DEST="$HOME/.config/forge/backups" ./scripts/backup.sh
```

Bản của job: `ls ~/Library/Mobile\ Documents/com~apple~CloudDocs/ForgeBackups/nightly/` (liệt kê từ Terminal thì được).

Kiểm tra mỗi tuần (bắt được cả lỗi không kịp báo, ví dụ plist trỏ vào thư mục đã xoá): `ls -t ~/Library/Mobile\ Documents/com~apple~CloudDocs/ForgeBackups/nightly/ | head -1` phải là file chưa quá 2 ngày; nếu cũ hơn, xem `tail ~/Library/Logs/forge-backup.log`.

### Khôi phục và kiểm tra

`scripts/restore.sh <file.dump.age> <dbname>` tạo database **mới** tên `<dbname>` (`createdb`) rồi `pg_restore --no-owner` vào đó, cả hai qua `docker compose exec -T postgres`. Nó không dùng `-C` hay `--clean`, từ chối tên `forge` (database đang chạy), và dừng nếu `<dbname>` đã tồn tại. Giải mã dùng `~/.config/forge/backup.key`; nó kiểm file và khoá đọc được, giải mã thử toàn bộ file trước khi tạo gì (`createdb -T template0`). Nếu `pg_restore` lỗi, nó xoá đúng database mà lần chạy này vừa tạo.

Thử khôi phục (nên làm định kỳ: bản sao lưu chưa từng khôi phục thì chưa chắc dùng được):

```bash
./scripts/restore.sh ~/Library/Mobile\ Documents/com~apple~CloudDocs/ForgeBackups/nightly/forge-YYYY-MM-DD-HHMMSS.dump.age forge_restore_test
# hai số này phải bằng nhau (so migrations vì lúc đầu chưa có user nào, 0 = 0 không chứng minh gì):
docker compose --env-file ~/.config/forge/forge.env -p forge exec -T postgres psql -U forge -d forge -Atc "select count(*) from drizzle.__drizzle_migrations"
docker compose --env-file ~/.config/forge/forge.env -p forge exec -T postgres psql -U forge -d forge_restore_test -Atc "select count(*) from drizzle.__drizzle_migrations"
# so thêm danh sách bảng public (information_schema.tables), rồi xoá database thử:
docker compose --env-file ~/.config/forge/forge.env -p forge exec -T postgres dropdb -U forge forge_restore_test
```

Khôi phục thật sau sự cố (database `forge` mất hoặc hỏng) là việc làm tay có chủ đích: khôi phục vào một database mới như trên, kiểm tra, rồi mới đổi `DATABASE_URL` hoặc đổi tên database. Script không bao giờ ghi đè `forge`.

File `*.age`, `*.sql`, `*.dump*` đều bị `.gitignore` và `.dockerignore` loại. Đừng để bản sao lưu trong thư mục repo.

## Chuyển sang repo chính sau khi merge

Phần 0 được làm và deploy từ worktree `/Users/xuantai/forge-pt/.claude/worktrees/part0-foundation`. Stack đang chạy bám vào thư mục đó ở ba chỗ:

- `forge-tailscale-1` bind-mount `<worktree>/deploy/tailscale` vào `/config`. Docker giải lại đường dẫn này mỗi lần container khởi động, nên khi worktree đã bị xoá, lần khởi động lại tiếp theo (Mac khởi động lại, Docker cập nhật, tailscale crash) không còn `serve.json`: serve và Funnel tắt mà không báo lỗi gì, iPhone không vào được Forge.
- Nhãn `com.docker.compose.project.working_dir` của mọi container trỏ vào worktree.
- `~/Library/LaunchAgents/com.forge.backup.plist` chạy `<worktree>/scripts/backup.sh` với `WorkingDirectory` là worktree.

Dữ liệu không phụ thuộc thư mục: volume `forge_pgdata` và `forge_tsstate` đặt tên theo project `forge` (`name: forge` trong `docker-compose.yml` cộng `-p forge`), nên dựng lại stack từ checkout khác với cùng `-p forge` dùng lại đúng hai volume đó.

Làm đúng thứ tự, **chỉ xoá worktree ở bước cuối**:

1. Ở checkout chính, đưa `main` lên bản đã merge nhánh `worktree-part0-foundation`, rồi kiểm có đủ file:
   ```bash
   cd /Users/xuantai/forge-pt
   git switch main
   git merge --ff-only worktree-part0-foundation      # hoặc cách merge đã chọn khi kết thúc nhánh
   ls deploy/tailscale/serve.json scripts/backup.sh deploy/launchd/com.forge.backup.plist
   docker volume ls --filter name=forge_             # phải thấy forge_pgdata và forge_tsstate
   ```
2. Dựng lại cả stack từ checkout chính (cùng project `forge`, volume giữ nguyên; Forge gián đoạn vài giây):
   ```bash
   docker compose --env-file ~/.config/forge/forge.env -p forge up -d --build --force-recreate
   ```
3. Kiểm stack đã rời worktree:
   ```bash
   docker inspect forge-tailscale-1 --format '{{range .Mounts}}{{.Source}} {{end}}'
   # phải chứa /Users/xuantai/forge-pt/deploy/tailscale (Docker Desktop thêm tiền tố /host_mnt), không còn .claude/worktrees
   docker inspect forge-api-1 --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}'
   # phải ra /Users/xuantai/forge-pt
   docker compose --env-file ~/.config/forge/forge.env -p forge ps                  # ba dịch vụ Up, postgres (healthy)
   docker compose --env-file ~/.config/forge/forge.env -p forge exec tailscale tailscale serve status   # Funnel on, proxy http://api:3000
   curl -fsS --retry 15 --retry-delay 2 --retry-all-errors --max-time 5 https://forge.tail165c5b.ts.net/api/health
   ```
   Thêm một lần mở https://forge.tail165c5b.ts.net trên iPhone dùng 4G.
4. Trỏ job backup sang checkout chính. File plist trong repo vẫn ghi đường dẫn worktree, nên sửa nó, commit, rồi cài lại:
   ```bash
   sed -i '' 's#/forge-pt/.claude/worktrees/part0-foundation#/forge-pt#g' deploy/launchd/com.forge.backup.plist
   grep -c worktrees deploy/launchd/com.forge.backup.plist      # phải ra 0
   git add deploy/launchd/com.forge.backup.plist
   git commit -m "fix(ops): point the backup agent at the main checkout"
   launchctl bootout gui/501/com.forge.backup
   cp deploy/launchd/com.forge.backup.plist ~/Library/LaunchAgents/
   launchctl bootstrap gui/501 ~/Library/LaunchAgents/com.forge.backup.plist
   launchctl print gui/501/com.forge.backup | grep "working directory"   # /Users/xuantai/forge-pt
   launchctl kickstart -k gui/501/com.forge.backup
   ```
   Chờ vài giây cho job chạy xong, rồi:
   ```bash
   launchctl print gui/501/com.forge.backup | grep "last exit code"      # phải ra 0
   tail -1 ~/Library/Logs/forge-backup.log                             # phải là "backup: ok ..."
   ```
5. Chỉ khi bước 3 và 4 đều đạt mới xoá worktree. `git worktree remove` xoá cả file bị `.gitignore` bỏ qua, mà sổ theo dõi `.superpowers/sdd/` (ledger, rulings, review) chỉ nằm trong worktree, chưa có ở checkout chính. Chép nó sang trước, kiểm bản chép, rồi mới mở khoá (worktree đang bị khoá) và xoá:
   ```bash
   mkdir -p /Users/xuantai/forge-pt/.superpowers/sdd
   cp -R /Users/xuantai/forge-pt/.claude/worktrees/part0-foundation/.superpowers/sdd/. /Users/xuantai/forge-pt/.superpowers/sdd/
   ls -la /Users/xuantai/forge-pt/.superpowers/sdd /Users/xuantai/forge-pt/.superpowers/sdd/2026-10-28-forge-part0-foundation   # phải có .gitignore, progress.md
   cd /Users/xuantai/forge-pt
   git worktree unlock .claude/worktrees/part0-foundation
   git worktree remove .claude/worktrees/part0-foundation
   ```
   Sau đó chạy lại lệnh `curl` health ở bước 3 và `launchctl print ... | grep "last exit code"` một lần nữa.

## Postgres cho dev

Khi dev ở máy (`pnpm dev`, test thủ công), dùng một container Postgres riêng, dùng xong bỏ, ở `127.0.0.1:54330`:

```bash
docker run -d --name forge-pg-dev -e POSTGRES_USER=forge -e POSTGRES_PASSWORD=dev \
  -e POSTGRES_DB=forge -p 127.0.0.1:54330:5432 postgres:18-alpine
```

Không dùng cổng 5432, vì đó là Postgres của dự án khác. Cũng không dùng cổng 54329, vì đó là database production của Compose. `DATABASE_URL` trong `.env` để dev phải trỏ tới `54330`, như trong `.env.example`.
