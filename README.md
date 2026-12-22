# Automata Studio

App thiết kế cơ cấu chuyển động (automata).
- **Cách nên dùng:** bấm đúp `Mo Studio.cmd` (cần Node.js). Mỗi dự án là một thư mục trong `du_an/`, tự lưu, và Claude sửa thì bạn thấy ngay trong app, bạn sửa thì Claude thấy ngay.
- **Không cần cài gì:** mở `index.html` bằng Chrome/Edge. Khi đó dự án lưu trong trình duyệt, không đồng bộ.

## Thư mục dự án
| File | Là gì |
|---|---|
| `du_an/<tên>/du_an.json` | cơ cấu + tham số bộ phận, mỗi khớp/khâu một dòng |
| `du_an/<tên>/xuat/` | file cắt laser, STL (`in_3d/`), `vat_tu.md`: sinh lại bất cứ lúc nào |
| `du_an/<tên>/ghi_chu.md` | quyết định riêng của dự án |
| `du_an/<tên>/lich_su/` | 40 bản gần nhất để lùi lại |

## Bộ phận dùng lại
Bảng phải → **Bộ phận** (khi không chọn gì, hoặc ở 3D): Nhân nhiều lát (kèm da phủ), Trục lục giác/vuông, Khung đỡ, Gá motor, Bạc chêm, Đế. Dự án chỉ lưu tham số; hình dựng lại từ cơ cấu, nên dời khớp thì khung, đế, gá motor tự theo. Thêm loại mới: một mục trong `js/parts.js`.

## Kiểm tra lắp ráp
App xếp lớp ván có xét chốt và trục: chốt không được đâm qua khâu khác, trục đất và motor phải ló ra được ít nhất một phía. Không xếp được thì báo ở tab Kiểm tra, kèm nút **Dùng đĩa lệch tâm** khi cách đó giải quyết được. Chưa xét: đầu ốc nhô ra, thân motor chạm trục đất bên cạnh.

**Soi kỹ trước khi cắt:** `node studio.js cham <dự án>` kiểm tra từng miếng theo hình thật suốt vòng quay.

## Cắt laser hay in 3D
Cài đặt → **Chi tiết phụ làm bằng**. Mặc định cắt laser hết (trục khuỷu, bánh răng, đầu thanh, khớp nối, vỏ đều là ván ghép lớp); dự án cũ giữ nguyên in 3D cho tới khi bạn đổi.

## Độ khít: một con số
Cài đặt → **Vật liệu & máy cắt**: nhập **Bề dày tấm** đo thật, rồi **Độ khít**. Số này lo cho cả tab, rãnh và lỗ, đã gồm bù vết cắt (kerf): tăng là chặt hơn, giảm là lỏng hơn, mỗi lần 0,05.
Để biết số ban đầu: menu Xuất → **Tấm cắt thử**, cắm tab rời vào từng rãnh, rãnh nào ôm vừa tay thì số dưới rãnh là Độ khít.
Nhớ tắt bù kerf trong phần mềm máy cắt. **Dùng các số này cho mọi dự án mới** ghi vào `may_cat.json`.

## Xếp miếng trước khi xuất
Nút **Xuất → Xếp miếng và xuất SVG**.
- **Xếp tự động**: xếp theo hình thật, thử nhiều cách và giữ cách tốn ít ván nhất. Bấm lần nữa để dừng.
- Kéo miếng để dời, `R` xoay 90°, `Shift R` xoay 15°, mũi tên dời 1 mm. Thả đè lên miếng khác thì miếng tự dạt sang chỗ trống gần nhất.
- Các miếng cách nhau và cách lề tối thiểu 2 mm. Không xếp miếng nhỏ vào lòng lỗ của miếng lớn, vì lõi lỗ rơi ra trước khi cắt xong.
- Chọn **Chiều thớ ván** thì các nan trục luôn nằm dọc thớ.
- Chỗ xếp lưu trong dự án. Thêm miếng mới thì chỉ miếng đó được tìm chỗ.

## Đổi cỡ mô hình
Menu ☰ → **Đổi cỡ mô hình**: nhập tỉ lệ, bề ngang mong muốn, hoặc bấm **Tìm cỡ nhỏ nhất còn chạy được**.
Góc chuyển động giữ nguyên, còn ván, chốt, motor không co theo. Vì vậy app tính lại trục khuỷu, bánh răng, hộp và đổi bu lông nhỏ hơn khi cần, rồi quay thử cả vòng. Cỡ nào còn va chạm hoặc gỗ quanh lỗ quá mỏng thì không cho áp dụng.

## Thước đo
Nút thước ở góc trái dưới (phím `D`), dùng trong cả 2D và 3D. Bấm cạnh: chiều dài. Lỗ hoặc cung: Ø, bán kính. Mặt: dài × rộng, diện tích. Bấm thêm vật thứ hai: khoảng cách hoặc góc giữa hai vật (lỗ tính từ tâm).

