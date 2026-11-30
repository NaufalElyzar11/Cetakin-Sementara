(function (root, factory) {
  const data = factory();
  if (typeof module === 'object' && module.exports) module.exports = data;
  else root.CetakinGuides = data;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // IDs follow products-template.xlsx. Article content is editorial, not inventory data.
  const source = (label, url, note = '') => ({ label, url, note });
  const arduino = source('Referensi bahasa Arduino', 'https://docs.arduino.cc/language-reference/', 'Referensi fungsi dalam contoh kode.');
  const analogCode = `const byte SENSOR_PIN = A0;

void setup() {
  Serial.begin(9600);
}

void loop() {
  long total = 0;
  for (byte i = 0; i < 10; i++) {
    total += analogRead(SENSOR_PIN);
    delay(5);
  }
  Serial.print("Nilai ADC: ");
  Serial.println(total / 10);
  delay(300);
}`;
  const digitalCode = `const byte SENSOR_PIN = 2;

void setup() {
  Serial.begin(9600);
  pinMode(SENSOR_PIN, INPUT);
}

void loop() {
  Serial.print("Status OUT: ");
  Serial.println(digitalRead(SENSOR_PIN));
  delay(200);
}`;
  const baseParts = ['Arduino Uno / Uno R3 compatible', 'Kabel USB data', 'Kabel jumper sesuai konektor modul', 'Arduino IDE di komputer'];
  const analogPins = [['VCC / +', 'Uno 5V', 'Hanya untuk modul yang mendukung catu 5 V.', 'power'], ['GND / −', 'Uno GND', 'Ground bersama.', 'ground'], ['AO / AOUT', 'Uno A0', 'Output analog; jangan tertukar dengan DO.', 'signal']];
  const digitalPins = [['VCC / +', 'Uno 5V', 'Pastikan modul mendukung catu 5 V.', 'power'], ['GND / −', 'Uno GND', 'Ground bersama.', 'ground'], ['OUT / DO', 'Uno D2', 'Baca status 0 atau 1.', 'signal']];
  function sensor(o) { return { group: 'Sensor', kind: 'sensor', board: 'Arduino Uno', level: 'Dasar', minutes: 15, parts: baseParts, library: 'Tidak perlu library tambahan.', code: analogCode, codeNotes: ['Serial Monitor: 9600 baud.', 'Nilai ADC Uno berada pada rentang 0–1023. Angka ini belum memiliki satuan fisik.', 'Sepuluh sampel dirata-ratakan untuk mengurangi perubahan kecil pada pembacaan.'], pins: analogPins, sources: [arduino], ...o }; }
  const guides = [
    sensor({ id: 'hc-sr04', products: ['01-044'], title: 'HC-SR04', subtitle: 'Mengukur jarak dengan gelombang ultrasonik.', kind: 'ultrasonic', minutes: 20, tags: ['jarak', 'ultrasonik', 'obstacle'], specs: [['Catu modul', '5 V'], ['Antarmuka', 'Trig + Echo'], ['Hasil uji', 'Jarak dalam cm']], intro: 'HC-SR04 mengirim pulsa suara, lalu menunggu pantulannya kembali. Dari waktu tempuh itu, Arduino menghitung jarak ke benda di depan sensor. Mulai dengan benda datar seperti buku; kain atau permukaan miring lebih sulit memantulkan suara kembali ke sensor.', caution: 'Echo menghasilkan sinyal 5 V. Contoh ini untuk Uno 5 V. Jika memakai ESP32, turunkan tegangan Echo dengan pembagi tegangan atau level shifter; jangan hubungkan langsung ke GPIO.', parts: [...baseParts, 'Breadboard', 'Buku atau benda datar untuk pengujian'], pins: [['VCC', 'Uno 5V', 'Catu untuk sensor.', 'power'], ['GND', 'Uno GND', 'Ground bersama.', 'ground'], ['TRIG', 'Uno D9', 'Pulsa pemicu dari Arduino.', 'signal'], ['ECHO', 'Uno D10', 'Pulsa balikan ke Arduino.', 'signal']], steps: ['Cabut USB sebelum memasang kabel. Baca label VCC, Trig, Echo, dan GND pada modul; posisi fisiknya jangan ditebak dari gambar.', 'Hubungkan empat pin sesuai diagram. Hadapkan kedua transduser ke ruang yang tidak terhalang.', 'Upload kode, lalu buka Serial Monitor pada 9600 baud.', 'Letakkan buku sekitar 10–30 cm dari sensor. Geser perlahan dan bandingkan hasil dengan penggaris. Beri jeda antar-pengukuran agar gema sebelumnya tidak ikut terbaca.'], expected: 'Angka cm naik saat benda dijauhkan. Pesan “Tidak ada pantulan” berarti sensor tidak menerima pulsa dalam batas waktu, bukan berarti jaraknya nol.', code: `const byte TRIG_PIN = 9;
const byte ECHO_PIN = 10;

void setup() {
  Serial.begin(9600);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  digitalWrite(TRIG_PIN, LOW);
}

void loop() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  unsigned long waktu = pulseIn(ECHO_PIN, HIGH, 30000UL);
  if (waktu == 0) {
    Serial.println("Tidak ada pantulan");
  } else {
    float jarakCm = waktu * 0.0343f / 2.0f;
    Serial.print(jarakCm, 1);
    Serial.println(" cm");
  }
  delay(100);
}`, codeNotes: ['Trig dibuat HIGH selama 10 mikrodetik.', 'pulseIn diberi timeout 30 ms supaya program tidak menunggu tanpa batas.', '0,0343 cm/µs adalah pendekatan kecepatan suara di udara sekitar suhu ruang. Dibagi dua karena suara pergi dan kembali.'], tips: [['Selalu tidak ada pantulan', 'Periksa kabel Trig/Echo, ground, dan arah sensor. Coba buku pada jarak sekitar 20 cm.'], ['Angka meloncat', 'Jauhkan dari kain, sudut miring, dan tepi benda. Pastikan catu stabil.'], ['Hasil sedikit berbeda dari penggaris', 'Suhu udara, bentuk target, dan posisi pengukuran memengaruhi hasil. Sensor ini bukan alat ukur presisi.']], next: 'Setelah hasil stabil, gunakan batas jarak untuk memicu tindakan. Tambahkan beberapa sampel berturut-turut sebelum mengubah status agar keluaran tidak berkedip di dekat batas.', sources: [source('Panduan HC-SR04 - Adafruit', 'https://learn.adafruit.com/distance-measurement-ultrasound-hcsr04?view=all'), arduino] }),
    sensor({ id: 'sensor-hujan', products: ['01-002'], title: 'Sensor hujan', subtitle: 'Membaca perubahan saat pelat terkena air.', tags: ['air', 'hujan', 'raindrop'], specs: [['Contoh catu', '5 V, cek modul'], ['Keluaran', 'AO / DO, sesuai varian'], ['Hasil uji', 'Perubahan ADC']], intro: 'Modul ini memakai pelat berjalur konduktif untuk mendeteksi air. Saat permukaan basah, hubungan listrik antarjalur berubah. Hasilnya cocok untuk membedakan kondisi kering dan basah; bukan untuk menghitung curah hujan dalam milimeter.', caution: 'Yang boleh terkena air hanya pelat pendeteksi. Board pembanding, konektor, dan Arduino harus tetap kering. Contoh memakai varian yang memiliki AO dan mendukung 5 V; jika modul hanya punya DO, gunakan pembacaan digital.', parts: [...baseParts, 'Pelat sensor dan board pembanding pasangannya', 'Pipet atau beberapa tetes air'], steps: ['Sambungkan pelat ke board pembanding dengan kabel pasangannya. Pastikan USB belum terpasang.', 'Hubungkan VCC, GND, dan AO sesuai diagram. DO tidak dipakai pada uji ini.', 'Upload kode dan catat angka ketika pelat kering.', 'Teteskan sedikit air pada pelat. Bandingkan angka sebelum dan sesudah basah, lalu lap dan keringkan setelah pengujian.'], expected: 'Pembacaan berubah saat air menyentuh jalur sensor. Arah perubahan dapat berbeda antar-modul, jadi catat hasil kering/basah milik modul sendiri.', tips: [['Angka tidak berubah', 'Pastikan kabel pelat terpasang dan kabel pembacaan berasal dari AO, bukan DO.'], ['DO selalu aktif', 'Atur trimpot sambil membandingkan pelat kering dan basah. Trimpot biasanya mengatur ambang DO, bukan memperbaiki nilai AO.'], ['Pelat makin sulit membaca', 'Bersihkan sisa mineral dan keringkan. Jalur terbuka dapat mengalami korosi; hindari membiarkannya terus basah dan bertegangan.']], next: 'Buat ambang dari data kering dan basah, lalu tambahkan jeda beberapa detik sebelum menyatakan “hujan”. Percikan tunggal tidak selalu berarti hujan sedang berlangsung.', sources: [source('Prinsip sensor air konduktif - Seeed Studio', 'https://wiki.seeedstudio.com/Grove-Water_Sensor/', 'Referensi prinsip deteksi air, bukan pinout persis modul raindrop pada katalog.'), arduino] }),
    sensor({ id: 'sensor-halangan-ir', products: ['01-003'], title: 'Sensor halangan IR', subtitle: 'Mendeteksi benda dari pantulan inframerah.', tags: ['infrared', 'halangan', 'obstacle'], specs: [['Contoh catu', '5 V, cek modul'], ['Antarmuka', 'Digital OUT'], ['Hasil uji', 'Status 0 / 1']], intro: 'Pemancar inframerah menyinari area di depan modul. Jika ada pantulan yang cukup kuat, keluaran digital berubah. Sensor ini berguna untuk mendeteksi keberadaan benda di dekatnya, tetapi tidak memberi jarak dalam sentimeter.', caution: 'Warna gelap, permukaan mengilap, dan cahaya matahari dapat mengubah respons. Cocokkan pin dengan label modul, lalu cek apakah OUT aktif saat LOW atau HIGH.', code: digitalCode, pins: digitalPins, codeNotes: ['Serial Monitor: 9600 baud.', 'Kode sengaja menampilkan 0/1 agar polaritas modul dapat diperiksa dahulu.', 'Setelah uji, tentukan status terdeteksi sesuai hasil yang benar-benar diamati.'], steps: ['Cabut USB dan hubungkan VCC, GND, serta OUT ke D2.', 'Upload kode dan buka Serial Monitor pada 9600 baud.', 'Dekatkan kartu putih, lalu jauhkan. Catat status saat tidak ada benda dan saat benda terdeteksi.', 'Putar trimpot sedikit demi sedikit sampai perubahan cukup konsisten pada jarak kerja yang dibutuhkan. Ulangi dengan benda yang akan dipakai dalam proyek.'], expected: 'Status berubah antara 0 dan 1 ketika benda masuk atau keluar dari area deteksi. Banyak modul aktif LOW, tetapi hasil uji modul sendiri yang menjadi acuan.', tips: [['Selalu mendeteksi', 'Kurangi sensitivitas dan jauhkan dari permukaan yang terlalu dekat. Periksa di ruangan tanpa cahaya matahari langsung.'], ['Benda hitam sulit terdeteksi', 'Permukaan gelap memantulkan lebih sedikit inframerah. Perpendek jarak atau pilih sensor yang sesuai dengan target.'], ['Status terbalik', 'Ini bisa normal. Sesuaikan kondisi program setelah mengetahui polaritas OUT.']], next: 'Gunakan beberapa pembacaan berturut-turut sebelum menjalankan motor. Sensor halangan sederhana sebaiknya tidak menjadi satu-satunya cara menghentikan robot.', sources: [source('Sensor pantulan IR - Waveshare', 'https://files.waveshare.com/upload/f/f7/Infrared-Reflective-Sensor-UserManual.pdf', 'Referensi prinsip pantulan; tegangan dan polaritas modul katalog tetap perlu dicocokkan.'), arduino] }),
    sensor({ id: 'kelembapan-tanah', products: ['01-015'], title: 'Sensor kelembapan tanah kapasitif', subtitle: 'Kalibrasi pembacaan sebelum mengatur penyiraman.', tags: ['tanah', 'moisture', 'kapasitif', 'hygrometer'], specs: [['Contoh catu', '5 V, cek V2.0'], ['Antarmuka', 'Analog AOUT'], ['Hasil uji', 'ADC kering / basah']], intro: 'Sensor kapasitif membaca perubahan sifat listrik di sekitar probe. Jalur sensornya tidak perlu terbuka seperti sensor resistif, tetapi board dan konektornya tetap bukan bagian yang boleh terendam. Jenis tanah, kedalaman probe, dan posisi pemasangan memengaruhi pembacaan.', caution: 'Label V2.0 tidak menjamin semua clone memiliki rangkaian yang sama. Pastikan modul mendukung 5 V. Untuk ESP32, ukur output dan pastikan tidak melebihi batas input board.', pins: [['VCC / +', 'Uno 5V', 'Cocokkan dengan rating modul.', 'power'], ['GND / −', 'Uno GND', 'Ground bersama.', 'ground'], ['AOUT / S', 'Uno A0', 'Output analog.', 'signal']], parts: [...baseParts, 'Sampel tanah kering dan tanah lembap'], steps: ['Hubungkan tiga pin sesuai label dengan USB masih dicabut.', 'Upload kode. Masukkan probe ke tanah kering pada kedalaman yang akan dipakai, lalu catat angka stabilnya.', 'Ulangi pada tanah lembap setelah air berlebih mengalir keluar. Kedalaman dan kepadatan tanah sebaiknya sama.', 'Gunakan kedua hasil itu untuk menentukan batas penyiraman. Jangan mengambil angka kalibrasi orang lain sebagai batas universal.'], expected: 'Angka pada tanah kering dan lembap berbeda. Contoh hanya membaca ADC; belum menampilkan persentase kadar air.', tips: [['Nilai terus berubah', 'Pastikan probe tidak bergerak dan konektor tidak basah. Tunggu air menyebar merata dalam tanah.'], ['Selalu nol atau mendekati 1023', 'Periksa AOUT, catu, dan ground. Ukur tegangan output bila multimeter tersedia.'], ['Persentase terasa tidak masuk akal', 'Pemetaan ADC menjadi 0–100% hanya skala relatif dari dua titik kalibrasi, bukan kadar air volumetrik.']], next: 'Untuk pompa, gunakan dua ambang: mulai menyiram saat lebih kering dan berhenti saat cukup lembap. Beri waktu resapan sebelum membaca ulang.', sources: [source('Kalibrasi sensor kapasitif - DFRobot', 'https://wiki.dfrobot.com/sen0193', 'Referensi metode kalibrasi. SEN0193 bukan jaminan spesifikasi seluruh modul V2.0.'), arduino] }),
    sensor({ id: 'bfd-1000', products: ['01-016'], title: 'BFD-1000 line follower', subtitle: 'Membaca lima kanal sebelum menggerakkan robot.', tags: ['line follower', 'garis', 'tracing', '5 channel'], minutes: 25, specs: [['Kanal yang diuji', '5 kanal garis'], ['Antarmuka', 'Digital'], ['Hasil uji', 'Pola 0 / 1']], intro: 'Lima sensor pantulan membantu robot mengetahui posisi garis terhadap pusat rangkaian sensor. Uji seluruh kanal terlebih dahulu tanpa menyalakan motor. Dengan begitu, kesalahan arah sensor tidak tertukar dengan kesalahan kendali robot.', caution: 'Ada variasi konektor dan label BFD-1000. Pastikan tegangan catu dari dokumentasi unit dan identifikasi lima output garis pada PCB. Diagram memakai penamaan logis S1–S5, bukan nomor urut konektor. Pin tambahan obstacle atau touch tidak dipakai.', parts: [...baseParts, 'Kertas putih dan isolasi hitam', 'Dokumentasi pinout unit BFD-1000'], pins: [['VCC', 'Uno 5V (jika sesuai)', 'Hubungkan hanya setelah rating 5 V dipastikan.', 'power'], ['GND', 'Uno GND', 'Ground bersama.', 'ground'], ...[1,2,3,4,5].map((n) => [`S${n} / kanal ${n}`, `Uno D${n+1}`, 'Cocokkan label output garis di unit.', 'signal'])], steps: ['Identifikasi VCC, GND, dan lima output garis. Jika label atau catu belum jelas, jangan menebak; periksa dokumentasi atau tanyakan penjual.', 'Hubungkan kanal ke D2–D6 sesuai diagram dengan USB masih dicabut. Tempatkan sensor menghadap permukaan lintasan.', 'Upload kode. Geser isolasi hitam di bawah setiap kanal satu per satu.', 'Catat pola hitam dan putih, serta urutan kanal dari kiri ke kanan dilihat dari arah depan robot. Sesuaikan jarak ke lantai sampai setiap kanal berubah dengan konsisten.'], code: `const byte kanal[] = {2, 3, 4, 5, 6};

void setup() {
  Serial.begin(9600);
  for (byte i = 0; i < 5; i++) pinMode(kanal[i], INPUT);
}

void loop() {
  for (byte i = 0; i < 5; i++) {
    Serial.print(digitalRead(kanal[i]));
    Serial.print(i == 4 ? '\n' : ' ');
  }
  delay(150);
}`, codeNotes: ['Serial Monitor: 9600 baud.', 'Urutan keluaran mengikuti D2 hingga D6, bukan otomatis urutan kiri ke kanan.', 'Kode belum mengasumsikan hitam = 0; tentukan setelah pengujian.'], expected: 'Kanal di atas isolasi hitam mempunyai status berbeda dari kanal di atas kertas putih. Saat garis digeser, posisi status berbeda ikut berpindah.', tips: [['Semua kanal sama', 'Periksa tinggi sensor, kontras lintasan, catu, dan pemetaan konektor.'], ['Robot nanti belok ke sisi yang salah', 'Urutan kiri dan kanan mungkin terbalik. Uji lagi dari orientasi depan robot.'], ['Satu kanal tidak merespons', 'Tukar kabel input Arduino untuk membedakan masalah kabel dari kanal sensor.']], next: 'Setelah pola terbaca, beri bobot posisi pada kanal kiri hingga kanan. Mulai dengan kecepatan motor rendah, lalu tentukan perilaku khusus saat semua kanal kehilangan garis.', sources: [arduino], sourceNote: 'Dokumentasi produsen untuk unit persis pada katalog belum tersedia. Panduan ini merupakan prosedur uji output digital, dengan catu dan pinout yang harus dicocokkan pada unit sebelum dirangkai.' }),
    ...[['dht11','01-021','DHT11'], ['dht22','01-042','DHT22']].map(([id, sku, title]) => sensor({ id, products: [sku], title, subtitle: 'Membaca suhu dan kelembapan udara.', tags: ['suhu', 'kelembapan', 'temperature', 'humidity'], minutes: 20, specs: [['Contoh catu', '5 V pada modul'], ['Antarmuka', 'Digital DATA'], ['Jeda pembacaan', '2 detik']], intro: title === 'DHT11' ? 'DHT11 cukup untuk percobaan pemantauan suhu dan kelembapan ruangan. Letakkan di tempat dengan aliran udara, jauh dari panas regulator atau cahaya matahari langsung. Jangan menganggap pembacaan satu sensor sebagai nilai presisi seluruh ruangan.' : 'DHT22 membaca suhu dan kelembapan udara dengan resolusi yang lebih halus daripada DHT11. Pembacaannya tetap perlu diberi jeda, dan sensor perlu waktu untuk mengikuti kondisi lingkungan yang berubah. Cocok untuk memantau ruangan atau kotak proyek yang memiliki ventilasi.', caution: 'Contoh memakai modul berlabel VCC/DATA/GND, bukan sensor telanjang empat kaki. Bila modul tidak memiliki resistor pull-up, pasang 10 kΩ antara DATA dan VCC. Urutan pin modul dapat berbeda.', library: 'Di Library Manager, pasang “DHT sensor library” oleh Adafruit beserta “Adafruit Unified Sensor”.', pins: [['VCC / +', 'Uno 5V', 'Untuk modul yang mendukung 5 V.', 'power'], ['GND / −', 'Uno GND', 'Ground bersama.', 'ground'], ['DATA / OUT', 'Uno D2', 'Pull-up 10 kΩ ke VCC jika belum ada di modul.', 'signal']], steps: ['Cabut USB. Baca label pin dan hubungkan modul sesuai diagram; cek keberadaan pull-up DATA.', 'Pasang kedua library melalui Library Manager Arduino IDE.', `Upload kode dengan tipe ${title}. Buka Serial Monitor pada 9600 baud.`, 'Biarkan sensor menyesuaikan suhu ruangan. Bandingkan pembacaan setelah beberapa menit dan hindari menyentuh sensor ketika mengambil data.'], code: `#include <DHT.h>

const byte DHT_PIN = 2;
DHT dht(DHT_PIN, ${title});

void setup() {
  Serial.begin(9600);
  dht.begin();
}

void loop() {
  delay(2000);
  float suhu = dht.readTemperature();
  float kelembapan = dht.readHumidity();
  if (isnan(suhu) || isnan(kelembapan)) {
    Serial.println("Pembacaan gagal. Periksa kabel dan tipe DHT.");
    return;
  }
  Serial.print(suhu, 1);
  Serial.print(" C | ");
  Serial.print(kelembapan, 1);
  Serial.println(" %RH");
}`, codeNotes: ['Serial Monitor: 9600 baud.', `Objek dht menggunakan ${title}; tipe harus sesuai sensor fisik.`, 'isnan mencegah hasil pembacaan gagal ditampilkan sebagai angka yang sah.'], expected: 'Serial Monitor menampilkan suhu dalam °C dan kelembapan relatif dalam %RH setiap dua detik. Perubahan kecil antarsampel wajar.', tips: [['Pembacaan gagal berulang', 'Periksa DATA, ground, pull-up, dan tipe DHT dalam kode. Coba kabel pendek.'], ['Suhu lebih tinggi dari ruangan', 'Jauhkan sensor dari regulator, prosesor, dan kotak tertutup yang panas.'], ['Library tidak ditemukan', 'Pasang library Adafruit melalui Library Manager, termasuk dependency yang diminta.']], next: 'Simpan rata-rata beberapa pembacaan untuk tampilan. Jika dipakai mengendalikan kipas, pisahkan batas nyala dan mati supaya kipas tidak berubah status terlalu sering.', sources: [source('DHT dengan Arduino - Adafruit', 'https://learn.adafruit.com/dht/using-a-dhtxx-sensor-with-arduino'), arduino] })),
    sensor({ id: 'sensor-cahaya-ldr', products: ['01-022'], title: 'Modul sensor cahaya LDR', subtitle: 'Membedakan terang dan gelap dari data sendiri.', tags: ['cahaya', 'ldr', 'photoresistor'], specs: [['Contoh catu', '5 V, cek modul'], ['Antarmuka', 'AO jika tersedia'], ['Hasil uji', 'ADC terang / gelap']], intro: 'Resistansi LDR berubah ketika cahaya yang diterimanya berubah. Modul menerjemahkannya menjadi sinyal listrik. Gunakan pembacaan ini untuk membandingkan kondisi terang dan gelap, bukan untuk langsung menampilkan nilai lux.', caution: 'Beberapa modul LDR hanya memiliki DO. Kode dan diagram di sini memakai varian dengan AO. Jika hanya ada DO, baca dengan digitalRead dan atur ambangnya lewat trimpot seperti pada guide sensor halangan IR.', steps: ['Pastikan modul mempunyai AO dan mendukung 5 V. Dengan USB dicabut, sambungkan VCC, GND, dan AO.', 'Upload kode dan buka Serial Monitor 9600 baud.', 'Catat pembacaan di tempat terang. Tutup LDR dengan tangan tanpa menyentuh sambungan, lalu catat pembacaan gelap.', 'Pilih batas di antara dua kondisi tersebut. Ulangi uji pada lokasi pemasangan, karena pencahayaan meja percobaan bisa berbeda.'], expected: 'Angka ADC berubah saat LDR ditutup. Arah perubahan bergantung pada rangkaian pembagi tegangan di modul.', tips: [['Angka hanya 0 atau 1023', 'Pastikan input membaca AO. DO hanya menghasilkan dua status.'], ['Lampu proyek berkedip dekat ambang', 'Gunakan dua ambang berbeda untuk nyala dan mati, serta ratakan beberapa sampel.'], ['Nilai berubah setelah dipasang', 'Posisi, bayangan casing, dan arah cahaya memengaruhi sensor. Kalibrasi kembali setelah pemasangan.']], next: 'Tempatkan LDR agar tidak menerima cahaya dari lampu yang dikendalikannya. Jika lampu menyinari sensor, sistem dapat terus bergantian menyala dan mati.', sources: [source('Prinsip LDR - Seeed Studio', 'https://wiki.seeedstudio.com/Grove-Light_Sensor/', 'Referensi prinsip. Arah perubahan dan pinout modul katalog bisa berbeda.'), arduino] }),
    sensor({ id: 'mq-2', products: ['01-033'], title: 'MQ-2 gas & asap', subtitle: 'Membaca respons sensor tanpa mengarang nilai ppm.', tags: ['gas', 'asap', 'mq2', 'lpg'], minutes: 25, specs: [['Pemanas', '5 V'], ['Antarmuka', 'Analog AO'], ['Hasil uji', 'ADC relatif']], intro: 'MQ-2 mempunyai elemen pemanas dan bahan semikonduktor yang bereaksi terhadap beberapa gas serta asap. Pembacaannya dipengaruhi suhu, kelembapan, pemanasan, dan kondisi lingkungan. Angka ADC saja belum bisa disebut konsentrasi gas dalam ppm.', caution: 'Ini panduan eksperimen, bukan pengganti alarm gas tersertifikasi. Jangan membuka sumber gas atau menyalakan api untuk pengujian. Pemanas dapat menjadi panas; gunakan catu 5 V yang memadai, bukan pin GPIO.', parts: [...baseParts, 'Catu 5 V teratur dengan kapasitas arus memadai untuk pemanas'], pins: [['VCC', 'Catu +5V', 'Pemanas membutuhkan arus; jangan dari GPIO.', 'power'], ['GND', 'Catu GND + Uno GND', 'Satukan ground catu dan board.', 'ground'], ['AO', 'Uno A0', 'Output analog untuk uji ini.', 'signal']], steps: ['Hubungkan AO dan ground bersama dengan semua sumber daya mati. Pastikan catu modul 5 V teratur.', 'Nyalakan modul di tempat berventilasi dan jauh dari bahan mudah terbakar. Jangan menyentuh elemen pemanas.', 'Untuk sensor baru, ikuti proses conditioning produsen. Manual Winsen menyebut setidaknya 48 jam pada kondisi uji standar; ini bukan berarti pembacaan sudah terkalibrasi setelah beberapa menit.', 'Upload kode dan amati baseline di udara bersih setelah stabil. Untuk uji awal, cukup memastikan pembacaan masuk akal dan tidak macet di batas ADC.'], expected: 'Pembacaan awal bisa bergerak selama pemanasan. Kode menampilkan ADC relatif, tanpa label ppm atau klaim kadar gas aman.', tips: [['Baseline terus berubah', 'Periksa kestabilan catu, waktu conditioning, dan perubahan lingkungan. Jangan langsung menetapkan ambang alarm dari satu sampel.'], ['Modul terasa panas', 'Pemanas memang bekerja. Matikan jika kabel, konektor, atau board lain ikut panas, atau jika catu tidak sesuai.'], ['Ingin angka ppm', 'Diperlukan informasi beban, kalibrasi R0, gas acuan, dan kurva sensor yang sesuai. Rumus map ADC ke ppm tidak cukup.']], next: 'Pisahkan proyek edukasi dari sistem keselamatan. Untuk pemantauan, simpan baseline dan perubahan relatif; jangan menyatakan udara aman hanya karena pembacaan rendah.', sources: [source('MQ-2 manual - Winsen', 'https://www.winsen-sensor.com/d/files/newpdf/mq-2-%28ver1_6%29---manual.pdf'), arduino] }),
    sensor({ id: 'hc-sr501', products: ['01-034'], title: 'HC-SR501 PIR', subtitle: 'Mendeteksi perubahan gerak di depan sensor.', tags: ['pir', 'gerak', 'motion'], specs: [['Contoh catu', '5 V pada modul'], ['Antarmuka', 'Digital OUT'], ['Stabilisasi awal', 'Sekitar 30–60 detik']], intro: 'PIR membaca perubahan inframerah yang melewati area deteksinya. Gerakan orang di depan sensor biasanya memicu keluaran, tetapi orang yang diam tidak selalu terus terdeteksi. Gunakan untuk pemicu gerak, bukan untuk menghitung orang atau memastikan ruangan kosong.', caution: 'Periksa label VCC/OUT/GND pada PCB, bukan posisi pin dari tampak depan. Setelah diberi daya, biarkan sensor stabil dahulu. Trimpot waktu dan sensitivitas serta jumper retrigger dapat berbeda antar-unit.', code: digitalCode, pins: digitalPins, codeNotes: ['Serial Monitor: 9600 baud.', 'Umumnya HIGH menandakan gerak pada HC-SR501.', 'Lama status HIGH dipengaruhi trimpot waktu dan mode retrigger, bukan hanya delay pada kode.'], steps: ['Cabut USB dan sambungkan VCC, GND, serta OUT ke D2 berdasarkan label board.', 'Upload kode. Nyalakan, lalu tunggu sekitar 30–60 detik tanpa bergerak di depan sensor.', 'Berjalan melintas dari samping di depan lensa. Amati perubahan status.', 'Atur waktu tahan dan sensitivitas sedikit demi sedikit. Pada mode retrigger, gerakan baru dapat memperpanjang status HIGH.'], expected: 'OUT naik menjadi 1 saat gerakan terdeteksi, kemudian kembali 0 setelah waktu tahan berakhir dan tidak ada pemicu baru.', tips: [['Langsung aktif saat dinyalakan', 'Tunggu stabilisasi awal sebelum menilai hasil.'], ['Tidak cepat kembali ke 0', 'Periksa trimpot waktu, mode retrigger, serta gerakan lain di area deteksi.'], ['Sering terpicu tanpa orang', 'Jauhkan dari aliran udara panas, sinar matahari langsung, dan sumber panas yang bergerak.']], next: 'Gunakan millis untuk waktu nyala lampu jika proyek perlu tetap membaca input lain. Jangan mengandalkan PIR sebagai bukti bahwa tidak ada orang ketika seseorang diam.', sources: [source('Panduan PIR - Adafruit', 'https://learn.adafruit.com/pir-passive-infrared-proximity-motion-sensor?view=all'), arduino] }),
    sensor({ id: 'sensor-api', products: ['01-043'], title: 'Sensor api inframerah', subtitle: 'Menguji respons cahaya inframerah dengan aman.', tags: ['flame', 'api', 'infrared'], specs: [['Contoh catu', '5 V, cek modul'], ['Antarmuka', 'AO / DO, sesuai varian'], ['Hasil uji', 'Respons relatif']], intro: 'Modul flame merespons cahaya pada rentang inframerah tertentu. Nyala api dapat menjadi sumber cahaya tersebut, tetapi matahari dan sumber inframerah lain juga bisa memengaruhinya. Modul tidak mengenali semua kebakaran dan tidak membaca suhu.', caution: 'Jangan menyalakan api untuk mengikuti guide ini. Gunakan sumber IR seperti remote TV untuk percobaan awal; responsnya tergantung filter modul dan sinyal remote. Modul ini bukan pengganti detektor kebakaran tersertifikasi.', steps: ['Pastikan unit memiliki AO dan mendukung 5 V. Sambungkan VCC, GND, dan AO dengan USB dicabut.', 'Upload kode dan catat baseline pada pencahayaan ruangan.', 'Arahkan remote IR ke sensor dari jarak dekat dan tekan tombol. Amati apakah pembacaan berubah; tidak semua pasangan remote dan modul akan memberi respons jelas.', 'Bandingkan juga dengan cahaya matahari yang masuk ke ruangan tanpa menghadapkan sensor ke panas. Catat pengaruh pencahayaan sebelum menentukan ambang.'], expected: 'ADC bisa berubah saat sensor menerima inframerah. Perubahan itu menunjukkan respons optik, bukan konfirmasi keberadaan api.', tips: [['Remote tidak memberi perubahan', 'Coba jarak lebih dekat atau gunakan osiloskop untuk pulsa singkat. Filter dan duty cycle remote dapat membuat perubahan sulit terlihat pada ADC yang dirata-ratakan.'], ['Aktif ketika tidak ada api', 'Cahaya matahari atau lampu tertentu dapat memicu sensor. Sesuaikan penempatan dan ambang.'], ['Hanya ada tiga pin', 'Jika output-nya DO, gunakan pembacaan digital. Jangan menghubungkan DO sambil mengharapkan nilai analog.']], next: 'Untuk robot percobaan, gabungkan pembacaan dengan sensor lain dan perilaku berhenti yang aman. Jangan memberi label “tidak ada kebakaran” berdasarkan satu modul ini.', sources: [source('Flame sensor manual - Waveshare', 'https://files.waveshare.com/upload/4/44/Flame-Sensor-UserManual.pdf', 'Referensi prinsip sensor optik; pinout unit katalog harus dicek.'), arduino] }),
    ...[['sg90','01-035','SG90','Gear plastik untuk mekanisme ringan.'], ['mg90s','01-011','MG90S','Gear metal untuk mekanisme kecil.']].map(([id, sku, title, description]) => ({ id, products: [sku], title: `Servo ${title}`, subtitle: description, group: 'Aktuator', kind: 'servo', board: 'Arduino Uno', level: 'Dasar', minutes: 20, tags: ['motor', 'servo', 'sudut', 'pwm'], specs: [['Contoh catu', '4,8 V teratur'], ['Sinyal', 'Pulsa servo D9'], ['Uji awal', '60° → 90° → 120°']], intro: `Servo ${title} menggerakkan poros ke posisi yang diminta melalui sinyal kontrol. Mulai tanpa beban dan tanpa horn terpasang ke mekanisme. Posisi dalam kode adalah perintah; sudut nyata serta batas gerak bisa berbeda pada setiap unit.`, caution: 'Gunakan catu eksternal teratur yang mampu menangani lonjakan arus servo, dan satukan ground dengan Uno. Jangan mengambil daya servo dari pin GPIO. Judul “180 derajat” di katalog tidak menjamin travel setiap unit; mulai dari rentang tengah.', parts: [...baseParts, 'Catu eksternal teratur 4,8 V untuk servo, kapasitas sesuai unit', 'Servo positional dan horn bawaannya'], library: 'Library Servo tersedia untuk Arduino AVR. Jika belum ada, pasang “Servo” oleh Arduino di Library Manager.', pins: [['Merah / V+', 'Catu +4,8V', 'Catu eksternal teratur, bukan pin 5V Uno.', 'power'], ['Cokelat / hitam / GND', 'Catu GND + Uno GND', 'Ground bersama wajib.', 'ground'], ['Oranye / kuning / signal', 'Uno D9', 'Cocokkan warna dengan dokumentasi unit.', 'signal']], steps: ['Matikan semua daya. Identifikasi kabel V+, GND, dan signal; jangan hanya mengandalkan warna jika unit berbeda.', 'Hubungkan signal ke D9 dan satukan ground. Kabel V+ hanya menuju catu eksternal servo; Uno mendapat daya USB.', 'Upload kode, lalu hidupkan catu servo. Amati gerak 60°, 90°, dan 120° tanpa beban.', 'Matikan daya sebelum memasang horn ke mekanisme. Setelah terpasang, uji rentang kecil dahulu dan hentikan jika terdengar bunyi tertahan atau mekanisme menyentuh batas.'], code: `#include <Servo.h>

Servo servo;

void setup() {
  servo.attach(9, 1000, 2000);
  servo.write(90);
  delay(1000);
}

void loop() {
  servo.write(60);
  delay(1000);
  servo.write(90);
  delay(1000);
  servo.write(120);
  delay(1000);
}`, codeNotes: ['Library Servo mengatur pulsa kontrol; ini berbeda dari analogWrite untuk motor DC.', 'Rentang pulsa 1000–2000 µs dipakai sebagai titik awal konservatif, bukan kalibrasi sudut.', 'Kode memakai gerakan tengah dan jeda satu detik agar gerak mudah diperiksa.'], expected: 'Poros berpindah ke tiga posisi dengan jeda. Jika servo terus berputar, periksa apakah unit ternyata tipe continuous rotation.', tips: [['Servo bergetar / Uno restart', 'Catu mungkin turun saat motor menarik arus. Gunakan catu memadai, kabel pendek, dan ground bersama.'], ['Tidak bergerak', 'Periksa polaritas, signal D9, serta catu eksternal. Pastikan unit memang servo positional.'], ['Bunyi terus saat di ujung', 'Matikan daya dan kurangi rentang. Servo yang tertahan dapat panas dan merusak gear.']], next: 'Kalibrasi posisi yang dibutuhkan setelah mekanisme terpasang. Hindari memaksa poros dengan tangan atau mempertahankan beban yang membuat motor tertahan.', sources: [source(`${title} - Tower Pro`, title === 'SG90' ? 'https://towerpro.com.tw/product/sg90-7/' : 'https://towerpro.com.tw/product/mg90s-3/', 'Spesifikasi produsen sebagai acuan; unit compatible/clone perlu dicocokkan.'), source('Library Servo - Arduino', 'https://docs.arduino.cc/libraries/servo/')] })),
  ];

  const motorCode = `const byte ENA = 5;
const byte IN1 = 7;
const byte IN2 = 8;

void berhenti() {
  analogWrite(ENA, 0);
  digitalWrite(IN1, LOW);
  digitalWrite(IN2, LOW);
}

void setup() {
  pinMode(ENA, OUTPUT);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  berhenti();
}

void loop() {
  digitalWrite(IN1, HIGH);
  digitalWrite(IN2, LOW);
  analogWrite(ENA, 160);
  delay(1500);
  berhenti();
  delay(1000);
  digitalWrite(IN1, LOW);
  digitalWrite(IN2, HIGH);
  analogWrite(ENA, 160);
  delay(1500);
  berhenti();
  delay(1000);
}`;
  const motorPins = [['VS / terminal + motor', 'Catu + sesuai motor', 'Terminal sering bertuliskan +12V; itu label, bukan kewajiban memakai 12 V.', 'power'], ['GND', 'Catu GND + Uno GND', 'Ground bersama.', 'ground'], ['5V logic (5V-EN dilepas)', 'Uno 5V', 'Hanya untuk board yang mendukung input logika 5 V saat regulator dilepas.', 'power'], ['ENA (jumper dilepas)', 'Uno D5', 'PWM kecepatan kanal A.', 'signal'], ['IN1', 'Uno D7', 'Arah kanal A.', 'signal'], ['IN2', 'Uno D8', 'Arah kanal A.', 'signal'], ['OUT1 & OUT2', 'Dua terminal motor', 'Motor tidak terhubung langsung ke Arduino.', 'signal']];
  guides.push({ id: 'l298n', products: ['01-037','01-038'], title: 'Driver motor L298N', subtitle: 'Mengatur arah dan kecepatan satu motor DC.', group: 'Driver', kind: 'driver', board: 'Arduino Uno', level: 'Menengah', minutes: 30, tags: ['h bridge', 'motor', 'pwm', 'l298'], specs: [['Kanal pada guide', 'Kanal A'], ['Kontrol', 'IN1 + IN2 + ENA'], ['Arus chip', 'Bukan 5 A per kanal']], intro: 'L298N memakai H-bridge untuk membalik arah tegangan pada motor. Pin IN1/IN2 mengatur arah, sedangkan ENA dapat diberi PWM untuk mengatur kecepatan. Uji satu motor dahulu sebelum menambahkan kanal kedua atau memasangnya pada chassis.', caution: 'Klaim “5A” pada judul katalog bukan rating yang boleh dijadikan acuan. Datasheet L298 membatasi arus DC tiap bridge hingga 2 A pada kondisi yang ditentukan; kemampuan board juga dibatasi pendinginan dan penurunan tegangan. Cek arus stall motor dan rating board.', parts: [...baseParts, 'Board L298N dengan diode proteksi', 'Satu motor DC dan catu sesuai rating motor', 'Dokumentasi jumper regulator pada unit'], library: 'Tidak perlu library tambahan.', pins: motorPins, steps: ['Matikan daya. Periksa terminal VS, GND, 5V logic, serta jumper ENA dan 5V-EN; keduanya berbeda fungsi.', 'Untuk contoh ini, lepas jumper regulator 5V-EN dan ENA. Hubungkan Uno 5V ke logika driver hanya bila dokumentasi board menyatakan pin itu menjadi input setelah jumper regulator dilepas. Jangan menyatukan dua keluaran regulator.', 'Hubungkan IN1 ke D7, IN2 ke D8, ENA ke D5, dan motor ke OUT1/OUT2. Satukan ground catu dengan Uno. Biarkan kanal B tidak terhubung.', 'Upload kode. Angkat roda dari meja atau lepaskan beban, lalu hidupkan catu motor. Jika tidak berputar, ukur tegangan motor; L298N mempunyai penurunan tegangan yang cukup besar.'], code: motorCode, codeNotes: ['D5 adalah pin PWM pada Uno; jumper ENA harus dilepas.', 'PWM 160 dari 255 adalah perintah duty cycle, bukan 63% kecepatan mekanis yang pasti.', 'Motor dinonaktifkan selama satu detik sebelum arah dibalik.'], expected: 'Motor berputar ke satu arah, berhenti, berputar ke arah lain, lalu berhenti lagi. Kecepatan nyata bergantung pada catu, beban, dan rugi driver.', tips: [['Motor diam tetapi driver menyala', 'Periksa catu motor, jumper ENA, dan tegangan di OUT1/OUT2. Tegangan terlalu rendah bisa habis pada rugi driver.'], ['Driver sangat panas', 'Matikan daya. Periksa arus stall, beban, dan pendinginan; jangan menaikkan catu untuk menutupi masalah arus.'], ['Uno restart saat motor mulai', 'Pisahkan jalur daya motor dari daya USB Uno, satukan ground, dan gunakan catu yang mampu menangani arus awal motor.']], next: 'Kanal B menggunakan IN3/IN4 dan ENB dengan prinsip yang sama. Pertimbangkan driver dengan rugi lebih rendah jika motor bertegangan rendah sulit bergerak melalui L298N.', sources: [source('Datasheet L298 - STMicroelectronics', 'https://www.st.com/resource/en/datasheet/l298.pdf', 'Acuan chip, bukan dokumentasi jumper setiap board clone.'), arduino] });
  guides.push({ id: 'motor-dc-gearbox', products: ['01-040'], title: 'Motor DC gearbox 1:48', subtitle: 'Memeriksa arah putaran dan kebutuhan driver.', group: 'Aktuator', kind: 'motor', board: 'Arduino Uno + L298N', level: 'Menengah', minutes: 25, tags: ['tt', 'motor', 'gearbox', 'chassis', 'roda'], specs: [['Tipe', 'Motor DC bergear'], ['Kendali', 'Melalui driver'], ['Rating catu', 'Periksa unit motor']], intro: 'Gearbox menurunkan kecepatan poros dan menaikkan torsi dibanding motor tanpa gear. Rasio 1:48 menjelaskan perbandingan putaran, bukan tegangan kerja atau kemampuan membawa beban. Dua ujung poros tidak berarti ada dua motor terpisah.', caution: 'Jangan hubungkan motor ke pin GPIO atau catu 5V Uno. Rating tegangan dan arus stall tidak tercantum dalam Excel; cocokkan pada unit sebelum memilih catu dan driver. Jangan menahan poros untuk menguji torsi.', parts: [...baseParts, 'Motor gearbox', 'L298N dan catu yang sesuai motor', 'Roda atau penanda kecil pada poros'], library: 'Tidak perlu library tambahan.', pins: motorPins, steps: ['Baca rating unit motor dan periksa bahwa poros serta gearbox tidak macet. Uji tanpa roda menyentuh permukaan.', 'Ikuti konfigurasi L298N pada diagram: lepas ENA dan regulator 5V-EN, lalu pastikan pin logika 5V menjadi input sesuai dokumentasi board.', 'Hubungkan dua kabel motor ke OUT1/OUT2. Upload kode sebelum menghidupkan catu motor.', 'Amati arah putaran. Jika arah maju tidak sesuai mekanisme, matikan daya sebelum menukar dua kabel motor atau ubah kondisi IN1/IN2 pada kode.'], code: motorCode, codeNotes: ['Kode memakai driver L298N kanal A; wiring harus sama dengan guide L298N.', 'Gerakan awal dibuat tanpa beban dan diselingi berhenti sebelum pembalikan.', 'PWM tidak membuat suplai driver menjadi aman jika tegangan sumber terlalu tinggi bagi motor.'], expected: 'Poros bergerak bergantian dua arah. Bunyi gear ringan bisa normal, tetapi poros yang tertahan, bau, atau panas berlebihan perlu dihentikan.', tips: [['Hanya berdengung', 'Matikan daya. Periksa mekanisme, rugi tegangan driver, dan kemampuan catu. Jangan biarkan motor stall.'], ['Kiri dan kanan robot berbeda cepat', 'Motor murah memiliki variasi. Bandingkan dengan beban sama; encoder dibutuhkan jika ingin kecepatan tertutup yang konsisten.'], ['Roda lepas atau miring', 'Gunakan roda dengan bentuk lubang yang cocok dan pastikan pemasangan tidak menekan casing gearbox.']], next: 'Pasang motor dengan dudukan yang tidak menjepit casing terlalu kuat. Setelah kedua motor teruji, baru kalibrasi PWM kiri dan kanan pada chassis.', sources: [source('Datasheet driver pada contoh - STMicroelectronics', 'https://www.st.com/resource/en/datasheet/l298.pdf'), arduino], sourceNote: 'Excel hanya mencantumkan rasio gearbox. Guide tidak menetapkan angka tegangan, RPM, torsi, atau arus stall motor tanpa data unit.' });
  for (const [id, sku, title, url, rating] of [['lm2596','01-010','LM2596','https://www.ti.com/lit/ds/symlink/lm2596.pdf','3 A'], ['xl4005','01-004','XL4005','https://www.xlsemi.com/datasheet/XL4005-EN.pdf','5 A']]) {
    guides.push({ id, products: [sku], title: `Step-down ${title}`, subtitle: 'Mengatur tegangan dengan multimeter sebelum dipakai.', group: 'Daya & modul', kind: 'power', board: 'Tanpa microcontroller', level: 'Dasar', minutes: 15, tags: ['buck', 'power supply', 'tegangan', 'dc dc'], specs: [['Fungsi', 'Menurunkan DC'], ['Setelan contoh', 'Output 5 V'], ['Alat utama', 'Multimeter']], intro: `${title} adalah buck converter: tegangan DC masuk diturunkan menjadi tegangan DC yang lebih rendah. Trimpot mengatur output, tetapi setelan awal modul bisa berada jauh dari tegangan yang dibutuhkan. Ukur dahulu sebelum menghubungkan board, servo, atau sensor.`, caution: 'Gunakan sumber DC terisolasi dengan tegangan sesuai board. Jangan hubungkan modul ke listrik PLN. Modul ini bukan charger baterai lithium; pengisian baterai memerlukan rangkaian khusus.', parts: [`Modul ${title}`, 'Sumber DC terisolasi, contoh 9 V jika sesuai rating board', 'Multimeter pada mode volt DC', 'Obeng kecil untuk trimpot', 'Beban uji yang diketahui ratingnya'], library: '', pins: [['IN+', 'Sumber DC +', 'Contoh 9 V; cek rating board terlebih dahulu.', 'power'], ['IN−', 'Sumber DC −', 'Polaritas input.', 'ground'], ['OUT+', 'Multimeter probe merah', 'Baca output sebelum beban disambungkan.', 'signal'], ['OUT−', 'Multimeter probe hitam', 'Multimeter pada mode volt DC.', 'ground']], steps: ['Dengan sumber mati, hubungkan IN+ dan IN− sesuai polaritas. Biarkan output tanpa beban.', 'Atur multimeter ke volt DC dengan rentang yang mencakup tegangan sumber. Probe merah ke OUT+ dan hitam ke OUT−. Jangan memakai mode ampere pada uji ini.', 'Hidupkan sumber. Putar trimpot sedikit demi sedikit sampai output 5 V. Banyak trimpot perlu beberapa putaran; amati meter, jangan mengasumsikan arah putarnya.', 'Matikan sumber sebelum menghubungkan beban. Hidupkan lagi, ukur tegangan saat berbeban, dan periksa panas sebelum dipakai terus-menerus.'], expected: 'Meter menunjukkan sekitar 5 V pada output. Jika turun banyak ketika beban terhubung, periksa sumber, kabel, kapasitas arus, dan pendinginan.', code: null, codeNotes: [], tips: [['Output tidak bisa lebih tinggi dari input', 'Ini step-down. Beri selisih tegangan input yang memadai sesuai datasheet; converter tidak menaikkan tegangan.'], ['Tidak berubah saat trimpot diputar', 'Pastikan mengukur OUT, bukan IN. Coba putar bertahap lebih banyak dan hentikan jika board atau trimpot bermasalah.'], ['Modul panas walau angka arus di judul besar', `Rating chip ${rating} bukan jaminan seluruh board mampu bekerja terus-menerus pada arus itu. Pendinginan, inductor, diode, PCB, dan sumber membatasi kemampuan modul.`]], next: 'Setel output khusus untuk beban yang akan digunakan. Jangan mengubah trimpot saat board sensitif masih terhubung; lonjakan atau salah setel dapat merusaknya.', sources: [source(`Datasheet ${title} - produsen chip`, url, 'Rating chip perlu dibedakan dari kemampuan board converter yang dijual.')], sourceNote: 'Uji ini memakai multimeter sehingga tidak memerlukan kode. Setelah pengukuran selesai, lepaskan meter sebelum menghubungkan beban permanen.' });
  }
  guides.push({ id: 'oled-i2c', products: ['01-008'], title: 'OLED 0,96 inci I²C', subtitle: 'Cek alamat dan controller, lalu tampilkan teks.', group: 'Daya & modul', kind: 'display', board: 'Arduino Uno', level: 'Dasar', minutes: 25, tags: ['display', 'ssd1306', 'sh1106', 'i2c', 'lcd'], specs: [['Resolusi katalog', '128 × 64'], ['Antarmuka', 'I²C'], ['Kode contoh', 'SSD1306']], intro: 'OLED I²C hanya memerlukan dua jalur komunikasi selain catu dan ground. Sebelum memilih library, pastikan controller layar. Ukuran 0,96 inci dan warna biru/kuning tidak cukup untuk memastikan SSD1306; ada modul yang memakai controller berbeda.', caution: 'Contoh utama khusus SSD1306 128×64 yang mendukung catu dan logika 5 V. Jika unit hanya mendukung 3,3 V, jangan hubungkan jalur I²C 5 V Uno langsung: gunakan level shifter. Controller SH1106 membutuhkan library yang sesuai.', parts: [...baseParts, 'OLED I²C empat pin dengan rating dan controller yang diketahui'], library: 'Pasang “Adafruit SSD1306” dan “Adafruit GFX Library” melalui Library Manager. Terima dependency Adafruit BusIO jika diminta.', pins: [['VCC', 'Uno 5V (jika sesuai)', 'Hanya modul yang mendukung catu dan I²C 5 V.', 'power'], ['GND', 'Uno GND', 'Ground bersama.', 'ground'], ['SDA', 'Uno A4 / SDA', 'Nano klasik: A4. Mega: D20.', 'signal'], ['SCL', 'Uno A5 / SCL', 'Nano klasik: A5. Mega: D21.', 'signal']], steps: ['Periksa controller, tegangan, dan urutan label empat pin. Pasang kabel dengan USB dicabut.', 'Jalankan kode pemindai I²C di bawah lebih dahulu. Catat alamat yang ditemukan pada Serial Monitor 9600 baud.', 'Pasang library dan ganti OLED_ADDR dalam kode utama dengan alamat hasil pemindai. 0x3C hanya nilai awal yang umum.', 'Upload kode utama. Jika alamat ditemukan tetapi teks tetap rusak atau tidak muncul, pastikan controller dan resolusi sesuai library.'], code: `#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

const byte OLED_ADDR = 0x3C; // Ganti dari hasil scanner.
Adafruit_SSD1306 layar(128, 64, &Wire, -1);

void setup() {
  Serial.begin(9600);
  if (!layar.begin(SSD1306_SWITCHCAPVCC, OLED_ADDR)) {
    Serial.println("Inisialisasi layar gagal.");
    while (true) delay(100);
  }
  layar.clearDisplay();
  layar.setTextSize(1);
  layar.setTextColor(SSD1306_WHITE);
  layar.setCursor(0, 12);
  layar.println("Cetakin");
  layar.println("OLED siap dipakai.");
  layar.display();
}

void loop() {}`, extraCode: { title: 'Pemindai alamat I²C', text: `#include <Wire.h>

void setup() {
  Serial.begin(9600);
  Wire.begin();
  bool ditemukan = false;
  for (byte alamat = 1; alamat < 127; alamat++) {
    Wire.beginTransmission(alamat);
    if (Wire.endTransmission() == 0) {
      Serial.print("Alamat I2C: 0x");
      if (alamat < 16) Serial.print('0');
      Serial.println(alamat, HEX);
      ditemukan = true;
    }
  }
  if (!ditemukan) Serial.println("Tidak ada perangkat I2C.");
}

void loop() {}` }, codeNotes: ['Serial Monitor: 9600 baud untuk scanner dan pesan kesalahan.', 'layar.display mengirim buffer gambar ke layar; tanpa pemanggilan ini, perubahan teks belum tampil.', 'Kode warna SSD1306_WHITE berarti piksel menyala, bukan mengganti warna fisik layar.'], expected: 'Layar menampilkan “Cetakin” dan “OLED siap dipakai.”. Scanner harus menemukan alamat perangkat sebelum kode utama dinilai.', tips: [['Scanner tidak menemukan perangkat', 'Periksa SDA/SCL, polaritas, catu, dan sambungan. Pada Mega gunakan D20/D21, bukan A4/A5.'], ['Alamat ditemukan, layar masih kosong', 'Periksa controller, resolusi, dan alamat. begin yang berhasil tidak membuktikan controller fisik cocok.'], ['Teks bergeser atau rusak', 'Unit mungkin SH1106. Gunakan library SH110X dan contoh untuk resolusi unit, jangan hanya mengganti alamat.']], next: 'Gabungkan dengan satu sensor setelah layar teruji. Sisakan ruang memori pada Uno; buffer layar 128×64 sendiri memakai sekitar 1 KB RAM.', sources: [source('Library SSD1306 - Adafruit', 'https://github.com/adafruit/Adafruit_SSD1306'), arduino], sourceNote: 'Controller dan rating listrik tidak disebutkan dalam Excel. Cek unit sebelum mengikuti wiring 5 V atau memilih library.' });
  guides.push({ id: 'dfplayer-mini', products: ['01-007'], title: 'DFPlayer Mini', subtitle: 'Memutar satu MP3 lewat perintah serial.', group: 'Daya & modul', kind: 'audio', board: 'Arduino Uno', level: 'Menengah', minutes: 30, tags: ['mp3', 'audio', 'speaker', 'jl24', 'uart'], specs: [['Contoh catu', '5 V teratur'], ['Komunikasi', 'UART 9600'], ['File uji', '/mp3/0001.mp3']], intro: 'DFPlayer mengurus pembacaan file audio dan keluaran speaker, sementara Arduino mengirim perintah lewat UART. Mulai dari satu file dan volume rendah. Setelah pemutaran stabil, barulah tambahkan tombol atau pilihan lagu.', caution: 'Produk di Excel menyebut JL 24. Varian chip dapat berbeda dari DFRobot asli: protokol, respons ACK, dan penamaan file perlu diuji pada unit. Kode berikut untuk unit yang kompatibel dengan protokol DFRobot, bukan jaminan semua clone.', parts: [...baseParts, 'MicroSD FAT16/FAT32 hingga 32 GB untuk unit kompatibel', 'Speaker kecil sesuai rating modul, di bawah 3 W pada acuan DFRobot', 'Resistor 1 kΩ', 'Catu 5 V teratur yang cukup untuk modul dan speaker'], library: 'Pasang “DFRobotDFPlayerMini” di Library Manager. SoftwareSerial tersedia pada Arduino AVR.', pins: [['VCC', 'Catu +5V', 'Catu eksternal teratur.', 'power'], ['GND', 'Catu GND + Uno GND', 'Ground bersama.', 'ground'], ['TX', 'Uno D10 (RX)', 'TX modul menuju RX SoftwareSerial.', 'signal'], ['RX', 'Uno D11 via 1 kΩ', 'TX Arduino melalui resistor seri.', 'signal'], ['SPK1 & SPK2', 'Dua terminal speaker', 'Speaker di antara SPK1/SPK2; bukan ke GND.', 'signal']], steps: ['Pada microSD kosong yang sudah diformat, buat folder mp3 dan masukkan satu file bernama 0001.mp3. Lepas kartu dari komputer dengan aman.', 'Dengan daya mati, masukkan kartu dan hubungkan speaker di antara SPK1 dan SPK2. Hubungkan serial dan resistor sesuai diagram.', 'Pasang library, upload kode, lalu hidupkan catu modul. Buka Serial Monitor 9600 baud untuk melihat pesan inisialisasi.', 'Jika unit kompatibel, satu file mulai diputar. Naikkan volume hanya setelah suara dan catu stabil. Jangan melepas kartu saat modul diberi daya.'], code: `#include <SoftwareSerial.h>
#include <DFRobotDFPlayerMini.h>

SoftwareSerial audioSerial(10, 11); // RX, TX Arduino
DFRobotDFPlayerMini player;

void setup() {
  Serial.begin(9600);
  audioSerial.begin(9600);
  delay(1500);
  if (!player.begin(audioSerial)) {
    Serial.println("Modul tidak merespons. Periksa SD, UART, dan varian.");
    while (true) delay(100);
  }
  player.volume(10); // Rentang acuan DFRobot: 0-30.
  player.playMp3Folder(1); // /mp3/0001.mp3
}

void loop() {}`, codeNotes: ['Serial Monitor dan UART modul sama-sama 9600 baud, tetapi menggunakan jalur yang berbeda.', 'playMp3Folder(1) mengacu pada /mp3/0001.mp3 untuk protokol kompatibel.', 'Volume 10 adalah titik awal; kemampuan speaker dan supply tetap perlu diperhatikan.'], expected: 'File pertama diputar satu kali. Jika modul tidak memberi respons, kode berhenti dengan pesan yang bisa dibaca di Serial Monitor.', tips: [['Tidak ada suara', 'Periksa nama folder/file, format SD, volume, speaker di SPK1/SPK2, dan catu.'], ['Ada dengung atau suara putus', 'Perpendek kabel, periksa ground dan catu, serta resistor seri pada RX modul.'], ['Clone JL tidak lolos inisialisasi', 'Cocokkan protokol dan ACK dengan dokumentasi unit. Jangan asal melewati pemeriksaan begin karena wiring yang salah juga dapat menimbulkan gejala sama.']], next: 'Tambahkan tombol setelah satu file berhasil diputar. Jangan menyambungkan SPK1/SPK2 ke input amplifier line-level; gunakan jalur DAC yang sesuai bila unit menyediakannya.', sources: [source('DFPlayer Mini - DFRobot', 'https://wiki.dfrobot.com/dfr0299', 'Acuan untuk modul dan protokol DFRobot; kompatibilitas JL perlu diuji.'), source('Library DFPlayer - DFRobot', 'https://github.com/DFRobot/DFRobotDFPlayerMini')] });
  guides.push({ id: 'arduino-awal', products: ['01-001','01-012','01-013','01-018'], title: 'Mulai dengan Arduino', subtitle: 'Menyiapkan Uno, Nano klasik, dan Mega sebelum merakit.', group: 'Persiapan board', kind: 'board', board: 'Uno / Nano / Mega AVR', level: 'Dasar', minutes: 15, tags: ['uno', 'nano', 'mega', 'ch340', 'upload', 'microcontroller'], specs: [['Board', 'Arduino AVR'], ['Uji awal', 'Serial Monitor'], ['Kabel', 'USB data']], intro: 'Pastikan upload berhasil sebelum memasang sensor. Satu uji sederhana ini membantu membedakan masalah board dan kabel USB dari masalah rangkaian. Uno, Nano klasik ATmega328P, serta Mega memakai pilihan board yang berbeda walaupun kode uji berikut bisa digunakan pada ketiganya.', caution: 'Kode pada guide komponen umumnya memakai Uno 5 V. Pin I²C Mega berbeda, dan kemampuan daya GPIO tidak cukup untuk motor atau servo. Board compatible CH340 memerlukan driver USB serial jika sistem belum mengenalinya.', parts: ['Satu board Uno, Nano klasik, atau Mega', 'Kabel USB data sesuai port board', 'Arduino IDE di komputer'], library: 'Pasang paket “Arduino AVR Boards” melalui Boards Manager jika belum tersedia.', pins: [['USB board', 'USB komputer', 'Kabel harus mendukung data; uji ini tidak memerlukan jumper.', 'signal']], steps: ['Lepas semua rangkaian dari board. Pasang Arduino IDE dari situs Arduino dan hubungkan board dengan kabel USB data.', 'Di pemilih board, gunakan Arduino Uno untuk Uno/R3, Arduino Nano untuk Nano klasik, atau Arduino Mega or Mega 2560 untuk Mega.', 'Pilih port yang muncul setelah board dihubungkan. Jika CH340 belum terdeteksi, gunakan driver dari produsen WCH; hindari paket driver dari sumber yang tidak jelas.', 'Upload kode, lalu buka Serial Monitor pada 9600 baud. Untuk Nano yang gagal upload setelah board dan port benar, coba opsi processor ATmega328P (Old Bootloader), sesuai bootloader unit.'], code: `unsigned long nomor = 0;

void setup() {
  Serial.begin(9600);
  Serial.println("Board siap.");
}

void loop() {
  Serial.print("Uji serial: ");
  Serial.println(++nomor);
  delay(1000);
}`, codeNotes: ['Tidak memerlukan sensor, LED tambahan, atau library pihak ketiga.', 'Nomor bertambah sekali per detik setelah upload berhasil.', 'Gunakan 9600 baud agar teks pada Serial Monitor terbaca.'], expected: 'Serial Monitor menampilkan “Board siap.” kemudian nomor yang terus bertambah. LED power saja belum membuktikan kabel USB mendukung upload.', tips: [['Port tidak muncul', 'Coba kabel USB data lain, port lain, dan periksa driver chip USB pada board.'], ['Nano gagal upload', 'Cocokkan board, port, dan pilihan processor/bootloader. CH340 sendiri tidak menentukan versi bootloader.'], ['Teks menjadi karakter acak', 'Samakan baud Serial Monitor dengan Serial.begin, yaitu 9600.']], next: 'Mulai dari satu sensor dan uji keluarannya. Tambahkan modul lain satu per satu agar sumber masalah mudah ditemukan.', sources: [source('Memilih processor Nano - Arduino', 'https://support.arduino.cc/hc/en-us/articles/4401874304274-Select-the-right-processor-for-Arduino-Nano'), source('Mulai dengan Nano - Arduino', 'https://docs.arduino.cc/tutorials/nano/nano-getting-started/'), source('Driver CH340 - WCH', 'https://www.wch-ic.com/downloads/CH341SER_EXE.html')] });
  guides.push({ id: 'esp32-awal', products: ['01-009'], title: 'Mulai dengan ESP32', subtitle: 'Menyiapkan ESP32-WROOM dan memahami logika 3,3 V.', group: 'Persiapan board', kind: 'board', board: 'ESP32-WROOM klasik', level: 'Dasar', minutes: 20, tags: ['wifi', 'bluetooth', 'ch340', 'esp32', 'upload', 'iot'], specs: [['Logika GPIO', '3,3 V'], ['Paket board', 'Espressif Systems'], ['Uji awal', 'Serial 115200']], intro: 'ESP32 pada katalog memakai keluarga WROOM klasik. Siapkan upload dan Serial Monitor dahulu sebelum menambahkan Wi-Fi atau sensor. Bentuk port USB-C tidak menentukan pilihan board maupun tegangan GPIO; identifikasi modul dan board yang terpasang.', caution: 'GPIO ESP32 bekerja pada logika 3,3 V dan tidak boleh menerima 5 V langsung. Jangan menyalin wiring Uno tanpa memeriksa level sinyal. Hindari pin flash dan strapping untuk percobaan pertama; cocokkan pinout board.', parts: ['ESP32-WROOM development board', 'Kabel USB data sesuai board', 'Arduino IDE di komputer'], library: 'Di Preferences → Additional Boards Manager URLs, tambahkan https://espressif.github.io/arduino-esp32/package_esp32_index.json. Lalu pasang “esp32” oleh Espressif Systems melalui Boards Manager.', pins: [['USB board', 'USB komputer', 'Board mendapat daya dari USB; tidak perlu jumper untuk uji serial.', 'signal']], steps: ['Lepas semua sambungan eksternal, lalu hubungkan board dengan kabel USB data.', 'Tambahkan URL paket stable Espressif dan pasang paket esp32. Pilih board yang sesuai; untuk WROOM klasik generik, ESP32 Dev Module dapat menjadi pilihan bila dokumentasi board mengarah ke sana.', 'Pilih port USB serial dan upload kode. Jika sistem belum mengenali CH340, periksa driver dari produsen chip.', 'Buka Serial Monitor pada 115200 baud. Bila upload berhenti pada Connecting, coba tahan BOOT saat koneksi dimulai lalu lepas setelah penulisan berjalan; ikuti petunjuk board jika urutannya berbeda.'], code: `unsigned long nomor = 0;

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("ESP32 siap.");
}

void loop() {
  Serial.print("Uji serial: ");
  Serial.println(++nomor);
  delay(1000);
}`, codeNotes: ['Tidak bergantung pada LED bawaan, karena pin LED bisa berbeda antar-development board.', 'Serial Monitor: 115200 baud.', 'Kode uji ini tidak menggunakan Wi-Fi atau kredensial jaringan.'], expected: 'Teks uji muncul dan nomor bertambah setiap detik. Pesan boot sesaat setelah reset bisa muncul sebelum teks program.', tips: [['Connecting tidak selesai', 'Periksa board, port, kabel data, dan tombol BOOT sesuai dokumentasi unit. Coba kecepatan upload lebih rendah bila perlu.'], ['Sensor Uno membuat ESP32 restart', 'Matikan daya dan periksa level tegangan. Output 5 V harus diturunkan sebelum menuju GPIO ESP32.'], ['Program jalan, tetapi LED tidak berkedip', 'Uji ini memang lewat serial. LED bawaan tidak seragam pada board WROOM generik.']], next: 'Pilih satu sensor yang level keluarannya cocok dengan 3,3 V. Untuk sensor 5 V seperti HC-SR04, tambahkan pengubah level pada keluaran sebelum menghubungkan ke ESP32.', sources: [source('Instalasi Arduino-ESP32 - Espressif', 'https://docs.espressif.com/projects/arduino-esp32/en/latest/installing.html'), source('Datasheet ESP32 - Espressif', 'https://www.espressif.com/sites/default/files/documentation/esp32_datasheet_en.pdf')] });
  // The store API and the workbook CSV can assign different SKUs to the same model.
  // Use the current preferred SKU for the link and identify the component by its name.
  const shopProducts = {
    'hc-sr04': [{ name: /\bhc[ -]?sr04\b/ }],
    'sensor-hujan': [{ name: /(?=.*\b(?:rain|raindrops?|hujan)\b)(?=.*\bsensor\b)/ }],
    'sensor-halangan-ir': [{ name: /(?=.*\b(?:infrared|inframerah|ir)\b)(?=.*\b(?:obstacle|halangan|rintangan)\b)/ }],
    'kelembapan-tanah': [{ name: /(?=.*\b(?:capacitive|kapasitif)\b)(?=.*\b(?:soil|tanah)\b)/ }],
    'bfd-1000': [{ name: /\bbfd[ -]?1000\b/ }],
    'dht11': [{ name: /\bdht[ -]?11\b/ }],
    'dht22': [{ name: /\bdht[ -]?22\b/ }],
    'sensor-cahaya-ldr': [{ name: /(?=.*\bldr\b)(?=.*\bmodul(?:e)?\b)/ }],
    'mq-2': [{ id: '01-032', name: /\bmq[ -]?2\b/ }],
    'hc-sr501': [{ id: '01-033', name: /\bhc[ -]?sr501\b/ }],
    'sensor-api': [{ name: /(?=.*\b(?:flame|api)\b)(?=.*\b(?:infrared|inframerah|ir)\b)/ }],
    'sg90': [{ id: '01-034', name: /\bsg[ -]?90\b/ }],
    'mg90s': [{ name: /\bmg[ -]?90s\b/ }],
    'l298n': [
      { id: '01-036', label: 'L298N 2 Channel', name: /(?=.*\bl298n\b)(?=.*\b2[ -]?channel\b)/ },
      { id: '01-037', label: 'L298N Dual H-Bridge', name: /(?=.*\bl298n\b)(?=.*\bdual[ -]h[ -]bridge\b)/ },
    ],
    'motor-dc-gearbox': [{ id: '01-039', name: /\bgearbox\b.*\b1[/:]48\b/ }],
    'lm2596': [{ name: /\blm2596\b/ }],
    'xl4005': [{ name: /\bxl4005\b/ }],
    'oled-i2c': [{ name: /(?=.*\boled\b)(?=.*\b0[,.]96\b)(?=.*\bi[2²]c\b)/ }],
    'dfplayer-mini': [{ name: /\bdf[ -]?player[ -]+mini\b/ }],
    'arduino-awal': [
      { id: '01-018', label: 'Arduino Uno / Uno R3', name: /(?:^arduino uno$|(?=.*\buno[ -]?r3\b)(?=.*\bch340\w*\b))/ },
      { id: '01-012', label: 'Arduino Nano V3', name: /\bnano[ -]?v3\b/ },
      { id: '01-013', label: 'Arduino Mega 2560', name: /\bmega[ -]?2560\b/ },
    ],
    'esp32-awal': [{ label: 'ESP32-WROOM', name: /\besp[ -]?32\b.*\bwroom\b/ }],
  };
  for (const guide of guides) {
    guide.shopProducts = shopProducts[guide.id].map(({ id = guide.products[0], label = guide.title, name }) => ({
      id, label, namePattern: name.source,
    }));
  }
  // Setelah wiring dan kode sebuah panduan diuji pada unit fisik di workshop, isi tanggalnya (YYYY-MM-DD),
  // lalu jalankan `node tools/build-guides.cjs`. Contoh: 'hc-sr04': '2026-11-25'.
  const testedOnUnit = {
  };
  for (const guide of guides) guide.testedAt = testedOnUnit[guide.id] || '';
  return Object.freeze({ guides, updated: '2026-10-13' });
});
