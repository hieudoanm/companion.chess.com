# pipelines

Data downloaders and model-development pipelines. All Python — `data/`
scripts are `uv run --script` single files; `python/` holds uv projects
(`<name>-pipeline`, src layout, pytest, Makefile), mirroring the
`ploras/packages/pipelines` conventions.

| Path      | Contents                                                                  |
| --------- | ------------------------------------------------------------------------- |
| `data/`   | `games/` — chess.com archive fetcher; `titles/` — titled-player collector |
| `python/` | `chess-arena/` — ONNX-vs-ONNX match series;                               |
| `python/` | `chess-bot/` — player archives → policy model → ONNX bot;                 |

Downloaded game archives land in `data/games/players/<username>/` (gitignored —
re-fetch with `download.py`, never commit).

## 2800 Players

| No. | Name                   | Chess.com username               | Birthdate  | Country       | Previous Country | Peak (FIDE) | Peak (Live) |
| --- | ---------------------- | -------------------------------- | ---------- | ------------- | ---------------- | ----------- | ----------- |
| 01  | Magnus Carlsen         | [MagnusCarlsen][magnuscarlsen]   | 1990-11-30 | Norway        |                  | 2882        | 2889.2      |
| 02  | Garry Kasparov         | [GarryKasparov][garrykasparov]   | 1963-04-13 | Russia        | Soviet Union     | 2851        | 2856.7      |
| 03  | Fabiano Caruana        | [FabianoCaruana][fabianocaruana] | 1992-07-30 | United States | Italy            | 2844        | 2851.3      |
| 04  | Levon Aronian          | [LevonAronian][levonaronian]     | 1982-04-06 | United States | Armenia, Germany | 2830        | 2835.5      |
| 05  | Wesley So              | [GMWSO][gmwso]                   | 1993-10-10 | United States | Philippines      | 2822        | 2824.5      |
| 06  | Shakhriyar Mamedyarov  | [Azerichess][azerichess]         | 1985-08-12 | Azerbaijan    |                  | 2820        | 2826.2      |
| 07  | Maxime Vachier-Lagrave | [LyonBeast][lyonbeast]           | 1991-01-21 | France        |                  | 2819        | 2819.3      |
| 08  | Viswanathan Anand      | [TheVish][thevish]               | 1969-12-11 | India         |                  | 2817        | 2820.7      |
| 09  | Vladimir Kramnik       | [Kramnik_Vladimir][kramnik]      | 1975-06-25 | Russia        | Soviet Union     | 2817        | 2817.8      |
| 10  | Veselin Topalov        | [VESELINTOPALOV359][topalov]     | 1975-03-15 | Bulgaria      |                  | 2816        | 2826.5      |
| 11  | Hikaru Nakamura        | [Hikaru][hikaru]                 | 1987-12-22 | United States | Japan            | 2816        | 2819.0      |
| 12  | Ding Liren             | [Chefshouse][dingliren]          | 1992-03-24 | China         |                  | 2816        | 2816.9      |
| 13  | Alexander Grischuk     | [Grischuk][grischuk]             | 1983-10-31 | Russia        |                  | 2810        | 2813.6      |
| 14  | Alireza Firouzja       | [Firouzja2003][firouzja]         | 2003-06-18 | France        | Iran             | 2804        | 2804.0      |
| 15  | Arjun Erigaisi         | [GHANDEEVAM2003][erigaisi]       | 2003-09-08 | India         |                  | 2801        | 2802.1      |
| 16  | Anish Giri             | [AnishGiri][anishgiri]           | 1994-07-07 | Netherlands   | Russia           | 2798        | 2802.8      |

### World Championship Titles

