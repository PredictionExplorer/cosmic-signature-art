import { Suspense, type ReactNode } from 'react';
import type { Locale } from '@/lib/i18n/routing';
import type { Messages } from '@/lib/i18n/en';
import { localizedPath } from '@/lib/i18n/routing';
import { expressionWord, fill, fillParts, filmLabel } from '@/lib/i18n/format';
import { NFT_ADDRESS } from '@/lib/contracts';
import { jsonLd, SITE_URL, DEPLOYMENT_URL } from '@/lib/site';
import { getArtworkDetails } from '@/lib/art/server';
import { indexedWork } from '@/lib/art/collection-index';
import { artworkFromIndex } from '@/lib/art/collection-cards';
import { detailsFromIndexedWork, type ArtworkDetails } from '@/lib/art/details-validation';
import { workFolio, workNumber } from '@/lib/art/number';
import { workOrbit } from '@/lib/art/orbit-records';
import { workDescription } from '@/lib/art/work-description';
import { getInterpretation, type Artwork, type ArtworkResult } from '@/lib/art/types';
import { ArtworkSources, ChainAddress, RecordDate, recordTime } from './artwork-record';
import { ArtworkHistorySection, type HistoryQuery } from './artwork-history';
import { NBSP, SEPARATOR, withUnit } from '@/lib/typography';
import { AWAITS_STREAM } from '@/lib/without-script';
import recordStyles from './artwork-record.module.css';
import styles from './artwork-entry.module.css';

/**
 * Everything beneath the plate: the entry with its footnoted glossary, the Verify-on-chain
 * drawer, the custody timeline and the files by medium, all from the live read so one page
 * never shows two renderings. The artwork page streams this once the record arrives, over the
 * entry as the venue holds it (HeldEntry), which stands until then.
 */
export function ArtworkEntry({
  result,
  fallback,
  locale,
  t,
  query,
}: {
  result: ArtworkResult;
  fallback: Artwork;
  locale: Locale;
  t: Messages;
  query: HistoryQuery;
}) {
  const work = result.artwork ?? fallback;
  return (
    <EntryFrame
      work={work}
      locale={locale}
      t={t}
      notice={
        result.notice ? (
          <p className={`notice ${styles.notice}`}>
            {result.notice === 'media-unavailable' ? t.mediaRecordUnavailable : t.recordUnavailable}
          </p>
        ) : null
      }
      body={
        <Suspense fallback={<Opening t={t} />}>
          <EntryBody work={work} locale={locale} t={t} />
        </Suspense>
      }
      history={
        <Suspense
          key={`${work.id}-${query.transfers ?? ''}-${query.names ?? ''}`}
          fallback={<Opening t={t} />}
        >
          <ArtworkHistorySection tokenId={work.id} locale={locale} t={t} query={query} />
        </Suspense>
      }
    />
  );
}

/**
 * The entry as the venue itself holds it: the build-time index's copy of the published record,
 * dated by the day the index was read. A work's page sets it at once, outside any Suspense
 * boundary, and the live entry above takes its place when the record arrives. For a reader
 * whose browser runs no script nothing ever takes its place (src/lib/without-script.ts), so it
 * is the whole entry: every published characteristic, the glossary and the files. Only the
 * custody history is left out there, which nothing but the indexer holds.
 */
export function HeldEntry({ work, locale, t }: { work: Artwork; locale: Locale; t: Messages }) {
  // The index names every file the indexer advertises; the registry's copy holds only the
  // stills and films the venue keeps itself, so the entry is set from the index where it can be.
  const indexed = indexedWork(work.id);
  const held = indexed && indexed.seed === work.seed ? artworkFromIndex(indexed) : work;
  return (
    <EntryFrame
      work={held}
      locale={locale}
      t={t}
      body={<HeldBody work={held} locale={locale} t={t} />}
      history={<Opening t={t} />}
      awaitsHistory
    />
  );
}

