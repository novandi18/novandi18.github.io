import { memo } from 'react';
import { GITHUB } from '../../content/identity';
import { PROJECTS } from '../../content/projects';
import type { Project } from '../../content/types';
import { Chapter } from '../Chapter';
import { Arrow } from '../glyphs';
import { ProjectDialog, projectDialogId } from '../ProjectDialog';
import { SmartLink } from '../SmartLink';
import { useModalDialog } from '../useModalDialog';

function Artifact({ project }: { project: Project }) {
  const { dialogRef, open, close, restoreFocus } = useModalDialog();
  return (
    <li id={`artifact-${project.id}`} className="work rise" data-project={project.id} data-focus={project.id} data-select>
      <p className="work__kind">{project.kind}</p>
      <h3 className="work__title">
        {/* The command opens the dialog natively before hydration or without script; once the
            handler exists it takes over, because it also remembers the opener. */}
        <button
          type="button"
          aria-haspopup="dialog"
          {...{ command: 'show-modal', commandfor: projectDialogId(project) }}
          onClick={(event) => {
            event.preventDefault();
            open(event.currentTarget);
          }}
        >
          {project.title}
        </button>
      </h3>
      <p className="work__summary">{project.summary}</p>
      <p className="work__access">
        {project.link ? (
          <SmartLink className="text-link" href={project.link.href}>
            Source<span className="vh"> of {project.title}</span> <Arrow to="out" />
          </SmartLink>
        ) : (
          <span className="work__restricted">Internal, no public link</span>
        )}
      </p>
      <ProjectDialog project={project} dialogRef={dialogRef} onRequestClose={close} onClosed={restoreFocus} />
    </li>
  );
}

export const Artifacts = memo(function Artifacts() {
  return (
    <Chapter
      id="artifacts"
      lede="Five projects, all open on GitHub. Choose a title to open its file."
    >
      <ol className="works">
        {PROJECTS.map((project) => (
          <Artifact key={project.id} project={project} />
        ))}
      </ol>
      <p className="works__exit">
        <SmartLink className="text-link" href={GITHUB.href}>
          Everything public, on GitHub <Arrow to="out" />
        </SmartLink>
      </p>
    </Chapter>
  );
});
