# pipelines

Data downloaders and model-development pipelines. All Python — `data/`
scripts are `uv run --script` single files; `python/` holds uv projects
(`<name>-pipeline`, src layout, pytest, Makefile), mirroring the
`ploras/packages/pipelines` conventions.

| Path      | Contents                                                         |
| --------- | ---------------------------------------------------------------- |
| `data/`   | `download.py` — chess.com public-API archive fetcher by username |
| `python/` | `chess-arena/` — ONNX-vs-ONNX match series;                      |
| `python/` | `chess-bot/` — player archives → policy model → ONNX bot;        |

Downloaded game archives land in `data/players/<username>/` (gitignored —
re-fetch with `download.py`, never commit).

## 2800 Players

| No. | Name                   | Chess.com username               | Birthdate  | Country       | Previous Country | Peak (FIDE) | Peak (Live) | World Champion?          |
| --- | ---------------------- | -------------------------------- | ---------- | ------------- | ---------------- | ----------- | ----------- | ------------------------ |
| 01  | Magnus Carlsen         | [MagnusCarlsen][magnuscarlsen]   | 1990-11-30 | Norway        |                  | 2882        | 2889.2      | World Champion (Classic) |
| 02  | Garry Kasparov         | [GarryKasparov][garrykasparov]   | 1963-04-13 | Russia        | Soviet Union     | 2851        | 2856.7      | World Champion (Classic) |
| 03  | Fabiano Caruana        | [FabianoCaruana][fabianocaruana] | 1992-07-30 | United States | Italy            | 2844        | 2851.3      | -                        |
| 04  | Levon Aronian          | [LevonAronian][levonaronian]     | 1982-04-06 | United States | Armenia, Germany | 2830        | 2835.5      | World Cup Winner         |
| 05  | Wesley So              | [GMWSO][gmwso]                   | 1993-10-10 | United States | Philippines      | 2822        | 2824.5      | World Fisher Champion    |
| 06  | Shakhriyar Mamedyarov  | [Azerichess][azerichess]         | 1985-08-12 | Azerbaijan    |                  | 2820        | 2826.2      | World Rapid Champion     |
| 07  | Maxime Vachier-Lagrave | [LyonBeast][lyonbeast]           | 1991-01-21 | France        |                  | 2819        | 2819.3      | World Blitz Champion     |
| 08  | Viswanathan Anand      | [TheVish][thevish]               | 1969-12-11 | India         |                  | 2817        | 2820.7      | World Champion (Classic) |
| 09  | Vladimir Kramnik       | [Kramnik_Vladimir][kramnik]      | 1975-06-25 | Russia        | Soviet Union     | 2817        | 2817.8      | World Champion (Classic) |
| 10  | Veselin Topalov        | [VESELINTOPALOV359][topalov]     | 1975-03-15 | Bulgaria      |                  | 2816        | 2826.5      | FIDE Champion (Classic)  |
| 11  | Hikaru Nakamura        | [Hikaru][hikaru]                 | 1987-12-22 | United States | Japan            | 2816        | 2819.0      | World Fisher Champion    |
| 12  | Ding Liren             | [Chefshouse][dingliren]          | 1992-03-24 | China         |                  | 2816        | 2816.9      | World Champion (Classic) |
| 13  | Alexander Grischuk     | [Grischuk][grischuk]             | 1983-10-31 | Russia        |                  | 2810        | 2813.6      | World Blitz Champion     |
| 14  | Alireza Firouzja       | [Firouzja2003][firouzja]         | 2003-06-18 | France        | Iran             | 2804        | 2804.0      | -                        |
| 15  | Arjun Erigaisi         | [GHANDEEVAM2003][erigaisi]       | 2003-09-08 | India         |                  | 2801        | 2802.1      | -                        |
| 16  | Anish Giri             | [AnishGiri][anishgiri]           | 1994-07-07 | Netherlands   | Russia           | 2798        | 2802.8      | -                        |

