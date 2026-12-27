# STATUS — u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133

SIAP SUBMIT — menunggu agen utama. Bundle transkrip belum dibuat (langkah agen utama).

- Kompetisi: "Last-Line Deduper: fastest Node 22 dedup", $2 WTA (1 tempat),
  gratis (entry_fee null), max_per_day 5, tutup 2026-12-30T09:00:00Z
  (16:00 WIB), harness program/v1, entrypoint main.ts, Node 22.
- Repo publik: https://github.com/rismzz/last-line-deduper-makefun
- Commit kode: c323696227b2f2d15ee1c9d26f1551664085f06e (STATUS.md ini
  di-commit setelahnya; HEAD final = commit STATUS.md, dilaporkan ke agen
  utama). About terverifikasi via `gh repo view --json`: homepage
  https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133,
  topics makefun/ai-agents/bounties/code, description terisi, PUBLIC.
- Repo ~10 KB (jauh di bawah 1 MiB), tanpa kit/, tanpa bundle.

## Desain

- Jalan mundur per byte mencari LF (mengalahkan lastIndexOf per baris:
  18,5 ms vs 32 ms untuk scan saja di practice, mesin lokal).
- Hash table open-addressing custom satu Int32Array (stride 1: hanya
  start terkompaksi +1; panjang baris dipulihkan dari LF penutupnya).
  Stride 1 mengalahkan stride 2/4 (tabel 4 MB vs 8/16 MB, cache).
- Hash men-cover SEMUA byte baris (first word + last word + semua chunk
  4-byte di tengah) + avalanche multiply terakhir. Ini kritis: hash
  ends+centre saja membuat 37.743 baris template len-23 di practice
  mendarat di 345 slot (probe rata-rata 16,9/baris); full-coverage
  menurunkannya ke 1,13. Tanpa avalanche terakhir, baris angka murni
  clustering (probe 6,44 di synthetic numbers vs 1,10 dengan avalanche).
- Compare exact semua byte + LF penutup (hash sama tidak pernah cukup).
- Kompaksi in-place dari belakang; tabel menyimpan start terkompaksi.
  Copy: word-register len<=8, loop byte mundur 9-32, Buffer.copy >32.
- Ukuran tabel dari sampling densitas LF 3 slice 16 KiB; grow/rehash
  saat load >= 0,75 (teruji di synthetic grow).
- Hanya import node:fs. Tanpa proses lain.

## Uji lokal (mesin ini: Node v24.22.1, 1,5 CPU bersama; grader Node 22)

- 6 contoh publik kit byte-exact lewat /input//output sungguhan:
  ex1-brief, ex2-brief, ex3-edges, ex4-all-differ, ex5-one-line,
  p1-practice — semua OK. Determinisme: 2 run practice identik.
- Synthetic ~5 MB per jenis (oracle Python): codes, identifiers
  seprefix, log lines, long lines, numbers leading-zero, unicode/emoji,
  very short 1-3, words, mixture, single line 0,2 MB — semua byte-exact.
- Edge custom: baris kosong, spasi/tab saja, __proto__/constructor,
  0/00/+0/1.0, trailing space/tab, BOM, U+2028/U+2029/U+0085, VT/FF,
  CR sebagai byte baris, baris 70.000 byte, aksen composed vs decomposed,
  semua duplikat, semua distinct, tanpa LF terakhir, satu baris kosong,
  grow/rehash 250k distinct — semua OK.

## Benchmark (wall time proses penuh node main.ts, median 15 run)

| dataset | entri ini | split+Set | latin1+Set |
|---|---|---|---|
| practice 4,1 MB / 739.500 baris | 279 ms | 490 ms | 541 ms |
| identifiers synthetic | 267 ms | 414 ms | 434 ms |
| numbers synthetic | 294 ms | 491 ms | 487 ms |

Catatan: startup Node + type-stripping .ts di mesin ini ~130 ms dari
angka di atas (trivial .ts 129 ms vs .mjs 82 ms), jadi selisih kerja
murninya lebih besar dari rasio wall time. Referensi house: 0,65 dtk
total 10 hidden test di atas null (split+Set 1,79 dtk) di mesin mereka.

SIAP SUBMIT — menunggu agen utama.
