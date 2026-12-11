<?php

if (basename(__FILE__) === basename($_SERVER["SCRIPT_FILENAME"] ?? "")) {
    http_response_code(403);
    exit("Forbidden");
}

/**
 * Parafrase rule-based sederhana untuk variasi respons chatbot.
 * Fokus: Bahasa Indonesia, aman untuk teks pendek (1-3 kalimat).
 */
function paraphrase_text(string $text, array $options = []): string
{
    $original = trim($text);
    if ($original === '') {
        return $text;
    }

    $seed = $options['seed'] ?? null;
    if (is_int($seed)) {
        mt_srand($seed);
    }

    $maxVariants = max(1, (int)($options['max_variants'] ?? 1));
    $variants = paraphrase_variants($text, $maxVariants + 3, $options);
    if (empty($variants)) {
        return $text;
    }

    // Jika max_variants = 1, kembalikan salah satu variasi terbaik (bukan yang sama persis bila ada).
    foreach ($variants as $v) {
        if (_para_norm($v) !== _para_norm($original)) {
            return $v;
        }
    }

    return $variants[0];
}

/**
 * Memuat peta sinonim dari tabel synonims (group_id => [words...]) dan mengubahnya
 * menjadi map source => targets untuk kebutuhan parafrase input.
 *
 * @return array<string, array<int, string>>
 */
function load_synonym_replacement_map(PDO $pdo, bool $fallbackToBuiltin = true): array
{
    static $cacheDb = null;
    if (!is_array($cacheDb)) {
        $cacheDb = [];
        try {
            $stmt = $pdo->query("SELECT syn_group, word FROM synonims ORDER BY syn_group ASC, id ASC");
            $rows = $stmt ? $stmt->fetchAll(PDO::FETCH_ASSOC) : [];
        } catch (Throwable $e) {
            $rows = [];
        }

        $groups = [];
        foreach ($rows as $row) {
            $gid = (int)($row['syn_group'] ?? 0);
            $word = trim((string)($row['word'] ?? ''));
            if ($gid <= 0 || $word === '') {
                continue;
            }
            $groups[$gid][] = $word;
        }

        foreach ($groups as $words) {
            $unique = [];
            $seen = [];
            foreach ($words as $w) {
                $w = trim((string)$w);
                if ($w === '') continue;
                $k = _para_norm($w);
                if ($k === '' || isset($seen[$k])) continue;
                $seen[$k] = true;
                $unique[] = $w;
            }
            $n = count($unique);
            if ($n < 2) continue;
            for ($i = 0; $i < $n; $i++) {
                $source = $unique[$i];
                $targets = [];
                for ($j = 0; $j < $n; $j++) {
                    if ($j === $i) continue;
                    $targets[] = $unique[$j];
                }
                if (empty($targets)) continue;
                $sourceKey = mb_strtolower($source, 'UTF-8');
                $cacheDb[$sourceKey] = $targets;
            }
        }
    }

    if (!empty($cacheDb)) {
        return $cacheDb;
    }

    // Fallback jika tabel kosong / belum siap (opsional; dimatikan untuk mode DB-only).
    return $fallbackToBuiltin ? _para_synonym_map() : [];
}

/**
 * Menghasilkan beberapa kandidat parafrase (rule-based).
 *
 * Opsi:
 * - mode: 'response' (default) | 'query_matching' (tanpa template/prefix respons)
 * - synonym_map: map source => targets (untuk sinkronisasi dengan tabel synonims)
 * - seed: int (opsional, untuk determinisme variasi acak)
 * - apply_phrase_rules: bool (default true; di query_matching bisa dimatikan agar DB-synonyms-only)
 */
