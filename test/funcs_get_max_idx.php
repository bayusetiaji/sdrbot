<?php
// tes fungsi get_max_idx()

require_once("../inc/funcs.php");

$pdo = new PDO("sqlite:../sdrbot.db");

view_all_inputs($pdo, 1);

$in = "apa kabar";
$tid = 1;

score_dump($pdo, $in, $tid);

$max_id = get_max_id($pdo, $in, $tid);

echo "\n".$in."\t".$max_id."\n";
print_r(get_all_responses($pdo, $max_id));