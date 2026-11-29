---
name: cisty-navrh
description: "Čistý návrh, který zaujme do 2 sekund: tvrdé limity na slova, prvky, velikosti písma a barvy na každé obrazovce, měřené skriptem; lidé a velké obrazy místo textových polí; barva s charakterem; prezentace jako sled obrazů. Použij PŘED stavbou a k opravě každé stránky nebo prezentace, kterou uvidí člověk: prezentace pro klienta, podklady na schůzku, landing page, hero, pitch deck, manuál značky, prototyp webu, rozcestník, tahák. Triggers (CZ+EN): „je to přeplácané“, „moc textu“, „AI slop“, „zahlcené“, „člověk je zahlcen“, „chce to clean“, „čistá typografie“, „zaujmout do 2 sekund“, „chybí tomu duše“, „textové minové pole“, „ne miliony prvků“, „udělej prezentaci“, „podklady pro klienta“, „too busy“, „declutter this deck“, „make it clean“, „less text“. Doplňuje designer --audit (produktové UI) a ux-copywriter (texty)."
---

# Čistý návrh: zaujmout do 2 sekund

David (designér, 13 let) opakuje v každém projektu totéž: AI výstupy jsou přeplněné. Moc textu,
čip u každého řádku, nadpisek nad každým nadpisem, karta v kartě, tři písma, dvacet velikostí.
Člověk je zahlcený a nic si nezapamatuje. Tenhle skill to mění z pocitu na čísla s limitem a
z doporučení na postup, který se dá zkontrolovat.

Výchozí případ, ze kterého skill vznikl (4. 11. 2026, podklady pro klienta): prezentace
2 263 slov na 15 snímcích, 20 velikostí písma, 3 rodiny písem; úvod webu 84 slov a 10 velikostí.
Rešerše se zdroji: `~/.cortex/research/cisty-design-2-sekundy-2026-11-04.md`.

## Zákon dvou sekund

Na každé obrazovce musí člověk do 2 sekund pochopit tři věci, jinak je obrazovka špatně:

1. **O čem to je** (jedna věta, ideálně nadpis).
2. **Kam se dívat** (jeden dominantní prvek: obraz, číslo nebo nadpis).
3. **Co udělat** (nejvýš jedna hlavní akce).

Všechno ostatní je pod úrovní pozornosti a buď se přesune (příloha, tahák, podstránka, tooltip),
nebo zmizí. Přesunout neznamená smazat informaci, kterou člověk potřebuje k rozhodnutí.

## Tvrdé limity (měří `measure.cjs`)

Čísla vycházejí z rešerše `~/.cortex/research/cisty-design-2-sekundy-2026-11-04.md`. [Z] = číslo
stojí ve zdroji, [O] = odvozeno ze zdroje, [K] = kalibrační volba bez zdroje. Kalibrovat: změřit
5 až 10 prací, které David označí za „peak“, a strop nastavit na jejich maximum.

| Co | Snímek prezentace | Úvod stránky | Další obrazovka |
|---|---|---|---|
| Myšlenek | **1** [Z Duarte, YC] | 1 | 1 |
| Slova | **≤ 20**, cíl 12 [O] | **≤ 25**, cíl 15 [O: 3 s čtení] | ≤ 60 [K] |
| Nadpis | ≤ 8 slov [O] | ≤ 8 slov, podtitulek ≤ 16 [O] | ≤ 10 slov |
| Vizuální prvky (box, tlačítko, obrázek, ikona) | ≤ 5 [O: Cowan ~4 skupiny] | ≤ 6 (boxy ≤ 3, tlačítka ≤ 2, čipy ≤ 1) [O] | ≤ 10 [K] |
| Hlavní tlačítko | 0 až 1 | **1** [Z eBay] | 1 |
| Velikosti písma | ≤ 3 [O] | ≤ 4 | ≤ 4 |
| Odrážky | ≤ 3, každá ≤ 7 slov [O] | žádné | ≤ 3 |