function paraphrase_variants(string $text, int $limit = 5, array $options = []): array
{
    $original = trim($text);
    if ($original === '' || $limit <= 0) {
        return $original === '' ? [] : [$original];
    }

    $seed = $options['seed'] ?? null;
    if (is_int($seed)) {
        mt_srand($seed);
    }

    $mode = strtolower(trim((string)($options['mode'] ?? 'response')));
    $isQueryMode = in_array($mode, ['query', 'query_matching', 'match'], true);
    $applyPhraseRules = array_key_exists('apply_phrase_rules', $options)
        ? (bool)$options['apply_phrase_rules']
        : !$isQueryMode; // default: respons=ya, query_matching=tidak (lebih aman/DB-synonyms-only)

    $synonymMap = $options['synonym_map'] ?? null;
    if (array_key_exists('synonym_map', $options)) {
        $synonymMap = is_array($options['synonym_map']) ? $options['synonym_map'] : [];
    } elseif (!is_array($synonymMap) || empty($synonymMap)) {
        $synonymMap = _para_synonym_map();
    }

    $sentences = _para_split_sentences($original);
    if (empty($sentences)) {
        $sentences = [$original];
    }

    $candidates = [];
    $candidates[] = $original;
    $candidates[] = _para_join_sentences(array_map(static function (string $s) use ($synonymMap): string {
        return _para_apply_replacements($s, false, 0, $synonymMap);
    }, $sentences));

    if ($applyPhraseRules) {
        $candidates[] = _para_join_sentences(array_map('_para_apply_phrase_rules', $sentences));
        $candidates[] = _para_join_sentences(array_map(static function (string $s) use ($synonymMap): string {
            return _para_apply_phrase_rules(_para_apply_replacements($s, false, 0, $synonymMap));
        }, $sentences));
    }

    // Variasi urutan kalimat jika lebih dari 1 kalimat (tetap konservatif)
    if (!$isQueryMode && count($sentences) > 1) {
        $reordered = $sentences;
        $first = array_shift($reordered);
        $reordered[] = $first;
        $candidates[] = _para_join_sentences(array_map(static function (string $s) use ($synonymMap): string {
            return _para_apply_replacements($s, false, 0, $synonymMap);
        }, $reordered));
    }

    // Variasi template ringan (prefix/suffix) hanya untuk mode respons.
    if (!$isQueryMode) {
        $templates = [
            '%s',
            'Baik. %s',
            'Silakan diperhatikan. %s',
            'Sebagai informasi, %s',
        ];

        $base = _para_join_sentences(array_map(static function (string $s) use ($synonymMap, $applyPhraseRules): string {
            $t = _para_apply_replacements($s, false, 0, $synonymMap);
            return $applyPhraseRules ? _para_apply_phrase_rules($t) : $t;
        }, $sentences));

        foreach ($templates as $tpl) {
            $candidates[] = _para_finalize_template($tpl, $base);
        }
    }

    // Variasi sinonim acak per kandidat
    $randomRounds = $isQueryMode ? 3 : 6;
    for ($i = 0; $i < $randomRounds; $i++) {
        $candidates[] = _para_join_sentences(array_map(static function (string $s) use ($i, $synonymMap, $applyPhraseRules): string {
            $s = _para_apply_replacements($s, true, $i, $synonymMap);
            if ($applyPhraseRules) {
                $s = _para_apply_phrase_rules($s);
            }
            return $s;
        }, $sentences));
    }

    // Bersihkan, dedupe, dan pertahankan yang berbeda/valid
    $out = [];
    $seen = [];
    foreach ($candidates as $cand) {
        $cand = _para_cleanup($cand);
        if ($cand === '') {
            continue;
        }
        $key = _para_norm($cand);
        if (isset($seen[$key])) {
            continue;
        }
        $seen[$key] = true;
        $out[] = $cand;
        if (count($out) >= $limit) {
            break;
        }
    }

    // Pastikan original ada di urutan awal jika tidak ada variasi lain
    if (empty($out)) {
        $out[] = $original;
    }

    return array_values($out);
}

function _para_split_sentences(string $text): array
{
    $text = trim(preg_replace('/\s+/u', ' ', $text) ?? $text);
    if ($text === '') {
        return [];
    }

    $parts = preg_split('/(?<=[.!?])\s+/u', $text);
    if (!is_array($parts) || empty($parts)) {
        return [$text];
    }

    $parts = array_values(array_filter(array_map('trim', $parts), static fn($s) => $s !== ''));
    return $parts ?: [$text];
}

function _para_join_sentences(array $sentences): string
{
    $sentences = array_values(array_filter(array_map(static function ($s) {
        return _para_cleanup((string)$s);
    }, $sentences), static fn($s) => $s !== ''));

    return trim(implode(' ', $sentences));
}

