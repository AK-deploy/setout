import { useEffect } from 'react';
import { BRAND } from '../../../../shared/brand';
import { anchorLink } from '../../../../shared/qr/link';
import type { Project } from '../../../../shared/types';
import { ApiFailure } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { type OwnProject, forgetJob, rememberJob, useProject } from '../../lib/project';
import { Link, paths } from '../../lib/router';
import { FloorSheetDrawing } from '../draw/FloorSheetDrawing';
import { KeyPlan } from '../draw/KeyPlanView';
import { planGrid } from '../draw/run';
import { FailureState, Key, Sheet, TitleBlock } from '../kit';
import { JobBlock, JobGo, JobMark, Places } from './JobBlock';
import { jobFacts } from './jobs';
import { Wordmark } from './Wordmark';
import './start.css';

const ORIGIN = () => (typeof location === 'undefined' ? '' : location.origin);

/** A job's small picture: its floor sheet, or the bare grid of a job that has none. Decoration. */
export function JobThumb({ project }: { project: Project }) {
  const floor = jobFacts(project, 'en').floor;
  return floor ? (
    <FloorSheetDrawing project={project} anchor={floor} link={anchorLink(ORIGIN(), project.id, floor.id)} form="thumb" />
  ) : (
    <KeyPlan {...planGrid(project)} size={64} decorative />
  );
}

function gone(failure: unknown): boolean {
  return failure instanceof ApiFailure && failure.status === 404;
}

/** A job the server no longer has is dropped from this phone's list, and the caller reads the list again. */
function useDropped(id: string, loaded: ReturnType<typeof useProject>, onGone: () => void): void {
  const dropped = loaded.state === 'error' && gone(loaded.failure);
  useEffect(() => {
    if (!dropped) return;
    forgetJob(id);
    onGone();
  }, [dropped, id]);
}

/** The job the page leads with: its sheet on the board (the field), then its title block and its places (the strip). */
function useLead(job: OwnProject, onGone: () => void) {
  const loaded = useProject(job.id);
  const { t, lang } = useT();
  useDropped(job.id, loaded, onGone);
  if (loaded.state === 'ready') {
    const p = loaded.project;
    const f = jobFacts(p, lang);
    const cover = f.floor ? (
      <Link className="cover" to={f.open} aria-label={t(`Floor sheet ${f.floor.id}, ${f.sub}`, `फ़्लोर शीट ${f.floor.id}, ${f.sub}`)}>
        <FloorSheetDrawing project={p} anchor={f.floor} link={anchorLink(ORIGIN(), p.id, f.floor.id)} />
      </Link>
    ) : (
      <Link className="cover" to={f.open} aria-label={t(`QR sheets, ${f.name}`, `QR शीट, ${f.name}`)}>
        <KeyPlan {...planGrid(p)} size={300} decorative />
      </Link>
    );
    const block = (
      <>
        <JobBlock lead pic={f.mark ? <JobMark id={f.mark} /> : undefined} name={f.name} sub={f.sub}>
          <JobGo to={f.check} ink alone={!f.floor} />
        </JobBlock>
        <Places kind="job" cells={f.places} />
      </>
    );
    return { cover, block };
  }
  if (loaded.state === 'loading') return { cover: <div className="cover" aria-busy="true" />, block: <JobBlock lead name={job.name} /> };
  if (gone(loaded.failure)) return { cover: null, block: null };
  return {
    cover: (
      <div className="cover">
        <FailureState failure={loaded.failure} onRetry={() => location.reload()} />
      </div>
    ),
    block: <JobBlock lead name={job.name} />,
  };
}

/** A job under the lead: a title block alone. Its name cell makes it the lead. */
function OlderJob({ job, onPick, onGone }: { job: OwnProject; onPick: () => void; onGone: () => void }) {
  const loaded = useProject(job.id);
  const { lang } = useT();
  useDropped(job.id, loaded, onGone);
  const pick = () => {
    rememberJob({ id: job.id, name: job.name });
    onPick();
  };
  if (loaded.state === 'ready') {
    const f = jobFacts(loaded.project, lang);
    return (
      <JobBlock old pic={<JobThumb project={loaded.project} />} name={f.name} sub={f.sub} to={paths.home} onPick={pick}>
        <JobGo to={f.check} alone />
      </JobBlock>
    );
  }
  if (loaded.state === 'error' && gone(loaded.failure)) return null;
  return <JobBlock old name={job.name} to={paths.home} onPick={pick} />;
}

/** The start page of a phone that holds jobs. `jobs` is never empty (the caller shows the first visit when it is); `onChange` is called when the list has changed (a job became the lead, or the server no longer has one), so that the caller reads it again. */
export function Returning({ jobs, onChange }: { jobs: readonly OwnProject[]; onChange: () => void }) {
  const { t } = useT();
  const lead = jobs[0] as OwnProject;
  const { cover, block } = useLead(lead, onChange);
  return (
    <Sheet
      className="s1r"
      h1={BRAND.name}
      field={cover}
      panel={
        <>
          <div className="wm-wrap ret-top">
            <Wordmark />
          </div>
          {block}
          {jobs.slice(1).map((j) => (
            <OlderJob key={j.id} job={j} onPick={onChange} onGone={onChange} />
          ))}
          <Places
            kind="app"
            cells={[
              { key: 'checks', to: paths.checks },
              { key: 'model', to: paths.model(lead.id) },
              { key: 'settings', to: paths.settings },
            ]}
          />
        </>
      }
      foot={
        <TitleBlock info={false}>
          <Key pictogram="sheet-new" to={paths.newProject}>
            {t('New project', 'नया प्रोजेक्ट')}
          </Key>
        </TitleBlock>
      }
    />
  );
}
