<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LandingContent extends Model
{
    protected $fillable = ['key', 'value'];

    public const DEFAULT_CAPABILITIES = [
        [
            'title' => 'Satu Alat untuk 1–4 Kolam',
            'desc' => 'Satu kotak kendali tahan air memantau hingga 4 kolam berdekatan milik satu pemilik, memakai kabel dan colokan kedap air sepanjang 3–5 meter.',
            'tag' => 'Banyak Kolam',
        ],
        [
            'title' => 'Tetap Jalan Tanpa Internet',
            'desc' => 'Saat WiFi kolam mati, alat tetap menyalakan aerator atau pompa sendiri. Fungsi ini gratis selamanya, walau langganan berhenti.',
            'tag' => 'Tanpa Internet',
        ],
        [
            'title' => 'Pulih Sendiri Setelah Mati Listrik',
            'desc' => 'Alat terus berjaga, menyimpan data hingga 3 hari saat internet putus, lalu mengirim kabar ke WhatsApp begitu listrik dan internet kembali normal.',
            'tag' => 'Bekerja Mandiri',
        ],
        [
            'title' => 'Cek Sensor Otomatis',
            'desc' => 'Alat tahu bila sensor macet atau tertutup lumut, lalu mengabaikan bacaan yang salah. Sensor dilindungi pipa agar tidak rusak tertabrak ikan atau lumpur.',
            'tag' => 'Tahan Lumpur',
        ],
        [
            'title' => 'Perkiraan Kondisi Air',
            'desc' => 'Server yang aktif 24 jam memperkirakan risiko air memburuk 1–3 jam ke depan. Setiap perubahan pengaturan dan pembaruan alat diperiksa teknisi kami lebih dulu.',
            'tag' => 'Prediksi',
        ],
        [
            'title' => 'Kabar WhatsApp & Harga Terjangkau',
            'desc' => 'Paket mulai Rp1,65 jt (1 Kolam), Rp2,45 jt (2 Kolam), dan Rp4,15 jt (4 Kolam), bisa pesan dengan DP 50% lalu lunas 50%. Layanan pantau WhatsApp (opsional) Rp150rb/Rp225rb per 3 bulan.',
            'tag' => 'Hemat untuk UMKM',
        ],
    ];

    public const DEFAULT_FAQS = [
        [
            'q' => 'Kenapa paket Rp2,45 juta tidak memakai sensor oksigen dan amonia?',
            'a' => 'Sensor oksigen dan amonia kelas industri harganya bisa Rp2–4 juta sendiri dan perawatannya rumit. Supaya terjangkau, alat kami membaca tanda-tanda lain yang berkaitan: suhu, kekeruhan, kepekatan air, pH, dan pola harian kolam. Bila perlu, sensor oksigen bisa ditambahkan nanti lewat colokan cadangan. Karena lele bisa mengambil napas langsung di permukaan air, hasil alat kami cocokkan dulu dengan alat ukur oksigen dan tes amonia.',
        ],
        [
            'q' => 'Bagaimana kalau WiFi atau internet mati tengah malam?',
            'a' => 'Alat tetap bekerja. Kotak kendali mengambil keputusan sendiri tanpa internet, jadi aerator dan pompa tetap menyala sesuai batas aman. Selama internet mati, data kondisi air disimpan di alat hingga 3 hari dan dikirim otomatis begitu internet kembali. Semua ini gratis, tanpa langganan.',
        ],
        [
            'q' => 'Apa saja yang termasuk garansi?',
            'a' => 'Kotak kendali dan komponen listrik di dalamnya bergaransi 12 bulan. Batang sensor pH dan kepekatan air termasuk barang habis pakai karena terus terendam air. Umurnya sekitar 4–6 bulan, dengan garansi 30 hari bila rusak sejak diterima. Sensor pengganti resmi tersedia seharga Rp195.000 per buah.',
        ],
        [
            'q' => 'Apakah alat terkunci kalau saya berhenti berlangganan?',
            'a' => 'Tidak. Alat BanyuWening Anda beli dan menjadi milik Anda sepenuhnya. Walau layanan pantau WhatsApp berhenti, pembacaan sensor, layar di alat, aerator, dan pompa otomatis tetap berjalan seperti biasa.',
        ],
        [
            'q' => 'Apakah kabar WhatsApp untuk banyak kolam membuat biaya membengkak?',
            'a' => 'Tidak. Lebih dari 90% balasan WeningBot di WhatsApp memakai jawaban otomatis yang sudah disiapkan, jadi hemat biaya. Yang dikirim ke WhatsApp Anda hanya peringatan penting dan ringkasan kondisi air kolam.',
        ],
    ];

    public const DEFAULT_HERO_PASSAGE_BEATS = [
        [
            'num' => '01 UKUR',
            'title' => 'Sensor Air',
            'desc' => 'Membaca pH, suhu, kekeruhan, dan kepekatan air di tiap kolam.',
        ],
        [
            'num' => '02 JAGA',
            'title' => 'Cek Sensor & Simpan Data',
            'desc' => 'Memberi tahu bila sensor kotor, dan menyimpan data hingga 3 hari saat internet mati.',
        ],
        [
            'num' => '03 BERTINDAK',
            'title' => 'Aerator Menyala Sendiri',
            'desc' => 'Menyalakan aerator dan pompa secara otomatis, seketika saat dibutuhkan.',
        ],
    ];

    public const DEFAULT_INTRO_STATS = [
        ['val' => 'Seketika', 'label' => 'Aerator menyala otomatis'],
        ['val' => '3 Hari', 'label' => 'Data tersimpan saat internet mati'],
        ['val' => 'Rp0', 'label' => 'Fungsi utama tanpa langganan'],
    ];

    public const DEFAULT_DIURNAL_PHASES = [
        [
            'time' => '06:00 Pagi',
            'title' => 'Suhu Air Pagi & Aerator',
            'detail' => 'Setelah malam yang dingin, alat membaca suhu air dan mengatur lama aerator menyala supaya listrik tidak boros.',
        ],
        [
            'time' => '13:00 Siang',
            'title' => 'Terik Siang & pH Naik',
            'detail' => 'Saat matahari terik, plankton di kolam membuat pH air naik. Alat menjaga pH tetap di batas aman 6,5–8,5.',
        ],
        [
            'time' => '19:00 Malam',
            'title' => 'Cek Sisa Pakan',
            'detail' => 'Sisa pakan membuat air makin pekat. Sensor kepekatan air hanya dinyalakan sebentar saat mengecek, supaya awet dan tidak cepat berkarat.',
        ],
        [
            'time' => '02:00 Dini Hari',
            'title' => 'Waspada Oksigen Turun',
            'detail' => 'Jam paling rawan bagi kolam terpal. Alat tetap berjaga dan menyalakan aerator sendiri, walau internet mati.',
        ],
    ];

    public const DEFAULT_PIPELINE_STEPS = [
        [
            'num' => '01',
            'verb' => 'Ukur',
            'title' => 'Sensor Air yang Terlindungi',
            'detail' => 'Sensor pH, suhu, kepekatan air, kekeruhan, dan pelampung ketinggian air membaca 1–4 kolam. Sensor dipasang di dalam pipa pelindung supaya tidak tertabrak ikan dan tidak cepat rusak.',
            'spec' => 'Baca 1–4 kolam sekaligus · Kabel aman hingga 3–5 m',
            'img' => '/pics/ph-meter.jpg',
        ],
        [
            'num' => '02',
            'verb' => 'Periksa',
            'title' => 'Cek Kesehatan Sensor',
            'detail' => 'Bila sensor kotor oleh lumut atau macet, alat langsung tahu dan tidak membunyikan alarm palsu. Saat WiFi mati, data disimpan di alat hingga 3 hari.',
            'spec' => 'Deteksi sensor kotor · Simpan data 3 hari · Lanjut otomatis',
            'img' => '/pics/esp32.jpg',
        ],
        [
            'num' => '03',
            'verb' => 'Prediksi',
            'title' => 'Perkiraan Kondisi Air',
            'detail' => 'Sistem belajar dari data kolam yang sudah dicocokkan dengan alat ukur oksigen dan tes amonia, lalu memperkirakan risiko air memburuk 1–3 jam ke depan.',
            'spec' => 'Perkiraan 1–3 jam ke depan · Untuk tiap kolam',
            'img' => '/pics/lele-1.jpg',
        ],
        [
            'num' => '04',
            'verb' => 'Bertindak',
            'title' => 'Aerator & Pompa Otomatis',
            'detail' => 'Saklar otomatis menyalakan aerator dan pompa listrik 220V langsung dari alat, tetap jalan walau WiFi mati. Setiap perubahan pengaturan diperiksa teknisi kami lebih dulu.',
            'spec' => 'Batas aman · Tidak menyala berlebihan · Diperiksa teknisi',
            'img' => '/pics/aerasi.jpg',
        ],
        [
            'num' => '05',
            'verb' => 'Kabari WA',
            'title' => 'Kabar Lewat WhatsApp',
            'detail' => 'Peringatan saat air berbahaya, kabar saat listrik atau internet kembali normal, pengingat mingguan membersihkan sensor, dan ringkasan kondisi kolam langsung masuk ke WhatsApp Anda.',
            'spec' => 'WhatsApp, Telegram & Dashboard Web',
            'img' => '/pics/tjipanas.jpg',
        ],
    ];

    public const DEFAULT_ARCH_PHASES = [
        [
            'phase' => 0,
            'num' => '01',
            'short_name' => '1 Alat 4 Kolam',
            'label' => 'Satu Kotak Kendali untuk 1–4 Kolam',
            'summary' => 'Satu kotak utama tahan air melayani hingga 4 kolam terpal yang berdekatan milik satu petambak. Kabel dan colokan kedap air sepanjang 3–5 meter menjaga hasil bacaan tetap rapi dan akurat.',
            'specs' => '4 colokan kedap air · 1–4 pipa pelindung sensor · Jangkauan 3–5 meter',
        ],
        [
            'phase' => 1,
            'num' => '02',
            'short_name' => 'Isi Kotak Utama',
            'label' => 'Isi Kotak Utama yang Rapi & Mudah Dirawat',
            'summary' => 'Di dalam kotak utama terdapat otak pengendali, pembaca sensor yang teliti, layar angka di tutup kotak, dan 8 saklar otomatis untuk menyalakan aerator serta pompa air.',
            'specs' => 'Layar angka di alat · 8 saklar aerator & pompa · Kotak tahan hujan',
        ],
        [
            'phase' => 2,
            'num' => '03',
            'short_name' => 'Tahan Mati Listrik',
            'label' => 'Tetap Menyala Saat Mati Listrik & Tanpa Internet',
            'summary' => 'Saat listrik PLN padam, baterai cadangan di dalam kotak langsung menyambung seketika tanpa membuat alat mati. Bila WiFi terputus, alat tetap menyimpan catatan air hingga 3 hari dan fungsi utama gratis selamanya.',
            'specs' => 'Baterai cadangan otomatis · Simpan data 3 hari · Gratis tanpa langganan',
        ],
        [
            'phase' => 3,
            'num' => '04',
            'short_name' => 'Sensor Awet',
            'label' => 'Kotak Sensor Kolam yang Awet & Tidak Cepat Karatan',
            'summary' => 'Kotak kedap air di pinggir tiap kolam menyatukan 5 sensor ke 1 kabel utama, dilengkapi pengawet sensor agar batang sensor kepekatan air tidak cepat berkarat dan bacaan pH tetap bersih.',
            'specs' => 'Kotak tahan hujan tiap kolam · Cegah sensor karatan · Tahan gangguan pompa',
        ],
        [
            'phase' => 4,
            'num' => '05',
            'short_name' => 'Tahan Lumpur',
            'label' => 'Pipa Pelindung Lumpur & Aerator Menyala Otomatis',
            'summary' => 'Pipa berlubang melindungi 5 sensor dari tabrakan ikan lele, pemeriksaan sensor otomatis mengabaikan bacaan saat sensor kotor tertutup lumut, dan aerator langsung menyala seketika saat oksigen turun.',
            'specs' => 'Pipa pelindung sensor · Deteksi sensor kotor · Aerator menyala seketika',
        ],
        [
            'phase' => 5,
            'num' => '06',
            'short_name' => 'Pakan & Kabar WA',
            'label' => 'Pakan Otomatis, Perkiraan Air 1–3 Jam & Kabar WhatsApp',
            'summary' => 'Kotak kendali siap disambungkan ke alat tebar pakan otomatis untuk 4 kolam, sekaligus mengirim data dengan aman ke server 24 jam untuk memperkirakan kondisi air 1–3 jam ke depan dan memberi kabar lewat WhatsApp.',
            'specs' => 'Siap pakan otomatis · Perkiraan air 1–3 jam · Kabar WhatsApp · Diawasi teknisi',
        ],
    ];

    public const DEFAULT_PACKAGES = [
        [
            'num' => '01',
            'badge' => 'Untuk Coba Dulu',
            'name' => 'Paket Entry 1 Kolam',
            'config' => '1 kotak kendali + 1 Kolam',
            'price' => 'Rp1.650.000',
            'saas' => 'Layanan Pantau WhatsApp (opsional) Rp150rb / 3 bulan',
            'highlights' => [
                'Sensor pH, suhu, kepekatan air & kekeruhan',
                'Saklar otomatis 4 jalur + pipa pelindung sensor',
                'Tetap jalan tanpa internet, gratis selamanya',
            ],
            'featured' => false,
        ],
        [
            'num' => '02',
            'badge' => 'Paling Populer',
            'name' => 'Paket Starter 2 Kolam',
            'config' => '1 kotak kendali + 2 Kolam',
            'price' => 'Rp2.450.000',
            'saas' => 'Layanan Pantau WhatsApp Rp150rb / 3 bulan',
            'highlights' => [
                'Pantau 2 Kolam sekaligus dengan colokan kedap air',
                'Cek sensor otomatis & kabar lewat WhatsApp',
                'Bisa ditambah hingga 4 Kolam',
            ],
            'featured' => true,
        ],
        [
            'num' => '03',
            'badge' => 'Untuk Banyak Kolam',
            'name' => 'Paket Juragan 4 Kolam',
            'config' => '1 kotak kendali + 4 Kolam',
            'price' => 'Rp4.150.000',
            'saas' => 'Layanan Pantau WhatsApp Rp225rb / 3 bulan',
            'highlights' => [
                'Pantau 4 Kolam sekaligus',
                'Saklar otomatis 8 jalur (aerator + pompa tiap kolam)',
                'Perkiraan kondisi air 1–3 jam ke depan untuk tiap kolam',
            ],
            'featured' => false,
        ],
    ];

    public const DEFAULT_DEVELOPER_TEAM = [
        [
            'name' => 'Gofran Muttaqi Likhan',
            'url' => 'https://portofolio-gofran.vercel.app',
        ],
        [
            'name' => 'M. Ilham Nandari',
            'url' => 'https://www.instagram.com/muhammadilhamnandari?jplx=dm5hcXBsZDY5bWdx',
        ],
        [
            'name' => 'Monika Lisbet Lase',
            'url' => 'https://www.instagram.com/monciii_19?jplx=MjBtZDJzeDA2cDFk',
        ],
    ];

    /**
     * Ambil satu nilai setting dengan default.
     */
    public static function getValue(string $key, $default = null)
    {
        $item = static::where('key', $key)->first();
        if (!$item || $item->value === null) {
            return $default;
        }

        $decoded = json_decode($item->value, true);
        return (json_last_error() === JSON_ERROR_NONE) ? $decoded : $item->value;
    }

    /**
     * Sanitisasi nilai landing (hanya string dibiarkan; tag lain dibuang).
     * Mencegah stored-XSS pada konten landing.
     */
    public static function sanitizeValue($value)
    {
        if (is_string($value)) {
            return strip_tags($value);
        }
        if (is_array($value)) {
            return array_map([static::class, 'sanitizeValue'], $value);
        }
        return $value;
    }

    /**
     * Simpan satu setting.
     */
    public static function setValue(string $key, $value): void
    {
        $value = static::sanitizeValue($value);
        $serialized = is_array($value) || is_object($value) ? json_encode($value) : (string) $value;
        static::updateOrCreate(['key' => $key], ['value' => $serialized]);
    }

    /**
     * Ambil seluruh konfigurasi konten landing page.
     */
    public static function getAllSettings(): array
    {
        $stepImages = [
            static::getValue('step_1_img', '/pics/ph-meter.jpg'),
            static::getValue('step_2_img', '/pics/esp32.jpg'),
            static::getValue('step_3_img', '/pics/lele-1.jpg'),
            static::getValue('step_4_img', '/pics/aerasi.jpg'),
            static::getValue('step_5_img', '/pics/tjipanas.jpg'),
        ];
        $storedPipelineSteps = static::getValue('pipeline_steps', null);
        if (!is_array($storedPipelineSteps) || count($storedPipelineSteps) === 0) {
            $pipelineSteps = array_map(function ($step, $idx) use ($stepImages) {
                $step['img'] = $stepImages[$idx] ?? $step['img'];
                return $step;
            }, self::DEFAULT_PIPELINE_STEPS, array_keys(self::DEFAULT_PIPELINE_STEPS));
        } else {
            $pipelineSteps = $storedPipelineSteps;
        }

        return [
            'hero_tag' => static::getValue('hero_tag', 'PEMANTAU & PENJAGA AIR KOLAM LELE'),
            'hero_right_tag' => static::getValue('hero_right_tag', 'GULIR KE BAWAH UNTUK MELANJUTKAN ↓'),
            'hero_title' => static::getValue('hero_title', 'BANYUWENING'),
            'hero_headline_1' => static::getValue('hero_headline_1', 'Buat kualitas air'),
            'hero_headline_2' => static::getValue('hero_headline_2', 'kolam selalu terkendali'),
            'hero_subtitle' => static::getValue('hero_subtitle', 'Alat pintar yang memantau air kolam lele siang dan malam, lalu menyalakan aerator atau pompa sendiri saat kondisi air memburuk.'),
            'hero_stage2_kicker' => static::getValue('hero_stage2_kicker', '02 / SATU ALAT UNTUK BANYAK KOLAM'),
            'hero_stage2_title_1' => static::getValue('hero_stage2_title_1', 'Satu kotak kendali'),
            'hero_stage2_title_2' => static::getValue('hero_stage2_title_2', 'untuk empat kolam'),
            'hero_stage2_desc' => static::getValue('hero_stage2_desc', 'Cukup satu kotak kendali untuk memantau hingga 4 kolam yang berdekatan. Tiap kolam dibaca terpisah, jadi hasilnya tidak tercampur dan pemasangan lebih hemat.'),
            'hero_passage_beats' => static::getValue('hero_passage_beats', self::DEFAULT_HERO_PASSAGE_BEATS),
            'hero_stage3_kicker' => static::getValue('hero_stage3_kicker', '03 / BEKERJA SENDIRI DI PINGGIR KOLAM'),
            'hero_stage3_title_1' => static::getValue('hero_stage3_title_1', 'Mudah dipakai.'),
            'hero_stage3_title_2' => static::getValue('hero_stage3_title_2', 'Bekerja otomatis.'),
            'hero_stage3_desc' => static::getValue('hero_stage3_desc', 'pH, suhu, kekeruhan, dan aerator tetap terjaga walaupun WiFi kolam mati, tanpa biaya tambahan.'),

            'intro_statement_1' => static::getValue('intro_statement_1', 'Satu kotak kendali pintar'),
            'intro_statement_2' => static::getValue('intro_statement_2', 'menjaga hingga 4 kolam lele,'),
            'intro_statement_3' => static::getValue('intro_statement_3', 'walau WiFi kolam mati,'),
            'intro_statement_4' => static::getValue('intro_statement_4', 'atau hujan badai tengah malam.'),
            'intro_statement_5' => static::getValue('intro_statement_5', 'Alat tetap milik Anda sepenuhnya.'),
            'intro_principle_kicker' => static::getValue('intro_principle_kicker', 'JANJI KAMI'),
            'intro_principle_title' => static::getValue('intro_principle_title', 'Tetap Jalan Tanpa Internet'),
            'intro_desc' => static::getValue('intro_desc', 'Satu kotak kendali untuk 1–4 kolam. Alat ini mengecek sensornya sendiri, menyimpan data saat internet mati, dan mengirim kabar penting lewat WhatsApp. Fungsi utama tetap jalan gratis selamanya, tanpa wajib berlangganan.'),
            'intro_stats' => static::getValue('intro_stats', self::DEFAULT_INTRO_STATS),
            'video_section_title' => static::getValue('video_section_title', 'Siklus 24 jam kolam terpal'),
            'diurnal_phases' => static::getValue('diurnal_phases', self::DEFAULT_DIURNAL_PHASES),

            'pipeline_heading' => static::getValue('pipeline_heading', 'Lima langkah kerja alat'),
            'pipeline_steps' => $pipelineSteps,

            'arch_heading_1' => static::getValue('arch_heading_1', 'Fungsional.'),
            'arch_heading_2' => static::getValue('arch_heading_2', 'Dari desain.'),
            'arch_aside' => static::getValue('arch_aside', 'Enam bagian utama BanyuWening, dari dalam kolam sampai ke WhatsApp di HP Anda. Klik langsung bagian pada model 3D untuk melihat fungsi dan cara kerjanya.'),
            'arch_phases' => static::getValue('arch_phases', self::DEFAULT_ARCH_PHASES),

            'packages_heading' => static::getValue('packages_heading', 'Pilih paket sesuai jumlah kolam'),
            'packages_subtitle' => static::getValue('packages_subtitle', 'Alat jadi milik Anda sepenuhnya. Fungsi utama tetap jalan tanpa biaya langganan.'),
            'packages' => static::getValue('packages', self::DEFAULT_PACKAGES),

            'faq_heading' => static::getValue('faq_heading', 'Pertanyaan yang sering ditanyakan'),
            'faqs' => static::getValue('faqs', self::DEFAULT_FAQS),

            'footer_kicker' => static::getValue('footer_kicker', 'BanyuWening · Pemantau & Penjaga Air Kolam Ikan'),
            'footer_heading' => static::getValue('footer_heading', 'Mari jaga kolam Anda bersama kami.'),
            'developer_team' => static::getValue('developer_team', self::DEFAULT_DEVELOPER_TEAM),
            'contact_email' => static::getValue('contact_email', 'banyuwening@example.id'),
            'contact_phone' => static::getValue('contact_phone', '+62 8566-9548-964'),
            'institution_name' => static::getValue('institution_name', 'Institut Teknologi dan Bisnis PalComTech'),
            'institution_url' => static::getValue('institution_url', 'https://palcomtech.ac.id/'),
            'cta_text' => static::getValue('cta_text', 'Coba langsung cara kerja BanyuWening: lihat bagaimana alat memantau air beberapa kolam dan menyalakan aerator secara otomatis.'),
            'cta_button_text' => static::getValue('cta_button_text', 'Coba Demo'),
            'copyright_text' => static::getValue('copyright_text', '© 2026 BanyuWening · Teknologi Budidaya Ikan untuk Masa Depan Berkelanjutan.'),
            'capabilities' => static::getValue('capabilities', self::DEFAULT_CAPABILITIES),

            // Media (Images & Videos)
            'hero_bg_image' => static::getValue('hero_bg_image', '/pics/aerasi.jpg'),
            'video_url' => static::getValue('video_url', '/pics/kolam-timelapse.webm'),
            'video_poster' => static::getValue('video_poster', '/pics/kolam-timelapse-poster.jpg'),
            'step_1_img' => $stepImages[0],
            'step_2_img' => $stepImages[1],
            'step_3_img' => $stepImages[2],
            'step_4_img' => $stepImages[3],
            'step_5_img' => $stepImages[4],
            'showcase_1_img' => static::getValue('showcase_1_img', '/pics/takeran.jpg'),
            'showcase_2_img' => static::getValue('showcase_2_img', '/pics/esp32.jpg'),
            'showcase_3_img' => static::getValue('showcase_3_img', '/pics/aerasi.jpg'),
            'showcase_4_img' => static::getValue('showcase_4_img', '/pics/ph-meter.jpg'),
            'footer_bg_image' => static::getValue('footer_bg_image', '/pics/takeran.jpg'),
        ];
    }

    /**
     * Simpan banyak setting sekaligus.
     */
    public static function setMany(array $settings): void
    {
        foreach ($settings as $key => $val) {
            static::setValue($key, $val);
        }
    }
}