/** The record's frame: what the live entry and the held one share, so the two cannot drift. */
function EntryFrame({
  work,
  locale,
  t,
  notice,
  body,
  history,
  awaitsHistory = false,
}: {
  work: Artwork;
  locale: Locale;
  t: Messages;
  notice?: ReactNode;
  body: ReactNode;
  history: ReactNode;
  /** The history can only arrive by the stream: without script its section is taken away. */
  awaitsHistory?: boolean;
}) {
  return (
    <article id="record" className={styles.entry} aria-label={t.entry}>
      {notice}
      {body}
      <section
        className={styles.provenance}
        aria-labelledby="provenance-title"
        {...(awaitsHistory ? AWAITS_STREAM : {})}
      >
        <h2 id="provenance-title" className={recordStyles.sectionTitle}>
          {t.provenanceTitle}
        </h2>
        {history}
      </section>
      <ArtworkSources work={work} locale={locale} t={t} />
    </article>
  );
}

/** The line that stands where a part of the record is still being read. */
function Opening({ t }: { t: Messages }) {
  return (
    <p className={recordStyles.loading} aria-busy="true">
      {t.recordLoading}
    </p>
  );
}

/**
 * The entry's text from the build-time index, for the identical seed only. A work the index
 * does not know has nothing to stand in, and says that its record is opening.
 */
function HeldBody({ work, locale, t }: { work: Artwork; locale: Locale; t: Messages }) {
  const indexed = indexedWork(work.id);
  if (!indexed || !work.seed || indexed.seed !== work.seed) return <Opening t={t} />;
  return (
    <EntryView
      work={work}
      details={detailsFromIndexedWork(indexed)}
      recordAt={null}
      standIn
      locale={locale}
      t={t}
    />
  );
}

/**
 * The live metadata read is the source. When it is unavailable, the build-time index stands in
 * for the identical seed only; a pending record (metadata without rendering traits) stays bare.
 */
export async function EntryBody({
  work,
  locale,
  t,
}: {
  work: Artwork;
  locale: Locale;
  t: Messages;
}) {
  const live = await getArtworkDetails(work.id, work.seed);
  const indexed = indexedWork(work.id);
  const fromIndex =
    live.status === 'unavailable' && indexed && work.seed && indexed.seed === work.seed
      ? detailsFromIndexedWork(indexed)
      : null;
  return (
    <EntryView
      work={work}
      details={live.details ?? fromIndex}
      unavailable={live.status === 'unavailable' && !fromIndex}
      recordAt={work.provenance.source === 'live' ? new Date() : null}
      locale={locale}
      t={t}
    />
  );
}

type Note = { key: string; text: string };

function Mark({ n, t }: { n: number; t: Messages }) {
  return (
    <sup className={styles.mark}>
      <a href={`#note-${n}`} aria-label={fill(t.footnote, { n })}>
        {n}
      </a>
    </sup>
  );
}

/**
 * How much of a hash's end stays in one line with the arrow after it. A hash wraps wherever its
 * line ends, so the arrow alone could be all that reaches the next line.
 */
const HASH_TAIL = 4;

/** The middle dot between items: it may end a line, never open one (src/lib/typography.ts). */
function Separator() {
  return <span className={styles.separator}>{SEPARATOR}</span>;
}

/** Earlier records use gesture names for two allocations. Keep the source traits intact. */
function allocationLabel(value: string, t: Messages) {
  if (value === 'Last CST Gesture') return t.lastCstSigner;
  if (value === 'Final Gesture') return t.signatureAllocation;
  return value;
}

