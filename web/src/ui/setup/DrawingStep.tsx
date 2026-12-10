import { useT } from '../../lib/i18n';
import { barsTotal } from '../../lib/specForm';
import { DimensionChain } from '../draw/DimensionChain';
import { FiguredPlan } from './FiguredPlan';
import { FiguredSection } from './FiguredSection';
import { GradeCuts } from './GradeCuts';
import { BarFigures, FiguredMember } from './Members';
import { S8_WORDS } from './s8-words';
import type { NewProjectState } from './useNewProject';

/** Step one, the drawing's side of the sheet: the plan, the section, the grades. */
export function DrawingField({ p }: { p: NewProjectState }) {
  const { t } = useT();
  const { form } = p;
  const chains =
    p.openChains.length > 0 ? (
      <div className="np-chains">
        {p.openChains.map(({ key, chain }) => (
          <DimensionChain key={key} bays={chain.bays} overall={chain.overall} width={300} letters={key === 'baysZ'} sameWithin={chain.sameWithin} />
        ))}
      </div>
    ) : undefined;

  return (
    <>
      <FiguredPlan baysX={p.baysX} baysZ={p.baysZ} boxed={p.boxedIds} reveal={p.reveal} waiting={p.busy} onFigure={p.setBay} onAdd={p.addBay} onRemove={p.removeBay} onTouch={p.onTouch} below={chains} />
      <FiguredSection
        storeys={p.storeys}
        slab={form.slab}
        storeyHeight={form.storeyHeight}
        plinth={form.plinth}
        boxed={p.boxedIds}
        reveal={p.reveal}
        onFigure={(key, value) => p.update({ [key]: value })}
        onStoreys={p.setStoreys}
        onStoreysSeen={p.seenStoreys}
        onTouch={p.onTouch}
      />
      <GradeCuts concrete={form.concreteGrade} steel={form.steelGrade} boxed={p.boxedIds} onChange={(key, value) => p.update({ [key]: value })} onTouch={p.onTouch} />
      <span className="sr" id="np-chk">
        {t(...S8_WORDS.check)}
      </span>
    </>
  );
}

/** Step one, the strip's side: the main bars as four figures over the column and beam details. */
export function DrawingPanel({ p }: { p: NewProjectState }) {
  const { form } = p;
  return (
    <section className="view v-mem">
      <BarFigures text={form.columnBars} boxed={p.boxedIds} reveal={p.reveal} onChange={(columnBars) => p.update({ columnBars })} onTouch={p.onTouch} />
      <div className="mems">
        <FiguredMember kind="column" width={form.columnX} depth={form.columnZ} bars={barsTotal(form.columnBars)} boxed={p.boxedIds} reveal={p.reveal} onFigure={(key, value) => p.update({ [key]: value })} onTouch={p.onTouch} />
        <FiguredMember kind="beam" width={form.beamWidth} depth={form.beamDepth} boxed={p.boxedIds} reveal={p.reveal} onFigure={(key, value) => p.update({ [key]: value })} onTouch={p.onTouch} />
      </div>
    </section>
  );
}