Celá stránka: **≤ 300 slov bez patičky**, cíl 150 [O: Krug „polovinu slov pryč“, NN/g průměr 593];
**≤ 5 velikostí písma** [K]; **≤ 2 rodiny písma** a ≤ 3 řezy [O Apple HIG]; **≤ 8 barev textu**
(světlá a tmavá plocha, každá text, vedlejší text, akcent) [K]; **1 akcent** [K]; věta **≤ 25 slov**
[Z GOV.UK]; řádek 45 až 90 znaků, cíl 66 [Z Butterick, Bringhurst]; text ≥ 16 px [Z Butterick];
kontrast 4,5 : 1, velký text 3 : 1 [Z WCAG]; žádný autorotující karusel [Z Baymard]; nejvýš 2 úrovně
rozbalování [Z NN/g]. Prezentace na hodinu: 8 až 12 snímků [O Kawasaki 10/20/30]. Patička s
povinnými údaji má vlastní limit 120 slov.

Ručně na screenshotu (skript to neumí): volné místo ≥ 40 % obrazovky [K], jedna dominanta
≥ 30 % plochy [K].

Překročení limitu není „skoro dobře“. Skript skončí s chybou a obrazovka se předělá.

```bash
M=~/.claude/skills/cisty-navrh/measure.cjs
node $M <soubor-nebo-url>                         # stránka po obrazovkách, patička zvlášť
node $M <soubor> --slides ".slide"                # prezentace po snímcích
node $M <url> --mobile                            # 390 × 844
node $M <url> --storage klic=hodnota              # např. uložená volba cookies
```

## Duše: lidé a obrazy

- **Každá stránka a prezentace má lidi.** Skutečné fotky lidí z cílovky, tváře, ruce při práci.
  Ne ilustrace, ne ikony místo lidí. Obraz nese emoci, text ji jen pojmenuje.
- **Obraz zabírá aspoň polovinu úvodu a snímku**, na kterém je. Fotka od kraje ke kraji, ne
  náhled v rámečku.
- **Jen skutečné nebo licencované fotky** (Pexels, Unsplash, klientovy), u každé řádek v
  `PUVOD.md`: zdroj, autor, licence. AI generované lidi jen do interních skic, nikdy na web
  s penězi nebo daty lidí.
- Fotka nesmí slibovat výsledek (klíče v ruce, radost nad smlouvou, peníze).
- **Světlo a vlídnost:** denní světlo, lidé se usmívají, jsou spolu nebo při práci. Ne osamělý člověk
  u okna, šero, tmavá dílna: v úvodu to působí depresivně (David, 5. 11. 2026). Titulek nikdy přes
  tváře, radši text na ploše vedle fotky.

## Barva s charakterem

- **Jedna výrazná barva značky** s vysokou sytostí (OKLCH chroma ≥ 0,14): tyrkysová, šťavnatá
  fialová, elektrická modrá. Ne béžová, ne korporátní navy, ne „bezpečná“ šedomodrá.
- K ní téměř černá a téměř bílá. Žádná třetí barva na plochách.
- Akcent na jednom až dvou místech obrazovky: tlačítko a jedno slovo nadpisu. Ne na každém čipu.
- Kontrast se počítá, ne odhaduje: text 4,5 : 1, velký text a ovládací prvky 3 : 1.

## Typografie

- **Jedna rodina písma**, nejvýš dvě (titulková + textová). Monospace jen tam, kde jde o kód.
- **Tři úrovně na obrazovce:** nadpis, text, drobné. Poměr nadpis : text aspoň 2,5 : 1.
- Dvě řezy: normální a tučný. Verzálky jen v nadpisu, pokud je to značka.
- Vzduch je prvek: kolem nadpisu aspoň tolik místa, kolik je jeho výška.

## Text

Pravidla psaní platí z `~/.claude/shared/standards/writing.md`. Navíc tady:

- **Napiš jednu větu, kterou obrazovka říká. Pak smaž, co ji nenese.**
- Škrtni napřed: nadpisek nad nadpisem, vysvětlující odstavec pod každým nadpisem, štítky stavu
  u každé položky, legendy, poznámky pod čarou, trojice „co tam bude / co potřebuju / poznámka“,
  číslování všeho, opakování nadpisu v textu.
- Čísla místo přívlastků („82 testů“ místo „důkladně otestováno“), ale jen doložená.
- Podrobnosti patří do přílohy, taháku nebo na podstránku, ne na hlavní obrazovku.

## Prezentace je sled obrazů

- **Jedna myšlenka na snímek.** Nadpis je ta myšlenka jako věta, ≤ 8 slov.
- Každý snímek má jeden dominantní obraz: fotku, screenshot, jedno velké číslo nebo jeden diagram.
- Seznamy a tabulky jen na 1 až 2 snímcích (cena, další krok), nikde jinde.
- Interaktivita jen tam, kde slouží rozhovoru (zapsat odpověď, vybrat variantu), ne jako dekorace.
- Detail pro přednášejícího jde do taháku, ne na plátno.
- Cíl: 8 až 12 snímků na hodinovou schůzku.

## Postup

1. **Změř výchozí stav** (`measure.cjs`) a ulož čísla. Bez nich se „lepší“ nedá doložit.
2. **Pro každou obrazovku napiš jednu větu**, kterou má říct, a jeden dominantní prvek. Co se do
   věty nevejde, jde jinam nebo pryč.
3. **Postav znovu** podle limitů. Nejdřív obraz a nadpis, text až nakonec.
4. **Změř znovu.** Musí projít všechny obrazovky.
5. **Podívej se na každou obrazovku** (snímek viewportu, desktop i mobil) a projdi kontrolu
   dvou sekund níž. Na každý snímek se podívej sám, nestačí, že skript prošel.
6. **Test čerstvýma očima:** subagent, který vidí jen screenshoty (ne kód ani zadání), odpoví na
   každý: „Co ti obrazovka řekla za 2 sekundy? Kam ses podíval nejdřív? Co bys udělal?“ Když se
   odpověď neshoduje s větou z kroku 2, obrazovka se předělá. U živé stránky lze agent
   `prvni-uzivatel`.
7. **Nahlas čísla před a po** (slova, prvky, velikosti písma), ne pocity.

## Kontrola dvou sekund (na screenshotu)

- [ ] Poznám do 2 sekund, o čem obrazovka je?
- [ ] Je jedno místo, kam se oko podívá první? Je to to správné?
- [ ] Je nejvýš jedna hlavní akce a je zřejmá?
- [ ] Je na obrazovce člověk nebo silný obraz, ne jen text v rámečcích?
- [ ] Dá se smazat ještě jeden prvek, aniž by se ztratilo, co obrazovka říká? Pokud ano, smaž ho.
- [ ] Vypadá to jako práce studia, nebo jako šablona? (Moc rámečků, čipů a nadpisků = šablona.)

## Vztah k jiným skillům

- `designer --audit`: produktové UI (formuláře, karty, modály). Tenhle skill: obsahové stránky,
  prezentace a podklady, kde rozhoduje první dojem.
- `ux-copywriter`: delší texty a mikrocopy. Tady jen škrtání a limity.
- `writing.md` a hook proti slopu hlídají slova. Tenhle skill hlídá množství a hierarchii.
- Vzory, podle kterých stránka působí jako od AI, jsou v `~/.claude/shared/standards/visual-taste.md`
  v § 3 (seznam zakázaných vzorů): štítky nad nadpisy, záře, čítače 01/02/03, fialová, béžová. Strojově
  je najde `node ~/tools/hallmark/skills/hallmark/scripts/sloplint.mjs <stránka> --render`.
- Stránku stavěnou podle reference hodnotí kritici bez kontextu se skóre proti laťce:
  `~/.claude/skills/designer/references/reference-critic.md`.