## Trục nan và O-ring
Tuỳ chọn, không bật sẵn. Trục là một nan ván 3,7 mm; lỗ chữ nhật thì khoá, lỗ tròn thì quay trơn. Giữ bằng keo, hoặc O-ring 3 × 1 mm nằm trong khấc để tháo ra được.
- Hộp cam: ô **Trục**. Cơ cấu phẳng: bộ phận **Trục có khoá** → Nan ván.
- O-ring chui lọt lỗ quay trơn, nên app tự thêm vòng đệm gỗ ở vách.

## Trục khuỷu toàn gỗ
Mẫu **Cá đuối toàn gỗ**: chốt khuỷu là nan ván có vai, khớp xoay là đĩa tròn lồng trong vòng, móc cánh là nan vuông. Bật cho dự án khuỷu khác ở Nâng cao → **Trục khuỷu toàn gỗ**.

## Hộp cam lên xuống tại chỗ
Mẫu **Hộp cam**: mỗi cam một hình, chỉnh vị trí, độ nâng, lệch pha, kiểu nhịp; quay tay hoặc gắn motor. **Dùng SVG của tôi…** lấy đường kín lớn nhất làm viền cắt, các nét còn lại thành nét khắc.

## Lệnh cho Claude (hoặc terminal)
`node studio.js` in mọi lệnh. Hướng dẫn cho Claude: `.claude/skills/automata/SKILL.md`.

## Đúc kết từ dự án Elf thợ rèn và Santa Sleigh Kit

| Vấn đề khi dùng MotionGen | Automata Studio làm gì |
|---|---|
| Đơn vị px, phải tự đổi ra mm | Đơn vị **mm**, gõ số chính xác cho toạ độ và độ dài khâu |
| Không có số liệu phân tích | Góc lắc, **nhịp đi/về** (chậm lên, nhanh xuống), **góc truyền μ**, vận tốc điểm, cảnh báo kẹt điểm chết |
| Không kiểm tra phần cứng | Mỗi khớp chọn bu lông hoặc vòng bi (608/606/688…). App kiểm tra **khe hở giữa đai ốc và vòng bi** suốt cả vòng quay (lỗi "C đụng ty ren B") và **thành quanh lỗ** |
| Không gắn được art | Kéo-thả PNG/SVG, gắn vào khâu thì chuyển động cùng khâu. Art **giữ nguyên như vẽ**, app chỉ báo khi lỗ nằm ngoài hoặc sát mép art |
| Xuất "export parts" rồi phải tự xử lý | **Xuất SVG cắt laser** theo mm, lỗ = cỡ phần cứng + độ hở hiệu chỉnh, tự xếp vào khổ máy. Quy ước màu Santa kit hoặc Elf |
| Muốn dời chốt nhưng giữ chuyển động | **Chụp bản gốc**, sửa, so sánh. **Tối ưu** tự dời khớp để bám bản gốc (ưu tiên đoạn búa đập) với góc truyền và khe hở tối thiểu |
| Muốn dùng lại thiết kế MotionGen cũ | **Nhập MotionGen** (file "export parts"): mỗi miếng thành một khâu với đúng lỗ. Kéo khớp thả lên khớp khác để nối |
| Không có cam, bánh răng | **Bánh răng** răng thân khai 20° (ăn khớp hoặc dây đai, tự tính khoảng cách tâm, tự xoay pha cho răng cài nhau, chạy nhiều vòng khi tỉ số lẻ). **Cam** con lăn: vẽ bằng bảng độ nâng theo góc, có sẵn cam lệch tâm / ốc sên / nghỉ / 2 bướu / 3 bướu, cảnh báo góc áp lực và cắt lẹm. Cả hai xuất SVG cắt đúng biên dạng |
| Độ hở lỗ phụ thuộc máy và ván | **Tấm cắt thử** với các lỗ lệch từ −0.3 đến +0.4 mm. Đo xong nhập vào Cài đặt (giống `kitgen/calib.py`) |

## Cách dùng
- **Thanh công cụ** chỉ để tạo: Khâu, Bánh răng, Cam, Ảnh.
- **Bấm vào khớp**: thanh nổi cạnh khớp chọn *Tự do / Đất / Motor / Trượt*. Đây là chỗ duy nhất đổi loại khớp. Chọn Motor thì khớp tự thành đất, và motor cũ chuyển sang đây.
- **Bảng phải → Thiết kế**: số đo của vật đang chọn. Phần ít dùng nằm trong "Nâng cao".
- **Bảng phải → Kiểm tra**: kết quả, cảnh báo, biểu đồ, so sánh bản gốc, tối ưu.
- **☰**: mẫu, mở/lưu, nhập MotionGen, cài đặt. **Xuất**: SVG cắt, tấm cắt thử, video, CSV. **Con mắt** góc dưới trái: bật/tắt những gì hiện trên bản vẽ.
- Khi quay video, giữ cửa sổ app hiện trên màn hình (trình duyệt vẽ rất chậm khi bị che).