| No. | Name                   | World Champion                   | FIDE World Champion | World Rapid Champion                   | World Blitz Champion                 | World Cup      | World Chess960 Championship | Total |
| --- | ---------------------- | -------------------------------- | ------------------- | -------------------------------------- | ------------------------------------ | -------------- | --------------------------- | ----- |
| 01  | Magnus Carlsen         | 5 (2013, 2014, 2016, 2021, 2023) | -                   | 6 (2014, 2015, 2019, 2022, 2023, 2025) | 9 (2009, 2014, 2017–2019, 2022–2025) | 1 (2023)       | 1 (2026)                    | 22    |
| 02  | Viswanathan Anand      | 4 (2000, 2007, 2012, 2013)       | -                   | 2 (2003, 2017)                         | -                                    | 2 (2000, 2002) | -                           | 8     |
| 03  | Garry Kasparov         | 4 (1985, 1990, 1993, 1995)       | -                   | -                                      | -                                    | -              | -                           | 4     |
| 04  | Vladimir Kramnik       | 3 (2000, 2004, 2006)             | -                   | -                                      | -                                    | 1 (2013)       | -                           | 4     |
| 05  | Levon Aronian          | -                                | -                   | -                                      | 1 (2010)                             | 2 (2005, 2017) | -                           | 3     |
| 06  | Alexander Grischuk     | -                                | -                   | -                                      | 3 (2006, 2012, 2015)                 | -              | -                           | 3     |
| 07  | Ding Liren             | 1 (2023)                         | -                   | -                                      | -                                    | -              | -                           | 1     |
| 08  | Veselin Topalov        | -                                | 1 (2005)            | -                                      | -                                    | -              | -                           | 1     |
| 09  | Shakhriyar Mamedyarov  | -                                | -                   | 1 (2013)                               | -                                    | -              | -                           | 1     |
| 10  | Maxime Vachier-Lagrave | -                                | -                   | -                                      | 1 (2021)                             | -              | -                           | 1     |
| 11  | Wesley So              | -                                | -                   | -                                      | -                                    | -              | 1 (2019)                    | 1     |
| 12  | Hikaru Nakamura        | -                                | -                   | -                                      | -                                    | -              | 1 (2022)                    | 1     |
| 13  | Fabiano Caruana        | -                                | -                   | -                                      | -                                    | -              | -                           | -     |
| 14  | Alireza Firouzja       | -                                | -                   | -                                      | -                                    | -              | -                           | -     |
| 15  | Arjun Erigaisi         | -                                | -                   | -                                      | -                                    | -              | -                           | -     |
| 16  | Anish Giri             | -                                | -                   | -                                      | -                                    | -              | -                           | -     |

