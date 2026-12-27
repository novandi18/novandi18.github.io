import type { MouseEvent, RefObject } from 'react';
import type { Project } from '../content/types';
import { Arrow, Cross } from './glyphs';
import { SmartLink } from './SmartLink';

interface ProjectDialogProps {
  project: Project;
  dialogRef: RefObject<HTMLDialogElement | null>;
  onRequestClose(): void;
  onClosed(): void;
}

export function projectDialogId(project: Project): string {
  return `project-${project.id}`;
}

export function ProjectDialog({ project, dialogRef, onRequestClose, onClosed }: ProjectDialogProps) {
  const id = projectDialogId(project);
  const titleId = `${id}-title`;
  const closeOnBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) onRequestClose();
  };
  return (
    <dialog
      ref={dialogRef}
      id={id}
      className="file"
      aria-labelledby={titleId}
      onClose={onClosed}
      onClick={closeOnBackdrop}
    >
      <div className="file__sheet">
        {/* method=dialog closes natively, with or without script. */}
        <form method="dialog" className="file__bar">
          <button type="submit" className="quiet-button">
            Close <Cross />
          </button>
        </form>
        <p className="file__kind">{project.kind}</p>
        <h3 id={titleId} className="file__title">
          {project.title}
        </h3>
        <p className="file__summary">{project.summary}</p>
        <dl className="file__facts">
          {project.problem && (
            <div>
              <dt>Problem</dt>
              <dd>{project.problem}</dd>
            </div>
          )}
          {project.purpose && (
            <div>
              <dt>Purpose</dt>
              <dd>{project.purpose}</dd>
            </div>
          )}
          {project.role && (
            <div>
              <dt>Role</dt>
              <dd>{project.role}</dd>
            </div>
          )}
          <div>
            <dt>Solution</dt>
            <dd>
              <ul>
                {project.solution.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </dd>
          </div>
          <div>
            <dt>Technologies</dt>
            <dd>{project.technologies.join(', ')}</dd>
          </div>
          <div>
            <dt>Access</dt>
            <dd>
              {project.access}
              {project.link && (
                <SmartLink className="text-link file__link" href={project.link.href}>
                  {project.link.label} <Arrow to="out" />
                </SmartLink>
              )}
            </dd>
          </div>
        </dl>
      </div>
    </dialog>
  );
}
