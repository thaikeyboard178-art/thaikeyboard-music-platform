# Fixture SFF nguyên bản

Hai fixture này dùng các sự kiện MIDI và luật CASM do THAIKEYBOARD tạo để kiểm chứng Style Import Lab. Dự án có quyền lưu, phát và phân phối hai fixture cùng mã kiểm thử. Cả hai dùng cùng dữ liệu âm nhạc ở 95 BPM, với `Ctab` cho SFF1 và `Ctb2` cho SFF2. Không sử dụng MIDI hay CASM trích từ FunkPopRock.

Các marker gồm `Verse`, `Chorus`, `Turn A`, `Turn B`. Các bè bass nguồn 2 và 11 đến cùng kênh 11 và dùng hai mặt nạ loại hợp âm loại trừ nhau. Hai bè guitar có cùng bank/program và vẫn là hai track riêng. Bè organ bật ở gốc C và G. Hai bè guitar giữ nốt E4 qua tick 1920 để kiểm tra retrigger và đổi cao độ trên voice đang giữ. Bass nguồn 2 có một nốt qua cùng mốc để kiểm tra ngắt voice khi mặt nạ loại hợp âm đổi. Một sự kiện CC74 ở `Chorus` dùng để kiểm tra cảnh báo automation. Các thiết lập CC7, CC10 và CC11 còn có sẵn trong dữ liệu nguồn.

```sh
python3 -B client/src/modules/arranger-studio/tools/make-sff-lab-fixtures.py
python3 -B client/src/modules/arranger-studio/tools/test_sff_lab_source.py
```
