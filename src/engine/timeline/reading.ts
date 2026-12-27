import { damp } from '../../utils/math';

const LAMBDA = 6.5;

/**
 * The way from one list entry to the next. Where `SceneFrame.focus` can stop halfway between two
 * entries, `eased` always comes to rest on one.
 */
export class Reading {
  entry = 0;
  eased = 0;
  private led = 0;

  update(entry: number, delta: number, exact: boolean): void {
    this.entry = entry;
    if (exact) {
      this.led = this.eased = entry;
      return;
    }
    // Two easings in a row: it sets off as softly as it arrives.
    this.led = damp(this.led, entry, LAMBDA, delta);
    this.eased = damp(this.eased, this.led, LAMBDA, delta);
  }
}