## 3D và dãy lát
- Nút **2D | 3D**: xem cơ cấu bằng ván dày thật. App tự xếp lớp để các khâu không đè nhau suốt vòng quay, và cho biết bề dày cần thiết.
- **Số lát + lệch pha**: nhân cơ cấu dọc trục motor, mỗi lát trễ một chút để tạo sóng (cá đuối, rắn, sâu, sóng biển). Phủ được "da" lên các khớp đã chọn; da chỉ để hình dung lớp vải, không tính lực căng.
- **Đĩa lệch tâm** (một loại phần cứng của khớp): thay chốt khuỷu để trục motor đi thẳng qua mọi lát. Trên mỗi đĩa có vạch khắc: khi lắp, xoay cho mọi vạch thẳng hàng là đúng góc lệch pha.
- File cắt gồm đủ mọi lát, đĩa lệch tâm, tấm dẫn trượt và hai khung đầu, có đánh số lát. Đế, khung, gá motor, khoá trục, bạc chêm: thêm từ Bộ phận.

## Mẫu có sẵn
4 khâu tay quay–con lắc · Búa gõ Elf (số thật, bản 1.5×) · Tay quay–con trượt · Hoeken (chân đi bộ) · Vỗ cánh 6 khâu Watt · Giảm tốc bánh răng 12:36 + tay quay · Búa gõ bằng cam ốc sên · Cam + con đội thẳng (nhấp nhô) · Hai con lắc lệch pha 180° · Chân Theo Jansen · Cá đuối bơi 3D (11 xương sườn lệch pha, da vải) · Cá đuối trục khuỷu (thân nhấp nhô, cánh 3 đoạn, cắt laser hết) · Hộp cam lên xuống tại chỗ.

## Bánh răng và cam
- **Bánh răng (B):** bấm chỗ trống để đặt bánh răng có khớp đất. Đang chọn một bánh răng mà bấm tiếp thì bánh mới tự ăn khớp với nó. Số răng, mô-đun, kiểu nối (ăn khớp / dây đai) sửa ở bảng Thiết kế; nút **Căn tâm** dời bánh về đúng khoảng cách tâm. Gắn chốt lên bánh răng (vẽ khâu từ một điểm trên bánh) để làm tay quay.
- **Cam (K):** bấm vào khâu có khớp đất (hoặc chỗ trống) để thành cam. Chọn một khớp, mục **Chạy theo cam** để biến nó thành tâm con lăn tì vào cam. Ngoài đời cần lò xo hoặc trọng lực giữ con lăn luôn chạm cam.
- Kéo bánh răng (cả bánh hoặc khớp tâm) lại gần bánh khác là tự **hút vào** đúng khoảng cách tâm và ăn khớp; kéo ra xa là **tách**, hai bánh quay độc lập. Giữ Alt khi kéo để tắt hút.
- Motor mặc định quay đều.

## Tầm quay (như MotionGen)
Bật/tắt ở nút con mắt → "Tầm quay".
- Tay quay quay hết vòng: vòng xanh nét đứt "⟳ 360°". Bị kẹt: vùng xanh là phần quay được, cung đỏ là phần không tới được, vạch đỏ là điểm chết.
- Mỗi khâu quay quanh khớp đất: hình quạt cho thấy góc lắc thực tế.
- Chọn một khâu hoặc khớp đất: cung cam cho biết **nếu gắn motor ở đây** thì quay hết vòng hay chỉ lắc được bao nhiêu độ.
- Chọn một khớp nối 2 khâu động: hình quạt xanh dương là góc xoay tương đối tại khớp đó.

## Cấu trúc code
- `js/model.js`: dữ liệu, bảng phần cứng, tiện ích
- `js/solver.js`: bộ giải tổng quát (mỗi khâu là vật rắn, Levenberg–Marquardt, đi liên tục để không nhảy nhánh) và phân tích
- `js/render.js`: canvas 2D
- `js/solid.js`: khối đặc, STL · `js/layers.js`: xếp lớp + va chạm · `js/parts.js`: thư viện bộ phận · `js/rig.js`: cơ cấu không gian trục khuỷu · `js/cambox.js`: hộp cam
- `js/scale.js`: đổi cỡ · `js/scaleui.js`: hộp thoại đổi cỡ
- `js/nest.js`: xếp miếng · `js/nestui.js`: màn hình xếp · `js/measure.js`: thước · `js/shaft.js`: trục nan, O-ring, lỗ motor
- `js/live.js` + `studio.js`: đồng bộ trực tiếp, máy chủ, lệnh
- `js/view3d.js`: WebGL, tự xếp lớp, dãy lát, da, tấm dẫn trượt
- `js/ui.js`: menu, thanh nổi, thư viện mẫu, đổi 2D/3D
- `js/panels.js`: bảng bên phải
- `js/app.js`: chuột, phím, phát lại
- `js/io.js`: lưu/mở, SVG cắt, tấm cắt thử, MotionGen, CSV
- `js/optimize.js`: Nelder–Mead
- `js/templates.js`: mẫu

Dự án được lưu thành file `.automata.json` (có kèm ảnh). Trình duyệt tự lưu bản đang làm vào bộ nhớ của nó.
