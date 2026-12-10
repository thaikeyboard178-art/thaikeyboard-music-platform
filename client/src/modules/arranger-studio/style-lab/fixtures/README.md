# Fixture SFF nguyên bản

Hai fixture này dùng các sự kiện MIDI và luật CASM do THAIKEYBOARD tạo để kiểm chứng Style Import Lab. Dự án có quyền lưu, phát và phân phối hai fixture cùng mã kiểm thử. Cả hai dùng cùng dữ liệu âm nhạc ở 95 BPM, với `Ctab` cho SFF1 và `Ctb2` cho SFF2. Không sử dụng MIDI hay CASM trích từ FunkPopRock.

Các marker gồm `Verse`, `Chorus`, `Turn A`, `Turn B`. Các bè bass nguồn 2 và 11 đến cùng kênh 11 và dùng hai mặt nạ loại hợp âm loại trừ nhau. Hai bè guitar có cùng bank/program và vẫn là hai track riêng. Bè organ bật ở gốc C và G. Hai bè guitar giữ nốt E4 qua tick 1920 để kiểm tra retrigger và đổi cao độ trên voice đang giữ. Bass nguồn 2 có một nốt qua cùng mốc để kiểm tra ngắt voice khi mặt nạ loại hợp âm đổi. Một sự kiện CC74 ở `Chorus` dùng để kiểm tra cảnh báo automation. Các thiết lập CC7, CC10 và CC11 còn có sẵn trong dữ liệu nguồn.

```sh
python3 -B client/src/modules/arranger-studio/tools/make-sff-lab-fixtures.py
python3 -B client/src/modules/arranger-studio/tools/test_sff_lab_source.py
```

## Fixture Core Sound Library · Lantern Waltz

`lab-original-lantern-waltz.sty` chứa nhạc và thiết lập CASM do THAIKEYBOARD soạn riêng cho kiểm thử 03D. Dự án có quyền phân phối fixture kèm mã nguồn. Bản SFF2 này dùng 3/4, 112 BPM, hợp âm nguồn Fmaj7, 1920 PPQ và năm track. Các marker dành cho ánh xạ thủ công là `Lantern Walk` (Main A, 3 ô), `Lantern Rise` (Main B, 2 ô), `Little Turn` (Fill A, 1 ô) và `Final Turn` (Fill B, 1 ô).

Bè Cloud ở kênh 5 có Bank MSB/LSB/PC0 `53/77/88` chưa được định danh trong bảng voice. Fixture giữ các nốt và công cụ kiểm thử có thể chọn nhạc cụ có cao độ bằng tay. Main B có hai sự kiện phím trống 109 trên kênh 10 để kiểm tra lựa chọn sample đích hoặc bỏ riêng phím đó. Hai nốt này cùng toàn bộ dữ liệu gốc phải giữ được khi đổi cấu hình.

```sh
python3 -B client/src/modules/arranger-studio/tools/make-core-sound-lab-fixture.py
python3 -B client/src/modules/arranger-studio/tools/test_core_sound_lab_fixture.py
```

## Fixture Harbor Swing 6/8

`lab-original-harbor-swing-6-8.sty` do THAIKEYBOARD tạo cho MT-05V2.R02 để kiểm chứng khôi phục cấu hình Style trên nhịp ghép. SFF2 6/8, 96 BPM, 1920 PPQ, ba track (Keys, Bass, Drums) và bốn section `Harbor A` (2 ô), `Harbor B` (2 ô), `Harbor Dip`, `Harbor Tag`. Dự án có quyền lưu, phát và phân phối fixture. Lab tải bằng nút tải file và ô xác nhận quyền, không có nút fixture riêng.

```sh
python3 -B client/src/modules/arranger-studio/tools/make-compound-meter-fixture.py
python3 -B client/src/modules/arranger-studio/tools/test_compound_meter_fixture.py
node client/src/modules/arranger-studio/tools/check-config-restore.mjs /tmp/config-restore-qa
```
