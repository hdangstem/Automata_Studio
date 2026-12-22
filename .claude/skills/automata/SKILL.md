---
name: automata
description: Làm việc với dự án automata (cơ cấu chuyển động, cá đuối, búa gõ, cánh, cam, bánh răng, đế, gá motor, file cắt laser / STL) trong Automata Studio. Dùng khi người dùng nhờ tạo, sửa, kiểm tra, thêm bộ phận, xuất file cho một mẫu chuyển động, hoặc nói "cái này", "khớp này" khi đang mở app Studio.
---

# Automata Studio: làm chung một dự án

Mọi thứ đi qua một lệnh. Chạy ở gốc repo:

    node studio.js            # xem mọi lệnh
    node studio.js chon       # người dùng đang mở dự án nào, chọn khớp/khâu nào → hiểu "cái này"
    node studio.js xem <da>   # tóm tắt ~10 dòng. ĐỪNG đọc du_an.json hay js/ khi lệnh này đủ
    node studio.js sua <da> C.x+=2 motor.loai=n20 array.n=9    # nhiều sửa trong một lệnh; tự in kết quả kiểm tra
    node studio.js them <da> khung    /  bp (danh sách bộ phận + tham số)
    node studio.js anh <da> khung=6   # chụp từ app → đọc anh.png MỘT lần sau khi đã xong, không chụp sau mỗi sửa
    node studio.js co <da> 70%        # đổi cỡ (ngang=250 | min để xem cỡ nhỏ nhất). ĐỪNG tự nhân số bằng tay: ván, chốt, motor không co theo
    node studio.js xep <da> giay=10   # xếp miếng tiết kiệm gỗ (người dùng có thể đã tự xếp: hỏi trước khi xếp lại)
    node studio.js xuat <da>          # SVG + STL + vật tư vào du_an/<da>/xuat

App đang mở (`serve`, cổng 8770; preview tên "automata-studio") tự cập nhật ngay khi lệnh ghi file; người dùng sửa trong app thì file cũng đổi ngay. Luôn `xem` lại trước khi sửa nếu người dùng vừa thao tác. Lỡ tay: `hoan <da>`.

## Nguyên tắc
1. **Không viết script riêng cho một dự án.** Thứ cần cho dự án này gần như chắc chắn cần cho dự án sau → làm thành bộ phận hoặc tham số:
   - Bộ phận mới (đế kiểu khác, hộp, tay quay, giá treo…): thêm một mục vào `AS.PARTS` trong `js/parts.js` (đọc chú thích đầu file + một mục mẫu là đủ). Tự có mặt trong app, 3D, file cắt, STL, vật tư và lệnh `them`.
   - Motor mới: một dòng trong `AS.MOTORS`. Phần cứng khớp mới: một dòng trong `AS.HW` (`js/model.js`).
   - Cơ cấu mới hay dùng: một mẫu trong `js/templates.js`.
2. **Chọn đúng loại cơ cấu**
   - Phẳng (khâu, bánh răng, cam): mặc định.
   - Muốn mềm như sóng từ cơ cấu phẳng: `array` = nhân lát dọc trục (`array.n array.phase array.skin=Khớp1,Khớp2`), dùng được cho mọi mô hình phẳng có motor quay hết vòng. Kèm `ecc`, `them khoa khung bac de motor`.
   - Trục khuỷu nhiều khúc kéo chuỗi bản lề bằng thanh thép (cá đuối, chim, rồng): `moi stingray`, rồi sửa `rig.body.*`, `rig.chain.N.*` (`js/rig.js`).
   - Bản kit toàn gỗ, dễ sản xuất: `moi stingrayWood`, hoặc `rig.wood=true rig.d=6.7` cho dự án khuỷu có sẵn (chốt = nan có vai, ổ xoay = đĩa lồng vòng). Vị trí khuỷu `x` tự tính, `rig.nS` = số vòng chặn. Ưu tiên kiểu này cho mẫu mới.
   - Hình lên xuống tại chỗ (tuần lộc, sao, thú): `moi camBox`, rồi sửa `rig.items.N.*` (x, h nâng, phase, preset, fig, size, post), `rig.drive=tay|n20|…` (`js/cambox.js`). Hình riêng: nhập SVG trong app.
   - Loại cơ cấu không gian mới: thêm một mục vào `AS.RIG_KINDS` (sim, analyze, scene) như `js/cambox.js`.
3. **Va chạm**: `kt` báo chốt/trục đâm khâu, motor không có chỗ. "bị quét qua" → `ecc`, hoặc dời khâu. Đừng báo xong khi còn ⚠ mà không nói rõ.
   Trước khi giao file cắt: chạy `cham <da>` (soi hình thật từng miếng và lỗ thiếu trục, vài giây). Miếng nào có lỗ phải mang trục thì khai `need: [[x, y, bán kính]]`. Hình lệch một bên khi đối xứng trái/phải: `mirM` chỉ đúng với hình tự đối xứng qua x = 0. `kt` chỉ coi chi tiết là thanh nên bỏ sót bề dày ván.
4. **Cách làm**: mặc định toàn laser (`make=laser`), người dùng không muốn in 3D vì lâu. `make=in3d` chỉ khi họ yêu cầu. Nối chi tiết bằng tab, khấc, đoạn trục thẳng; KHÔNG dùng dây thép phải uốn. Mặt con vật để phẳng, không chồng lớp tạo khối trừ khi được yêu cầu. Độ khít chỉ có MỘT số `kerf` (người dùng yêu cầu, đừng thêm số thứ hai); hình trong code luôn là số đo thật. Bộ phận mới phải có bản laser (ván chồng lớp, `ctx.lz`).
   - Trục nan 3,7 mm + O-ring là TUỲ CHỌN (`js/shaft.js`; hộp cam `rig.shaft=nan rig.hold=oring`, phẳng `them <da> khoa hinh=nan giu=oring`). Chỉ bật khi người dùng yêu cầu. O-ring không giữ được miếng quay trơn, phải có vòng đệm lỗ chữ nhật.
   - Bộ phận là nan chịu lực thì khai `shaft: true` hoặc `grain: true` để xếp đúng thớ.
5. Art người dùng vẽ giữ nguyên, chỉ báo xung đột. Đơn vị mm, y hướng lên, góc dương ngược kim đồng hồ.
6. Ghi quyết định riêng của dự án (motor đã mua, độ hở đã đo…) vào `du_an/<da>/ghi_chu.md`, vài dòng; đọc file này trước khi làm tiếp.

Kích thước tuyệt đối mới thêm trong `js/rig.js` (hình vỏ, vây…) phải nhân `R.k` để đổi cỡ được.

Sửa code trong `js/` xong: `node --check`, `node studio.js kt` trên vài dự án, rồi gửi `{"tai":1}` tới `POST /api/lenh` để app tải lại.
