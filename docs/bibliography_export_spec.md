# Экспорт библиографии (Подбор литературы по теме)

Интеллектуальная функция inLibrary: пользователь описывает тему, система
подбирает релевантные источники из мульти-коллекционного RAG (научные статьи
inLibrary + scholarly корпус + судебная практика), форматирует список в
выбранном citation-стиле (APA 7, ГОСТ, Chicago, MLA, Harvard, Vancouver),
группирует по тематическим блокам и экспортирует в нужный формат
(BibTeX, RIS, Word, Excel, PDF, JSON).

## Источники

- `inlibrary_articles`     — научные статьи inLibrary (внутренние)
- `inlibrary_scholarly`    — PubMed/CrossRef/etc scholarly corpus
- `inlibrary_legal_judgments` — sud.sandi.uz, 1.25M судебных решений (UZ)
- `inlibrary_legal_normative` — *(в разработке)* lex.uz нормативные акты
- `inlibrary_patents`      — *(планируется)* WIPO/USPTO/Google Patents

## Pipeline

```
INPUT: тема, цель, исследовательский вопрос, аспекты, ключевые слова,
       тип работы, область знаний, geo-фокус, период, язык, типы,
       count, citation_style, formats[]

[1] LLM decompose
    Тема → 5-7 sub-queries по аспектам (теория / методы / эмпирика / ...)

[2] Multi-collection retrieval
    Для каждого sub-query: embed → search в подходящих коллекциях
    Articles + Scholarly  всегда
    Legal_judgments       если domain in {право, ...} ИЛИ aspects содержит "правовой"
    Patents               если include_patents=true

[3] Filter
    - period (year >= ...)
    - language
    - source_type
    - geo_focus (по country в metadata автора)
    - relevance score >= MIN

[4] Dedup
    by DOI / ISBN / title-hash

[5] LLM cluster
    Распределить по блокам: Теория | Методология | Эмпирика |
    Судебная практика | Зарубежный опыт | Источники по UZ

[6] LLM annotate (опционально)
    1-2 предложения "почему полезен" для каждого источника

[7] Validate
    DOI live-check via CrossRef API
    Warnings: "no DOI", "out of period", "smezhnaya tema", ...

[8] Format
    По citation_style → APA 7 / ГОСТ / Chicago / MLA / Harvard / Vancouver
    Для legal_judgment — APA Legal template (отдельный)
    Для патентов        — patent template

[9] Export
    JSON  (всегда)
    BibTeX (.bib)
    RIS (.ris)
    DOCX (.docx)
    XLSX (.xlsx)
    PDF (.pdf)
```

## API endpoint

```
POST /api/rag/bibliography
Body:
  topic              str   (required)
  work_type          str   (required) reрерат/курсовая/диссертация/...
  goal               str
  research_question  str
  aspects            list[str]
  keywords           list[str]
  domain             str   (право/педагогика/CS/мед/...)
  geo_focus          str   (мир/CIS/UZ/EU/US/...)
  period             str   (5y/10y/20y/all/mixed-70-30)
  languages          list[str]
  source_types       list[str]
  include_patents    bool
  count              int
  citation_style     str   (apa7/gost/chicago/mla/harvard/vancouver)
  formats            list[str]  (json/bibtex/ris/docx/xlsx/pdf)

Response:
  bibliography_id  str        для скачивания файлов
  total            int        итоговое кол-во источников
  sources          list[Source]
    - id
    - cluster      str        (теория/методы/судебная_практика/...)
    - source_type  str        (article/scholarly/legal_judgment/patent)
    - citation     str        отформатированная строка
    - title, authors, year, journal, doi, url, ...
    - annotation   str
    - relevance    str        (high/medium/aux)
    - warnings     list[str]
  download_links
    - bibtex       url        /api/rag/bibliography/<id>.bib
    - ris          url
    - docx         url
    - xlsx         url
    - pdf          url
```

## Этапы

**Этап 1 (MVP, 3-5 дней)**:
- LLM decompose темы на sub-queries
- Multi-collection retrieval (есть)
- APA 7 + BibTeX formatters
- Cluster grouping (по collection / source_type — без LLM пока)
- Простая form в frontend (минимальные поля)
- JSON output

**Этап 2 (полная версия)**:
- LLM аннотации (1-2 предложения)
- Все 6 citation styles
- Word/Excel/PDF экспорт
- DOI/ISBN validation
- Geographic / period mix-mode
- Patents через Google Patents API
- LLM cluster с тематическими блоками

**Этап 3 (полировка)**:
- inlibrary_legal_normative (lex.uz crawler в работе)
- inlibrary_patents collection
- "Найти ещё похожие" по конкретному источнику
- Quality metrics + smart cache
