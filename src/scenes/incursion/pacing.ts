import { MonotoneCurve } from '../../utils/curve';

/**
 * How scrolling is spent on Chapter I. The shot itself (camera, gate, seam, light) is authored in
 * shot time, 0..1; this curve decides how much of the page each part of it gets. Retiming the
 * scroll here can never pull the camera and the effects out of step.
 *
 * Scroll:  0      .18         .44            .63          .88       1
 * Shot:    0      .25         .64            .82          .93       1
 *          hold | approach  | gate forms   | held ring, then the breach | clear
 *
 * The breach (shot .84 to .93) is only a twelfth of the shot but gets a fifth of the scroll.
 */
const PACING = new MonotoneCurve([0, 0.18, 0.44, 0.63, 0.88, 1], [0, 0.25, 0.64, 0.82, 0.93, 1]);

export const shotTime = (scroll: number): number => PACING.at(scroll);