function _para_apply_replacements(string $sentence, bool $randomize = false, int $salt = 0, ?array $map = null): string
{
    $result = $sentence;
    if (!is_array($map) || empty($map)) {
        $map = _para_synonym_map();
    }

    // Ganti frasa lebih panjang dulu agar tidak bentrok dengan kata tunggal.
    $sources = array_keys($map);
    usort($sources, static function ($a, $b): int {
        return mb_strlen((string)$b, 'UTF-8') <=> mb_strlen((string)$a, 'UTF-8');
    });

    foreach ($sources as $source) {
        $targets = $map[$source] ?? [];
        if (!is_array($targets) || empty($targets)) {
            continue;
        }
        $source = (string)$source;
        if (trim($source) === '') {
            continue;
        }
        $pattern = '/\b' . preg_quote($source, '/') . '\b/iu';
        if (!preg_match($pattern, $result)) {
            continue;
        }

        // Filter target kosong/duplikat dan hindari mengganti dengan kata yang sama.
        $cleanTargets = [];
        $seenTargets = [];
        $sourceNorm = _para_norm($source);
        foreach ($targets as $t) {
            $t = trim((string)$t);
            if ($t === '') continue;
            $k = _para_norm($t);
            if ($k === '' || isset($seenTargets[$k]) || $k === $sourceNorm) continue;
            $seenTargets[$k] = true;
            $cleanTargets[] = $t;
        }
        if (empty($cleanTargets)) {
            continue;
        }

        if ($randomize) {
            $idx = ($salt + mb_strlen($source, 'UTF-8') + mb_strlen($result, 'UTF-8')) % count($cleanTargets);
            $replacement = $cleanTargets[$idx];
        } else {
            $hash = crc32(mb_strtolower($source . '|' . $result, 'UTF-8'));
            $replacement = $cleanTargets[$hash % count($cleanTargets)];
        }

        $result = preg_replace_callback($pattern, function (array $m) use ($replacement) {
            return _para_match_case($replacement, $m[0]);
        }, $result, 1) ?? $result;
    }

    return _para_cleanup($result);
}

function _para_apply_phrase_rules(string $sentence): string
{
    $s = trim($sentence);

    $rules = [
        '/\bsegera hubungi\b/iu' => 'langsung hubungi',
        '/\bhubungi\b/iu' => 'kontak',
        '/\bjika terjadi\b/iu' => 'apabila terjadi',
        '/\bjika\b/iu' => 'apabila',
        '/\banda dapat\b/iu' => 'Anda bisa',
        '/\banda bisa\b/iu' => 'Anda dapat',
        '/\bdapat\b/iu' => 'bisa',
        '/\btidak dapat\b/iu' => 'tidak bisa',
        '/\bsilakan\b/iu' => 'mohon',
        '/\bmohon\b/iu' => 'silakan',
        '/\bsebaiknya\b/iu' => 'disarankan',
        '/\bdisarankan\b/iu' => 'sebaiknya',
        '/\bgunakan\b/iu' => 'pakai',
        '/\bpakai\b/iu' => 'gunakan',
        '/\buntuk\b/iu' => 'guna',
        '/\bperlu\b/iu' => 'butuh',
        '/\bbutuh\b/iu' => 'perlu',
        '/\bpastikan\b/iu' => 'pastikan',
    ];

    foreach ($rules as $pattern => $replacement) {
        $new = preg_replace_callback($pattern, function (array $m) use ($replacement) {
            return _para_match_case($replacement, $m[0]);
        }, $s, 1);
        if (is_string($new) && $new !== $s) {
            $s = $new;
            // stop after a few changes by chance of naturalness; keep simple
        }
    }

    // Penyesuaian kecil untuk "guna" yang kadang kurang natural di awal kalimat
    $s = preg_replace('/^Guna\b/u', 'Untuk', $s) ?? $s;
    $s = preg_replace('/^guna\b/u', 'untuk', $s) ?? $s;

    return _para_cleanup($s);
}

function _para_finalize_template(string $template, string $text): string
{
    $text = _para_cleanup($text);
    if ($text === '') {
        return $text;
    }

    // Hindari double prefix jika sudah ada
    $lower = mb_strtolower($text, 'UTF-8');
    if (str_starts_with($template, 'Baik. ') && str_starts_with($lower, 'baik')) {
        return $text;
    }
    if (str_starts_with($template, 'Sebagai informasi, ') && str_starts_with($lower, 'sebagai informasi')) {
        return $text;
    }

    $embedded = $text;
    // Jika template menyambung kalimat dengan koma, turunkan huruf awal.
    // Jika template memulai kalimat baru (". "), pertahankan kapitalisasi.
    if ($template !== '%s' && preg_match('/,\s*$/', $template)) {
        $first = mb_substr($embedded, 0, 1, 'UTF-8');
        $rest = mb_substr($embedded, 1, null, 'UTF-8');
        $embedded = mb_strtolower($first, 'UTF-8') . $rest;
    }

    $out = sprintf($template, $embedded);
    return _para_cleanup($out);
}

