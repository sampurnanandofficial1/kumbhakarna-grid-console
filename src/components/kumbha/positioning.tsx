import { AGGREGATOR_POSITIONING, FLEX_SERVICE } from "../../data/positioning";
import { sources } from "../../data/sources";
import { Panel, ProvenanceBadge } from "./ui";
export function AggregatorPositioning() {
  return (
    <Panel title="Designed aggregator integration · not connected">
      <p className="positioning-copy">{AGGREGATOR_POSITIONING}</p>
      <p className="positioning-copy">Battery-Switch: {FLEX_SERVICE}.</p>
      <div className="source-list">
        {sources
          .filter((s) => s.id.startsWith("derms"))
          .map((s) => (
            <a key={s.id} href={s.url ?? undefined} target="_blank" rel="noreferrer">
              <ProvenanceBadge kind="PUBLISHED" />
              <div>
                <b>{s.label.replace(/^PUBLISHED · /, "")}</b>
                <small>{s.url}</small>
              </div>
            </a>
          ))}
      </div>
    </Panel>
  );
}
