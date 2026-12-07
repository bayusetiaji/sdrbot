<?php
// test qna functions

require_once("../inc/funcs.php");

$pdo = new PDO("sqlite:../sdrbot.db");
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

$tid = 1;

while(true) {
    $input = readline("Me: ");

    if($input === "") continue;
    if($input === "/exit") exit(0);

    $response = get_response($pdo, $input, $tid);
    echo "$response\n";
}