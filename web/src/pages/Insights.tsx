import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api } from "#lib/api/client.js";
import type { Event as Party, Insights as Data } from "#lib/api/types.js";
import { clockTime, dayLabel, eventTime } from "#lib/format.js";
import {
  percent,
  SOURCE_LABEL,
  TIMING_LABEL,
  versusAverage,
} from "#lib/insights.js";
import { Empty } from "#lib/ui/Empty.js";
import { Spinner } from "#lib/ui/Spinner.js";
import { PageHeader } from "./PageHeader.js";
import s from "./Insights.module.css";

/** How a party did, for its host (docs/host-insights.md). Counts only, never who did what. */
export default function Insights() {
  const id = useParams().id ?? "";
  const [data, setData] = useState<Data | null>(null);
  const [party, setParty] = useState<Party | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.insights(id), api.event(id)]).then(
      ([insights, event]) => {
        setData(insights);
        setParty(event);
      },
      (e: unknown) =>
        setError(e instanceof Error ? e.message : "Something went wrong"),
    );
  }, [id]);

  return (
    <>
      <title>Insights · Meetbry</title>
      <PageHeader title="Insights" back />
      {error ? (
        <Empty title="Couldn't load the insights">{error}</Empty>
      ) : !data || !party ? (
        <Spinner />
      ) : (
        <Body data={data} party={party} />
      )}
    </>
  );
}

function Body({ data, party }: { data: Data; party: Party }) {
  const { summary, pro } = data;
  const avg = pro?.previous;
  return (
    <div className={s.page}>
      <div>
        <p className="overline">{eventTime(party.starts_at)}</p>
        <h2>{party.title}</h2>
      </div>

      <section className={s.tiles} aria-label="Summary">
        <Tile
          label="Going"
          value={summary.going}
          note={avg && versusAverage(summary.going, avg.avg_going)}
        />
        <Tile
          label="Checked in"
          value={summary.checked_in}
          note={
            data.started
              ? avg && versusAverage(summary.checked_in, avg.avg_checked_in)
              : "Once the party starts"
          }
        />
        <Tile
          label="Showed up"
          value={
            summary.show_up_rate === null ? "–" : percent(summary.show_up_rate)
          }
          note={
            summary.show_up_rate === null
              ? data.started
                ? "Nobody going yet"
                : "Once the party starts"
              : "of people going"
          }
        />
        <Tile
          label="Opened by"
          value={summary.opened_by}
          note={avg && versusAverage(summary.opened_by, avg.avg_opened_by)}
        />
      </section>

      <section className={s.card}>
        <h3>Reach</h3>
        <dl className={s.facts}>
          <Fact label="Saw it in a list" value={summary.seen_by} />
          <Fact label="Interested" value={summary.interested} />
          {party.is_private && (
            <Fact label="Waiting for approval" value={summary.requested} />
          )}
          <Fact label="Saved it" value={summary.saves} />
          <Fact label="Shared from the app" value={summary.shares} />
          <Fact label="Share link opens" value={summary.link_opens} />
          <Fact label="Chat invites sent" value={summary.invites_sent} />
        </dl>
      </section>

      {!data.started && summary.checked_in === 0 && (
        <p className={`muted ${s.hint}`}>
          Tick guests off on the{" "}
          <Link to={`/e/${party.id}/guests`}>guest list</Link> as they arrive,
          or they can tap “I'm here” at the party. That's how show-ups and
          arrival times are counted.
        </p>
      )}

      {pro && (
        <>
          <section className={s.card}>
            <h3>How guests found it</h3>
            {pro.sources.length ? (
              <Bars
                rows={pro.sources.map((r) => ({
                  label: SOURCE_LABEL[r.source],
                  value: r.guests,
                }))}
                unit="guest"
              />
            ) : (
              <p className="muted">
                Once people say they're going, you'll see where they came across
                your party.
              </p>
            )}
            {summary.going > 0 && (
              <p className={s.note}>
                {pro.repeat_guests > 0
                  ? `${pro.repeat_guests} of ${summary.going} going came to one of your earlier parties.`
                  : "Everyone going is new to your parties."}
              </p>
            )}
          </section>

          <section className={s.card}>
            <h3>When people said yes</h3>
            {summary.going ? (
              <Bars
                rows={pro.rsvp_timing.map((r) => ({
                  label: TIMING_LABEL[r.bucket],
                  value: r.going,
                }))}
                unit="guest"
              />
            ) : (
              <p className="muted">No one's going yet.</p>
            )}
          </section>

          <section className={s.card}>
            <h3>Arrivals</h3>
            {pro.arrivals.length ? (
              <>
                {pro.peak_arrival && (
                  <p className={s.note}>
                    Busiest from <strong>{clockTime(pro.peak_arrival)}</strong>{" "}
                    to{" "}
                    <strong>
                      {clockTime(
                        new Date(
                          Date.parse(pro.peak_arrival) + 30 * 60 * 1000,
                        ).toISOString(),
                      )}
                    </strong>
                  </p>
                )}
                <Bars
                  rows={pro.arrivals.map((r) => ({
                    label: clockTime(r.at),
                    value: r.count,
                  }))}
                  unit="arrival"
                />
              </>
            ) : (
              <p className="muted">No check-ins yet.</p>
            )}
          </section>

          {pro.previous.events.length > 0 && (
            <section className={s.card}>
              <h3>Your last parties</h3>
              <div className={s.scroll}>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Party</th>
                      <th scope="col">Going</th>
                      <th scope="col">Checked in</th>
                      <th scope="col">Opened by</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className={s.current}>
                      <th scope="row">This one</th>
                      <td>{summary.going}</td>
                      <td>{summary.checked_in}</td>
                      <td>{summary.opened_by}</td>
                    </tr>
                    {pro.previous.events.map((p) => (
                      <tr key={p.id}>
                        <th scope="row">
                          <Link to={`/e/${p.id}/insights`}>{p.title}</Link>
                          <span className="muted">
                            {" "}
                            · {dayLabel(p.starts_at)}
                          </span>
                        </th>
                        <td>{p.going}</td>
                        <td>{p.checked_in}</td>
                        <td>{p.opened_by}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      <p className={`muted ${s.small}`}>
        Counts only: insights never show who did what.
      </p>
    </div>
  );
}

function Tile({
  label,
  value,
  note,
}: {
  label: string;
  value: number | string;
  note?: string | null;
}) {
  return (
    <div className={s.tile}>
      <span className={s.value}>{value}</span>
      <span className={s.label}>{label}</span>
      {note && <span className={s.tileNote}>{note}</span>}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** One series of horizontal bars, values labelled, longest bar = the biggest value. */
function Bars({
  rows,
  unit,
}: {
  rows: { label: string; value: number }[];
  unit: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className={s.bars}>
      {rows.map((r, i) => (
        <li
          key={`${r.label}-${i}`}
          title={`${r.label}: ${r.value} ${r.value === 1 ? unit : `${unit}s`}`}
        >
          <span className={s.barLabel}>{r.label}</span>
          <span className={s.track}>
            {r.value > 0 && (
              <span
                className={s.bar}
                style={{ width: `${(100 * r.value) / max}%` }}
              />
            )}
          </span>
          <span className={s.barValue}>{r.value}</span>
        </li>
      ))}
    </ul>
  );
}