/** The entry as typeset text: generated per work, every fact the publisher's own. */
export function EntryView({
  work,
  details,
  unavailable = false,
  recordAt,
  standIn = false,
  locale,
  t,
}: {
  work: Artwork;
  details: ArtworkDetails | null;
  /** The live read failed and no index record stood in; the entry says so once. */
  unavailable?: boolean;
  /** When the live record was read; null for a preserved record, which states its own date. */
  recordAt: Date | null;
  /**
   * The held entry, standing until the live one takes its place. It leaves the structured data
   * to that one, so a page never states its work twice.
   */
  standIn?: boolean;
  locale: Locale;
  t: Messages;
}) {
  const nf = new Intl.NumberFormat(locale);
  const nf1 = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const nf3 = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
  const ink = getInterpretation(work, 'ink');
  const light = getInterpretation(work, 'light');
  const frame = ink ?? light;
  const folio = workFolio(work.id);
  const named = work.title !== `Signature ${work.id}`;
  const cycle = work.cycle ?? details?.round;
  const imprinted = details?.imprintedAt ?? work.mintedAt;
  const copy = { label: t.copyAddress, copied: t.copied };

  // The glossary is numbered in the order its words appear; Signature and expression lead.
  const notes: Note[] = [
    { key: 'signature', text: t.glossarySignature },
    { key: 'expression', text: t.glossaryExpression },
  ];
  const note = (key: string, text: string) => {
    if (!notes.some((entry) => entry.key === key)) notes.push({ key, text });
    return notes.findIndex((entry) => entry.key === key) + 1;
  };
  // The selection line sits above the entry, so its Borda note is numbered before the traits.
  const bordaNote = details?.borda ? note('borda', t.glossaryBorda) : 0;
  const underlayNote = details?.underlay ? note('underlay', t.glossaryUnderlay) : 0;
  const spectralNote = details?.spectralClass ? note('spectralClass', t.glossarySpectralClass) : 0;
  const wavelengthNote =
    details?.wavelengthNm !== undefined ? note('wavelength', t.glossaryWavelength) : 0;
  const chaosNote = details?.chaos !== undefined ? note('chaos', t.glossaryChaos) : 0;
  const syzygyNote = details?.syzygies !== undefined ? note('syzygies', t.glossarySyzygies) : 0;
  // The published fate closes the line of traits, so its note is numbered here. The note says
  // what the record's two outcomes are and how far the record looked: the work's own horizon,
  // from its orbit record. A work with no orbit record keeps the trait, labelled, without a note.
  const horizon = details?.fate ? workOrbit(work.id)?.fate.horizonSteps : undefined;
  const fateNote =
    horizon !== undefined ? note('fate', fill(t.glossaryFate, { steps: nf.format(horizon) })) : 0;
  const massesNote = details?.masses ? note('masses', t.glossaryMasses) : 0;
  const eccentricityNote =
    details?.eccentricity !== undefined ? note('eccentricity', t.glossaryEccentricity) : 0;

  const filmDurations = (frame?.films ?? [])
    .filter((film) => film.id !== 'sweep' && film.durationSeconds)
    .map((film) => withUnit(nf.format(Math.round(film.durationSeconds!)), 's'));
  const sweep = light?.films.find((film) => film.id === 'sweep');
  const traits: ReactNode[] = [];
  if (details?.structure) traits.push(<bdi key="structure">{details.structure}</bdi>);
  if (details?.underlay)
    traits.push(
      <span key="underlay">
        <bdi>{details.underlay}</bdi>
        <Mark n={underlayNote} t={t} />
      </span>,
    );
  if (details?.palette) traits.push(<bdi key="palette">{details.palette}</bdi>);
  if (details?.spectralClass)
    traits.push(
      <span key="spectral">
        {t.spectralClass} <bdi>{details.spectralClass}</bdi>
        <Mark n={spectralNote} t={t} />
        {details.wavelengthNm !== undefined ? (
          <>
            , <span className="figures">{withUnit(nf.format(details.wavelengthNm), 'nm')}</span>
            <Mark n={wavelengthNote} t={t} />
          </>
        ) : null}
      </span>,
    );
  else if (details?.wavelengthNm !== undefined)
    traits.push(
      <span key="wavelength">
        <span className="figures">{withUnit(nf.format(details.wavelengthNm), 'nm')}</span>
        <Mark n={wavelengthNote} t={t} />
      </span>,
    );
  if (details?.massBalance) traits.push(<bdi key="mass">{details.massBalance}</bdi>);
  if (details?.chaos !== undefined)
    traits.push(
      <span key="chaos">
        {t.chaos}
        {NBSP}
        <span className="figures">{`${nf.format(details.chaos)}${NBSP}/${NBSP}100`}</span>
        <Mark n={chaosNote} t={t} />
      </span>,
    );
  if (details?.syzygies !== undefined)
    traits.push(
      <span key="syzygies">
        {t.syzygies}
        {NBSP}
        <span className="figures">{nf.format(details.syzygies)}</span>
        <Mark n={syzygyNote} t={t} />
      </span>,
    );
  if (details?.wildcard) traits.push(<span key="wildcard">{t.wildcard}</span>);
  if (details?.allocation)
    traits.push(<bdi key="allocation">{allocationLabel(details.allocation, t)}</bdi>);
  // The fate is the one published name that makes a claim about the orbit ("Eternal Dance"), so
  // it is not the entry's title. It stands last among the publisher's names, labelled as
  // published and quoted, and the venue's own finding is the line under the still
  // (docs/after-the-frame.md § 5: a published trait stays as published).
  if (details?.fate)
    traits.push(
      <span key="fate">
        {fillParts(t.fatePublished, { fate: <bdi key="fate">{details.fate}</bdi> })}
        {fateNote ? <Mark n={fateNote} t={t} /> : null}
      </span>,
    );

  const measures: [string, ReactNode][] = [];
  if (details?.masses)
    measures.push([
      `${t.masses}`,
      <>
        {details.masses.map((mass) => nf1.format(mass)).join(' : ')}
        <Mark n={massesNote} t={t} />
      </>,
    ]);
  if (details?.hueDegrees)
    measures.push([t.bodyHues, details.hueDegrees.map((hue) => `${nf1.format(hue)}°`).join(' · ')]);
  if (details?.eccentricity !== undefined)
    measures.push([
      t.eccentricity,
      <>
        {nf3.format(details.eccentricity)}
        <Mark n={eccentricityNote} t={t} />
      </>,
    ]);
  if (details?.integrator) measures.push([t.integrator, <bdi key="i">{details.integrator}</bdi>]);
  if (details?.simulationSteps !== undefined)
    measures.push([t.simulationSteps, nf.format(details.simulationSteps)]);
  if (details?.braidCrossings !== undefined)
    measures.push([t.braidCrossings, nf.format(details.braidCrossings)]);

  const borda = details?.borda;
  const bordaWeights =
    borda &&
    borda.chaosWeight !== undefined &&
    borda.equilibriumWeight !== undefined &&
    borda.aestheticScore !== undefined &&
    borda.selectionScore !== undefined
      ? fill(t.bordaNote, {
          chaos: nf3.format(borda.chaosWeight),
          equilibrium: nf3.format(borda.equilibriumWeight),
          aesthetic: nf3.format(borda.aestheticScore),
          score: nf3.format(borda.selectionScore),
        })
      : undefined;

  const stillHashes = work.media
    .filter((media) => media.stillSha256)
    .map((media) => ({
      label: `${expressionWord(media, t)} · ${t.still}`,
      hash: media.stillSha256!,
    }));
  const filmHashes = work.media.flatMap((media) =>
    media.films
      .filter((film) => film.sourceSha256 ?? film.sha256)
      .map((film) => ({
        label: `${expressionWord(media, t)} · ${filmLabel(film, t)}`,
        hash: (film.sourceSha256 ?? film.sha256)!,
      })),
  );
  // The custody line: who received the work, who holds it, and when the record was read.
  const custody: ReactNode[] = [];
  if (work.originalRecipient)
    custody.push(
      <>
        {t.mintedTo} <ChainAddress address={work.originalRecipient} compact copy={copy} />
      </>,
    );
  if (work.owner)
    custody.push(
      <>
        {t.heldBy} <ChainAddress address={work.owner} compact copy={copy} />
      </>,
    );
  if (work.anchoring?.active)
    custody.push(
      <>
        {t.anchoringActive}
        {work.anchoring.participant ? (
          // One inline run, so the parentheses close on the address and not on the line's gaps.
          <span className={styles.aside}>
            (<ChainAddress address={work.anchoring.participant} compact copy={copy} />)
          </span>
        ) : null}
      </>,
    );
  if (recordAt) custody.push(fill(t.recordAsOf, { date: recordTime(recordAt, locale) }));
  else if (work.provenance.checkedOn) {
    // The placeholder leads in some locales (ja, ko): the template is split around it, never trimmed.
    const [before, after] = t.recordAsOf.split('{date}');
    custody.push(
      <>
        {before}
        <RecordDate value={work.provenance.checkedOn} locale={locale} />
        {after}
      </>,
    );
  }
  // What a machine is told is what the page says, in the page's language: the medium as the
  // entry words it, and the line under the still as the description, never the token's English
  // text (src/lib/art/work-description.ts). No surface is named: the work is digital, and its
  // kozo ground is simulated with the fluid that crosses it.
  const media = [ink ? t.inkMedium : null, light ? t.lightMedium : null].filter(
    (medium) => medium !== null,
  );
  const structured = {
    '@context': 'https://schema.org',
    '@type': 'VisualArtwork',
    name: workNumber(work.id),
    alternateName: `Cosmic Signature ${folio}`,
    url: `${SITE_URL}${localizedPath(locale, `/art/${work.id}`)}`,
    image: frame?.still ? new URL(frame.still, DEPLOYMENT_URL).href : undefined,
    artform: 'Generative digital art',
    artMedium: media.length
      ? media.reduce((said, medium) => fill(t.sentences, { first: said, second: medium }))
      : undefined,
    identifier: String(work.id),
    creator: { '@type': 'Organization', name: 'Cosmic Signature' },
    dateCreated: imprinted?.slice(0, 10),
    description: workDescription(work.id, t, locale),
    isPartOf: {
      '@type': 'Collection',
      name: 'Cosmic Signature',
      url: `${SITE_URL}${localizedPath(locale, '/collection')}`,
    },
  };

  return (
    <div className={styles.body}>
      <p className={`entry-numeral ${styles.numeral}`} aria-hidden="true">
        {folio}
      </p>
      {borda ? (
        <>
          <p className={`chapter ${styles.selection}`}>
            {fill(t.selectionLine, {
              total: nf.format(borda.totalCandidates),
              index: nf.format(borda.selectedIndex),
            })}
          </p>
          <p className={styles.borda}>
            {bordaWeights ?? t.selection}
            <Mark n={bordaNote} t={t} />
          </p>
        </>
      ) : null}
      <div className={styles.lines}>
        {work.provenance.source !== 'live' ? <p className="notice">{t.preservedRecord}</p> : null}
        {unavailable ? <p className="notice">{t.detailsUnavailable}</p> : null}
        <h1 id="entry-title" className={styles.title}>
          {t.signature} {folio}
        </h1>
        {named ? (
          <p className={styles.name}>
            <bdi>{work.title}</bdi>
          </p>
        ) : null}
        {cycle !== undefined || imprinted ? (
          <p>
            {cycle !== undefined ? (
              <>
                {t.cycle}
                {NBSP}
                <span className="figures">{nf.format(cycle)}</span>
              </>
            ) : null}
            {cycle !== undefined && imprinted ? <Separator /> : null}
            {imprinted ? <RecordDate value={imprinted} locale={locale} /> : null}
          </p>
        ) : null}
        <p>
          {t.threeBodyOrbit}
          <Mark n={1} t={t} />
          {ink ? ` ${t.inkMedium}` : ''}
          {light ? ` ${t.lightMedium}` : ''}
          {ink || light ? <Mark n={2} t={t} /> : null}
        </p>
        {frame?.width && frame.height ? (
          <p>
            <span className="figures">
              {withUnit(`${nf.format(frame.width)}${NBSP}×${NBSP}${nf.format(frame.height)}`, 'px')}
            </span>
            {filmDurations.length ? (
              <>
                <Separator />
                {t.filmsWord} <span className="figures">{filmDurations.join(', ')}</span>
              </>
            ) : null}
            {sweep?.durationSeconds ? (
              <>
                <Separator />
                {t.spectralSweep}{' '}
                <span className="figures">
                  {withUnit(nf.format(Math.round(sweep.durationSeconds)), 's')}
                </span>
              </>
            ) : null}
          </p>
        ) : null}
        {traits.length ? (
          <p className={styles.traits}>
            {traits.map((trait, index) => (
              <span key={index}>
                {index > 0 ? <Separator /> : null}
                {trait}
              </span>
            ))}
          </p>
        ) : null}
        <p className={styles.custody}>
          {custody.map((segment, index) => (
            <span key={index}>
              {segment}
              {index < custody.length - 1 ? <Separator /> : null}
            </span>
          ))}
        </p>
        {work.seed ? (
          <p>
            {t.seedShort}{' '}
            <code title={work.seed}>{`${work.seed.slice(0, 6)}…${work.seed.slice(-4)}`}</code>
          </p>
        ) : null}
      </div>
      {measures.length ? (
        <dl className={styles.measures}>
          {measures.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <aside className={styles.notes} aria-label={t.glossary}>
        <ol role="list">
          {notes.map((entry, index) => (
            <li key={entry.key} id={`note-${index + 1}`}>
              <span className={styles.noteNumber} aria-hidden="true">
                {index + 1}
              </span>
              <span>{entry.text}</span>
            </li>
          ))}
        </ol>
      </aside>
      <details className={styles.verify}>
        <summary>
          <span>{t.verifyOnChain}</span>
          <span aria-hidden="true">+</span>
        </summary>
        <dl className={styles.proofs}>
          <div>
            <dt>{t.token}</dt>
            <dd>
              <a
                href={`https://arbiscan.io/token/${NFT_ADDRESS}?a=${work.id}`}
                target="_blank"
                rel="noreferrer"
              >
                {workNumber(work.id)} · {t.viewChain} ↗
              </a>
            </dd>
          </div>
          {work.provenance.mintTransactionHash ? (
            <div>
              <dt>{t.transaction}</dt>
              <dd>
                <a
                  href={`https://arbiscan.io/tx/${work.provenance.mintTransactionHash}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${t.transaction} ${work.provenance.mintTransactionHash}`}
                >
                  <code>{work.provenance.mintTransactionHash.slice(0, -HASH_TAIL)}</code>
                  <span className={styles.tail}>
                    <code>{work.provenance.mintTransactionHash.slice(-HASH_TAIL)}</code> ↗
                  </span>
                </a>
              </dd>
            </div>
          ) : null}
          {work.originalRecipient ? (
            <div>
              <dt>{t.originalRecipient}</dt>
              <dd>
                <ChainAddress address={work.originalRecipient} copy={copy} />
              </dd>
            </div>
          ) : null}
          {work.owner ? (
            <div>
              <dt>{t.indexedOwner}</dt>
              <dd>
                <ChainAddress address={work.owner} copy={copy} />
                <p className={recordStyles.note}>{t.indexedNote}</p>
              </dd>
            </div>
          ) : null}
          {work.anchoring?.participant ? (
            <div>
              <dt>{t.anchoringParticipant}</dt>
              <dd>
                <ChainAddress address={work.anchoring.participant} copy={copy} />
              </dd>
            </div>
          ) : null}
          {work.seed ? (
            <div>
              <dt>{t.seed}</dt>
              <dd>
                <code>{work.seed}</code>
              </dd>
            </div>
          ) : null}
          {[...stillHashes, ...filmHashes].map((proof) => (
            <div key={`${proof.label}-${proof.hash}`}>
              <dt>{proof.label} · sha256</dt>
              <dd>
                <code>{proof.hash}</code>
              </dd>
            </div>
          ))}
        </dl>
        <p className={recordStyles.note}>{t.honestyRecord}</p>
        <p className={recordStyles.note}>{t.honestyMedia}</p>
      </details>
      {standIn ? null : (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd(structured) }}
        />
      )}
    </div>
  );
}
