<?php
// Koneksi ke SQLite menggunakan PDO
$pdo = new PDO('sqlite:../sdrbot.db');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$name = 'sdr.admin';
$realName = 'SDR Admin';
$email = 'admin.bot@sudira.id';
$plainPassword = '5m4127@5d12#';
$role = 'adm';

// 1. Hash password (gunakan PASSWORD_ARGON2ID atau PASSWORD_DEFAULT)
$hashedPassword = password_hash($plainPassword, PASSWORD_ARGON2ID);

// 2. Simpan ke SQLite menggunakan Prepared Statement (mencegah SQL Injection)
$stmt = $pdo->prepare("
    INSERT INTO users (name, real_name, password, email, role) 
    VALUES (:name, :real_name, :password, :email, :role)
");

$stmt->execute([
    ':name'      => $name,
    ':real_name' => $realName,
    ':password'  => $hashedPassword,
    ':email'     => $email,
    ':role'      => $role
]);
