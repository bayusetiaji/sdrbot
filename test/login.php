<?php
$loginEmail = 'admin.bot@sudira.id';
$inputPassword = '5m4127@5d12#';

// koneksi
$pdo = new PDO('sqlite:../sdrbot.db');

// 1. Ambil hash password dari database berdasarkan email
$stmt = $pdo->prepare("SELECT id, name, password FROM users WHERE email = :email LIMIT 1");
$stmt->execute([':email' => $loginEmail]);
$user = $stmt->fetch(PDO::FETCH_ASSOC);

// 2. Cocokkan password input dengan hash di database
if ($user && password_verify($inputPassword, $user['password'])) {
    // Opsional: Perbarui hash secara otomatis jika standar keamanan PHP meningkat
    if (password_needs_rehash($user['password'], PASSWORD_ARGON2ID)) {
        $newHash = password_hash($inputPassword, PASSWORD_ARGON2ID);
        $updateStmt = $pdo->prepare("UPDATE users SET password = :password WHERE id = :id");
        $updateStmt->execute([':password' => $newHash, ':id' => $user['id']]);
    }

    echo "Login berhasil! Selamat datang, " . htmlspecialchars($user['name']);
} else {
    echo "Email atau password salah.";
}
