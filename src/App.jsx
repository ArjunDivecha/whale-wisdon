import { startTransition, useDeferredValue, useEffect, useState } from "react";

const numberFormatter = new Intl.NumberFormat("en-US");

function formatQuarterLabel(meta) {
  if (!meta?.latestQuarter?.year || !meta?.latestQuarter?.quarter) {
    return "Latest quarter";
  }

  return `${meta.latestQuarter.quarter} ${meta.latestQuarter.year}`;
}

function formatDateLabel(letter) {
  const pieces = [letter.date, letter.year].filter(Boolean);
  return pieces.join(", ");
}

export default function App() {
  const [meta, setMeta] = useState(null);
  const [letters, setLetters] = useState([]);
  const [selectedSlug, setSelectedSlug] = useState("");
  const [selectedLetter, setSelectedLetter] = useState(null);
  const [query, setQuery] = useState("");
  const [formatFilter, setFormatFilter] = useState("all");
  const [listStatus, setListStatus] = useState("loading");
  const [detailStatus, setDetailStatus] = useState("idle");
  const [error, setError] = useState("");

  const deferredQuery = useDeferredValue(query);

  useEffect(() => {
    let cancelled = false;

    async function loadLetters() {
      setListStatus("loading");
      setError("");

      try {
        const response = await fetch("/api/letters");
        if (!response.ok) {
          throw new Error("Failed to load letters");
        }

        const payload = await response.json();
        if (cancelled) {
          return;
        }

        setMeta(payload.meta);
        setLetters(payload.letters || []);
        setListStatus("ready");

        const firstSlug = payload.letters?.[0]?.slug || "";
        if (firstSlug) {
          startTransition(() => {
            setSelectedSlug((current) => current || firstSlug);
          });
        }

        if (payload.error) {
          setError(payload.error);
        }
      } catch (loadError) {
        if (!cancelled) {
          setListStatus("error");
          setError(loadError.message);
        }
      }
    }

    loadLetters();

    return () => {
      cancelled = true;
    };
  }, []);

  const normalizedQuery = deferredQuery.trim().toLowerCase();

  const filteredLetters = letters.filter((letter) => {
    const matchesFormat =
      formatFilter === "all" ? true : letter.extractionType.toLowerCase() === formatFilter;

    if (!matchesFormat) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const haystack = [letter.title, letter.preview, letter.quarter, letter.year, letter.extractionType]
      .join(" ")
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });

  const selectedSummary =
    letters.find((letter) => letter.slug === selectedSlug) || filteredLetters[0] || null;

  useEffect(() => {
    if (!selectedSlug && filteredLetters[0]?.slug) {
      setSelectedSlug(filteredLetters[0].slug);
    }
  }, [filteredLetters, selectedSlug]);

  useEffect(() => {
    if (!selectedSummary) {
      setSelectedLetter(null);
      return;
    }

    let cancelled = false;

    async function loadDetail() {
      setDetailStatus("loading");

      try {
        const response = await fetch(`/api/letters/${selectedSummary.slug}`);
        if (!response.ok) {
          throw new Error("Failed to load letter details");
        }

        const payload = await response.json();
        if (!cancelled) {
          setSelectedLetter(payload);
          setDetailStatus("ready");
        }
      } catch (loadError) {
        if (!cancelled) {
          setDetailStatus("error");
          setError(loadError.message);
        }
      }
    }

    loadDetail();

    return () => {
      cancelled = true;
    };
  }, [selectedSummary]);

  const totalWords = filteredLetters.reduce((sum, letter) => sum + letter.wordCount, 0);

  const averageWords = filteredLetters.length ? Math.round(totalWords / filteredLetters.length) : 0;

  return (
    <div className="shell">
      <div className="ambient ambient-left" />
      <div className="ambient ambient-right" />

      <header className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Whale Wisdom Frontend</p>
          <h1>Turn the fund-letter exports into a browsable research surface.</h1>
          <p className="hero-text">
            Search the latest quarter, filter by source type, and open the full extracted text
            without leaving the app.
          </p>
        </div>

        <div className="hero-stats">
          <article className="stat-card">
            <span className="stat-label">Quarter</span>
            <strong>{formatQuarterLabel(meta)}</strong>
          </article>
          <article className="stat-card">
            <span className="stat-label">Letters</span>
            <strong>{numberFormatter.format(filteredLetters.length)}</strong>
          </article>
          <article className="stat-card">
            <span className="stat-label">Average length</span>
            <strong>{numberFormatter.format(averageWords)} words</strong>
          </article>
        </div>
      </header>

      <main className="workspace">
        <section className="panel list-panel">
          <div className="panel-heading">
            <div>
              <p className="panel-kicker">Library</p>
              <h2>Explore letters</h2>
            </div>
            <span className="count-pill">{numberFormatter.format(totalWords)} total words</span>
          </div>

          <div className="controls">
            <label className="search-field">
              <span>Search</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Title, preview, quarter..."
              />
            </label>

            <div className="filter-row" role="tablist" aria-label="Extraction filters">
              {["all", "pdf", "html"].map((value) => (
                <button
                  key={value}
                  type="button"
                  className={value === formatFilter ? "filter-pill active" : "filter-pill"}
                  onClick={() => setFormatFilter(value)}
                >
                  {value === "all" ? "All formats" : value.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {listStatus === "loading" ? <p className="empty-state">Loading the letter index...</p> : null}
          {listStatus === "error" ? <p className="empty-state">{error}</p> : null}

          <div className="letter-list">
            {filteredLetters.map((letter) => (
              <button
                key={letter.slug}
                type="button"
                className={letter.slug === selectedSummary?.slug ? "letter-card active" : "letter-card"}
                onClick={() => setSelectedSlug(letter.slug)}
              >
                <div className="letter-card-top">
                  <span className="type-pill">{letter.extractionType}</span>
                  <span className="word-pill">{numberFormatter.format(letter.wordCount)} words</span>
                </div>
                <strong>{letter.title}</strong>
                <span className="letter-meta">
                  {formatDateLabel(letter)} • {letter.quarter}
                </span>
                <p>{letter.preview || "No preview available for this entry."}</p>
              </button>
            ))}

            {listStatus === "ready" && !filteredLetters.length ? (
              <p className="empty-state">No letters matched the current search and format filter.</p>
            ) : null}
          </div>
        </section>

        <section className="panel detail-panel">
          {selectedSummary ? (
            <>
              <div className="panel-heading detail-heading">
                <div>
                  <p className="panel-kicker">Reader</p>
                  <h2>{selectedSummary.title}</h2>
                  <p className="detail-meta">
                    {formatDateLabel(selectedSummary)} • {selectedSummary.quarter} •{" "}
                    {numberFormatter.format(selectedSummary.wordCount)} words
                  </p>
                </div>

                <a className="source-link" href={selectedSummary.finalUrl || selectedSummary.sourceUrl} target="_blank" rel="noreferrer">
                  Open source
                </a>
              </div>

              <div className="detail-body">
                {detailStatus === "loading" ? <p className="empty-state">Loading full text...</p> : null}
                {detailStatus === "error" ? <p className="empty-state">{error}</p> : null}
                {detailStatus === "ready" && selectedLetter ? (
                  <div className="reader">
                    <p className="reader-intro">
                      Extracted from a {selectedLetter.extractionType.toUpperCase()} source. Use
                      this surface to scan letters quickly before opening the original document.
                    </p>
                    <article className="reader-copy">{selectedLetter.fullText}</article>
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <div className="empty-detail">
              <p className="panel-kicker">Reader</p>
              <h2>Select a letter</h2>
              <p>Pick an item from the library to load the extracted text and original source link.</p>
            </div>
          )}
        </section>
      </main>

      {error ? <footer className="error-banner">{error}</footer> : null}
    </div>
  );
}