Titles counted per player: World Champion = undisputed/classical titles
(Anand's 2000 title counted here); FIDE World Champion = FIDE-only titles
from the 1993–2006 split (Topalov 2005); World Cup includes the 2000/2002
formats; Chess960 counts official FIDE titles only (So 2019, Nakamura
2022, Carlsen 2026 — unofficial matches excluded).

Peak (FIDE): highest official FIDE rating. Peak (Live): highest live rating
tracked by 2700chess.com (see [LIVE rating records](http://www.perpetualcheck.com/rang/record.php)).

### Teams by Continents/Countries

| Seed | Asia                               | Europe                                  | Russia                                  | United States                                    |
| ---- | ---------------------------------- | --------------------------------------- | --------------------------------------- | ------------------------------------------------ |
| 1    | [TheVish][thevish] (India)         | [MagnusCarlsen][magnuscarlsen] (Norway) | [GarryKasparov][garrykasparov] (Russia) | [FabianoCaruana][fabianocaruana] (United States) |
| 2    | [Chefshouse][dingliren] (China)    | [VESELINTOPALOV359][topalov] (Bulgaria) | [Kramnik_Vladimir][kramnik] (Russia)    | [LevonAronian][levonaronian] (United States)     |
| 3    | [Firouzja2003][firouzja] (France)  | [Azerichess][azerichess] (Azerbaijan)   | [Grischuk][grischuk] (Russia)           | [GMWSO][gmwso] (United States)                   |
| 4    | [GHANDEEVAM2003][erigaisi] (India) | [LyonBeast][lyonbeast] (France)         | [AnishGiri][anishgiri] (Netherlands)    | [Hikaru][hikaru] (United States)                 |
| Avg  | **2810.9**                         | **2840.3**                              | **2822.7**                              | **2832.6**                                       |

Columns are continental seeding pods; players may be seeded under a previous
country to balance (e.g. Firouzja under Asia via Iran, Giri under Russia).

### Teams by Generations

| Seed | 1960–1970                             | 1980                                | 1990                                    | 1990-2000                         |
| ---- | ------------------------------------- | ----------------------------------- | --------------------------------------- | --------------------------------- |
| 1    | [GarryKasparov][garrykasparov] (1963) | [LevonAronian][levonaronian] (1982) | [MagnusCarlsen][magnuscarlsen] (1990)   | [GMWSO][gmwso] (1993)             |
| 2    | [TheVish][thevish] (1969)             | [Grischuk][grischuk] (1983)         | [LyonBeast][lyonbeast] (1991)           | [AnishGiri][anishgiri] (1994)     |
| 3    | [Kramnik_Vladimir][kramnik] (1975)    | [Azerichess][azerichess] (1985)     | [FabianoCaruana][fabianocaruana] (1992) | [Firouzja2003][firouzja] (2003)   |
| 4    | [VESELINTOPALOV359][topalov] (1975)   | [Hikaru][hikaru] (1987)             | [Chefshouse][dingliren] (1992)          | [GHANDEEVAM2003][erigaisi] (2003) |
| Avg  | **2825.3**                            | **2819.0**                          | **2840.3**                              | **2806.3**                        |

### Teams by Rating (Snake Draft)

Snake draft by Peak (Live), strongest first.

| Seed | Team A                                  | Team B                                  | Team C                                    | Team D                                |
| ---- | --------------------------------------- | --------------------------------------- | ----------------------------------------- | ------------------------------------- |
| 1    | [MagnusCarlsen][magnuscarlsen] (2889.2) | [GarryKasparov][garrykasparov] (2856.7) | [FabianoCaruana][fabianocaruana] (2851.3) | [LevonAronian][levonaronian] (2835.5) |
| 2    | [TheVish][thevish] (2820.7)             | [GMWSO][gmwso] (2824.5)                 | [Azerichess][azerichess] (2826.2)         | [VESELINTOPALOV359][topalov] (2826.5) |
| 3    | [LyonBeast][lyonbeast] (2819.3)         | [Hikaru][hikaru] (2819.0)               | [Kramnik_Vladimir][kramnik] (2817.8)      | [Chefshouse][dingliren] (2816.9)      |
| 4    | [GHANDEEVAM2003][erigaisi] (2802.1)     | [AnishGiri][anishgiri] (2802.8)         | [Firouzja2003][firouzja] (2804.0)         | [Grischuk][grischuk] (2813.6)         |
| Avg  | **2832.8**                              | **2825.8**                              | **2824.8**                                | **2823.1**                            |

### Teams by World Champion Titles

| Seed | (FIDE) World Champion                   | World Blitz                             | Rapid / Chess960                  | No title                                  |
| ---- | --------------------------------------- | --------------------------------------- | --------------------------------- | ----------------------------------------- |
| 1    | [GarryKasparov][garrykasparov] (2856.7) | [MagnusCarlsen][magnuscarlsen] (2889.2) | [Azerichess][azerichess] (2826.2) | [FabianoCaruana][fabianocaruana] (2851.3) |
| 2    | [VESELINTOPALOV359][topalov] (2826.5)   | [LevonAronian][levonaronian] (2835.5)   | [GMWSO][gmwso] (2824.5)           | [Firouzja2003][firouzja] (2804.0)         |
| 3    | [Kramnik_Vladimir][kramnik] (2817.8)    | [LyonBeast][lyonbeast] (2819.3)         | [TheVish][thevish] (2820.7)       | [AnishGiri][anishgiri] (2802.8)           |
| 4    | [Chefshouse][dingliren] (2816.9)        | [Grischuk][grischuk] (2813.6)           | [Hikaru][hikaru] (2819.0)         | [GHANDEEVAM2003][erigaisi] (2802.1)       |
| Avg  | **2829.5**                              | **2839.4**                              | **2822.6**                        | **2815.1**                                |

### Brackets

Single elimination, seeded by Peak (Live). Top seeds are placed in
opposite halves so seeds 1 and 2 can only meet in the final.

```txt
ROUND OF 16                         QUARTERFINALS       SEMIFINALS            FINAL
───────────────────────────────────────────────────────────────────────────────────
1 Carlsen    - 16 Erigaisi          ┐
8 Anand      - 9 MVL                ┴──► QF1            ┐
5 Topalov    - 12 Ding              ┐                   │
4 Aronian    - 13 Grischuk          ┴──► QF2            ┴──► SF1         ┐
3 Caruana    - 14 Firouzja          ┐                                    │
6 Mamedyarov - 11 Kramnik           ┴──► QF3            ┐                │
7 So         - 10 Nakamura          ┐                   │                │
2 Kasparov   - 15 Giri              ┴──► QF4            ┴──► SF2         ┴──► FINAL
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