function _para_cleanup(string $text): string
{
    $t = trim($text);
    $t = preg_replace('/\s+/u', ' ', $t) ?? $t;
    $t = preg_replace('/\s+([,.!?])/u', '$1', $t) ?? $t;
    $t = preg_replace('/([!?.,]){2,}/u', '$1', $t) ?? $t;

    // kapitalisasi awal kalimat sederhana
    if ($t !== '') {
        $first = mb_substr($t, 0, 1, 'UTF-8');
        $rest = mb_substr($t, 1, null, 'UTF-8');
        $t = mb_strtoupper($first, 'UTF-8') . $rest;
    }

    // pastikan kalimat diakhiri tanda baca jika aslinya berupa pernyataan/instruksi
    if ($t !== '' && !preg_match('/[.!?]$/u', $t)) {
        $t .= '.';
    }

    // rapikan spasi sebelum titik setelah template
    $t = str_replace(' .', '.', $t);
    return trim($t);
}

function _para_norm(string $text): string
{
    $t = mb_strtolower(trim($text), 'UTF-8');
    $t = preg_replace('/[^\p{L}\p{N}\s]/u', ' ', $t) ?? $t;
    $t = preg_replace('/\s+/u', ' ', $t) ?? $t;
    return trim($t);
}

function _para_match_case(string $replacement, string $original): string
{
    if ($original === '') {
        return $replacement;
    }

    $first = mb_substr($original, 0, 1, 'UTF-8');
    $isUpper = $first !== mb_strtolower($first, 'UTF-8') && $first === mb_strtoupper($first, 'UTF-8');
    if ($isUpper) {
        return mb_strtoupper(mb_substr($replacement, 0, 1, 'UTF-8'), 'UTF-8') . mb_substr($replacement, 1, null, 'UTF-8');
    }

    return $replacement;
}

function _para_synonym_map(): array
{
    // Kamus kecil: source => alternatif (jangan masukkan source yang sama dengan target)
    return [
        'halo' => ['hai', 'salam'],
        'hai' => ['halo', 'salam'],
        'terima kasih' => ['terima kasih banyak', 'makasih'],
        'makasih' => ['terima kasih'],
        'sakit' => ['kurang sehat', 'sakit'],
        'segera' => ['lekas', 'langsung'],
        'hubungi' => ['kontak', 'hubungi'],
        'dokter hewan' => ['dokter hewan', 'tenaga medis hewan'],
        'petugas' => ['petugas', 'petugas terkait'],
        'hindari' => ['jangan', 'hindari'],
        'berikan' => ['berikan', 'kasih'],
        'obat' => ['obat', 'obat-obatan'],
        'tanpa' => ['tanpa', 'tanpa terlebih dahulu'],
        'arahan' => ['petunjuk', 'arahan'],
        'dugaan' => ['kemungkinan', 'dugaan'],
        'penyakit' => ['penyakit', 'gangguan kesehatan'],
        'menular' => ['menular', 'mudah menular'],
        'batasi' => ['batasi', 'kurangi'],
        'kontak' => ['kontak', 'sentuhan'],
        'ternak' => ['ternak', 'hewan ternak'],
        'orang' => ['orang', 'orang lain'],
        'penting' => ['penting', 'utama'],
        'gejala' => ['gejala', 'tanda'],
        'periksa' => ['periksa', 'cek'],
        'cek' => ['periksa', 'cek'],
        'saran' => ['saran', 'anjuran'],
        'anjuran' => ['anjuran', 'saran'],
        'informasi' => ['informasi', 'keterangan'],
        'keterangan' => ['keterangan', 'informasi'],
        'masalah' => ['masalah', 'kendala'],
        'kendala' => ['kendala', 'masalah'],
        'bisa' => ['bisa', 'dapat'],
        'dapat' => ['dapat', 'bisa'],
        'gunakan' => ['gunakan', 'pakai'],
        'pakai' => ['pakai', 'gunakan'],
        'sebaiknya' => ['sebaiknya', 'disarankan'],
        'disarankan' => ['disarankan', 'sebaiknya'],
    ];
}