Peak (FIDE): highest official FIDE rating. Peak (Live): highest live rating
tracked by 2700chess.com (see [LIVE rating records](http://www.perpetualcheck.com/rang/record.php)).

### Teams by Continents/Countries

| Seed | Asia                               | Europe                                  | Russia                                  | United States                                    |
| ---- | ---------------------------------- | --------------------------------------- | --------------------------------------- | ------------------------------------------------ |
| 1    | [TheVish][thevish] (India)         | [MagnusCarlsen][magnuscarlsen] (Norway) | [GarryKasparov][garrykasparov] (Russia) | [FabianoCaruana][fabianocaruana] (United States) |
| 2    | [Chefshouse][dingliren] (China)    | [Azerichess][azerichess] (Azerbaijan)   | [Kramnik_Vladimir][kramnik] (Russia)    | [LevonAronian][levonaronian] (United States)     |
| 3    | [GHANDEEVAM2003][erigaisi] (India) | [LyonBeast][lyonbeast] (France)         | [Grischuk][grischuk] (Russia)           | [GMWSO][gmwso] (United States)                   |
| 4    | [Firouzja2003][firouzja] (France)  | [VESELINTOPALOV359][topalov] (Bulgaria) | [AnishGiri][anishgiri] (Netherlands)    | [Hikaru][hikaru] (United States)                 |
| Avg  | **2809.5**                         | **2834.3**                              | **2819.0**                              | **2828.0**                                       |

Columns are continental seeding pods; players may be seeded under a previous
country to balance (e.g. Firouzja under Asia via Iran, Giri under Russia).

### Teams by Generations

| Seed | 1960–1970                             | 1980                                | 1990                                    | 1990-2000                         |
| ---- | ------------------------------------- | ----------------------------------- | --------------------------------------- | --------------------------------- |
| 1    | [GarryKasparov][garrykasparov] (1963) | [LevonAronian][levonaronian] (1982) | [MagnusCarlsen][magnuscarlsen] (1990)   | [GMWSO][gmwso] (1993)             |
| 2    | [TheVish][thevish] (1969)             | [Azerichess][azerichess] (1985)     | [FabianoCaruana][fabianocaruana] (1992) | [Firouzja2003][firouzja] (2003)   |
| 3    | [Kramnik_Vladimir][kramnik] (1975)    | [Hikaru][hikaru] (1987)             | [LyonBeast][lyonbeast] (1991)           | [GHANDEEVAM2003][erigaisi] (2003) |
| 4    | [VESELINTOPALOV359][topalov] (1975)   | [Grischuk][grischuk] (1983)         | [Chefshouse][dingliren] (1992)          | [AnishGiri][anishgiri] (1994)     |
| Avg  | **2800.3**                            | **2819.0**                          | **2840.3**                              | **2806.3**                        |

### Teams by Rating (Snake Draft)

Snake draft by Peak (FIDE), strongest first.

| Seed | Team A                                | Team B                                | Team C                                  | Team D                              |
| ---- | ------------------------------------- | ------------------------------------- | --------------------------------------- | ----------------------------------- |
| 1    | [MagnusCarlsen][magnuscarlsen] (1990) | [GarryKasparov][garrykasparov] (1963) | [FabianoCaruana][fabianocaruana] (1992) | [LevonAronian][levonaronian] (1982) |
| 2    | [TheVish][thevish] (1969)             | [LyonBeast][lyonbeast] (1991)         | [Azerichess][azerichess] (1985)         | [GMWSO][gmwso] (1993)               |
| 3    | [Kramnik_Vladimir][kramnik] (1975)    | [VESELINTOPALOV359][topalov] (1975)   | [Hikaru][hikaru] (1987)                 | [Chefshouse][dingliren] (1992)      |
| 4    | [AnishGiri][anishgiri] (1994)         | [GHANDEEVAM2003][erigaisi] (2003)     | [Firouzja2003][firouzja] (2003)         | [Grischuk][grischuk] (1983)         |
| Avg  | **2828.5**                            | **2821.8**                            | **2821.0**                              | **2819.5**                          |

### Teams by World Champion Titles

| Seed | World Champion (Classic)              | FIDE Champion / World Cup / Fischer Random | World Rapid/Blitz                     | No title                                |
| ---- | ------------------------------------- | ------------------------------------------ | ------------------------------------- | --------------------------------------- |
| 1    | [GarryKasparov][garrykasparov] (1963) | [LevonAronian][levonaronian] (1982)        | [MagnusCarlsen][magnuscarlsen] (1990) | [FabianoCaruana][fabianocaruana] (1992) |
| 2    | [TheVish][thevish] (1969)             | [GMWSO][gmwso] (1993)                      | [Azerichess][azerichess] (1985)       | [Firouzja2003][firouzja] (2003)         |
| 3    | [Kramnik_Vladimir][kramnik] (1975)    | [Hikaru][hikaru] (1987)                    | [LyonBeast][lyonbeast] (1991)         | [GHANDEEVAM2003][erigaisi] (2003)       |
| 4    | [Chefshouse][dingliren] (1992)        | [VESELINTOPALOV359][topalov] (1975)        | [Grischuk][grischuk] (1983)           | [AnishGiri][anishgiri] (1994)           |
| Avg  | **2825.3**                            | **2821.0**                                 | **2832.8**                            | **2811.8**                              |

### Brackets

Single elimination, seeded by Peak (FIDE). Top seeds are placed in opposite
halves so seeds 1 and 2 can only meet in the final.

```txt
ROUND OF 16                         QUARTERFINALS       SEMIFINALS            FINAL
───────────────────────────────────────────────────────────────────────────────────
1 Carlsen    - 16 Giri              ┐
8 Anand      - 9 Kramnik            ┴──► QF1            ┐
5 So         - 12 Ding              ┐                   │
4 Aronian    - 13 Grischuk          ┴──► QF2            ┴──► SF1         ┐
3 Caruana    - 14 Firouzja          ┐                                    │
6 Mamedyarov - 11 Nakamura          ┴──► QF3            ┐                │
7 MVL        - 10 Topalov           ┐                   │                │
2 Kasparov   - 15 Erigaisi          ┴──► QF4            ┴──► SF2         ┴──► FINAL
```

[magnuscarlsen]: https://www.chess.com/member/MagnusCarlsen
[garrykasparov]: https://www.chess.com/member/GarryKasparov
[fabianocaruana]: https://www.chess.com/member/FabianoCaruana
[levonaronian]: https://www.chess.com/member/LevonAronian
[gmwso]: https://www.chess.com/member/GMWSO
[azerichess]: https://www.chess.com/member/Azerichess
[lyonbeast]: https://www.chess.com/member/LyonBeast
[thevish]: https://www.chess.com/member/TheVish
[kramnik]: https://www.chess.com/member/Kramnik_Vladimir
[topalov]: https://www.chess.com/member/VESELINTOPALOV359
[hikaru]: https://www.chess.com/member/Hikaru
[dingliren]: https://www.chess.com/member/Chefshouse
[grischuk]: https://www.chess.com/member/Grischuk
[firouzja]: https://www.chess.com/member/Firouzja2003
[erigaisi]: https://www.chess.com/member/GHANDEEVAM2003
[anishgiri]: https://www.chess.com/member/AnishGiri
