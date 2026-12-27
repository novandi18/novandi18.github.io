import { BufferAttribute, Group, PerspectiveCamera, Vector3, Vector4, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { CAPABILITIES } from '../../src/content/capabilities';
import { CERTIFICATIONS, EDUCATION, EXPERIENCE, RECOGNITION } from '../../src/content/chronicle';
import { PROJECTS } from '../../src/content/projects';
import { SIGNS } from '../../src/content/signs';
import { packSigns } from '../../src/effects/arcane/glyphs';
import { createShardRing, PART, type ShardRingShape } from '../../src/effects/arcane/shards';
import { emitField } from '../../src/effects/relics/field';
import { createRelicGeometry } from '../../src/effects/relics/parts';
import { SharedAssets } from '../../src/engine/sharedAssets';
import { applyPose, CameraTrack, createPose } from '../../src/engine/timeline/camera';
import { compose } from '../../src/engine/timeline/compose';
import { Reading } from '../../src/engine/timeline/reading';
import { focusAt } from '../../src/engine/timeline/scroll';
import { STORY_END } from '../../src/engine/timeline/story';
import { ARCHITECT, ARCHITECT_CAMERA, NEXT_LIGHT } from '../../src/scenes/architect/shot';
import { FORMS } from '../../src/scenes/artifacts/forms';
import { approach, ARRIVAL, ARTIFACTS_CAMERA, ORBIT, ORBIT_CENTER, release } from '../../src/scenes/artifacts/shot';
import { EMBLEMS, gimbal, outline, threshold } from '../../src/scenes/chronicles/forms';
import { CLOSING, COUNT, decimalYear, heightOf, LOOP, PATHS, starAt, STARS } from '../../src/scenes/constellation';
import { DISRUPTOR, DISRUPTOR_CAMERA, FISSURE } from '../../src/scenes/disruptor/shot';
import { HERO_CAMERA } from '../../src/scenes/incursion/shot';
import { createMoulding, FRAME_WIDTH } from '../../src/effects/gallery/HungPicture';
import { createMirror } from '../../src/effects/water/Mirror';
import { hangIn } from '../../src/engine/timeline/stageBox';
import { CHRONICLES_CAMERA } from '../../src/scenes/chronicles/shot';
import { CAMERA_KEYS, SCENES } from '../../src/scenes/registry';
import { CLEARANCE, createDock, dockPicture } from '../../src/scenes/sea/dock';
import { CAROUSEL, LEVEL, STANDING, STANDING_NARROW } from '../../src/scenes/sea/shot';
import { strokePath } from '../../src/utils/strokes';

describe('composed poses', () => {
  it('puts the subject where the shot asks for it', () => {
    for (const at of [[-0.78, 0], [0.42, -0.1], [0, 0]] as const) {
      const pose = compose([0.2, 0.44, -4.45], ARCHITECT.center, at, 42);
      const camera = new PerspectiveCamera(42, 16 / 9, 0.01, 100);
      camera.position.set(...pose.position);
      camera.lookAt(...pose.target);
      camera.updateMatrixWorld();
      const seen = new Vector3(...ARCHITECT.center).project(camera);
      expect(seen.x).toBeCloseTo(at[0], 3);
      expect(seen.y).toBeCloseTo(at[1], 3);
    }
  });
});

describe('reading focus', () => {
  const entries = [100, 300, 700];
  it('is a fractional index held at both ends', () => {
    expect(focusAt(entries, 0)).toBe(0);
    expect(focusAt(entries, 200)).toBeCloseTo(0.5);
    expect(focusAt(entries, 300)).toBe(1);
    expect(focusAt(entries, 500)).toBeCloseTo(1.5);
    expect(focusAt(entries, 9000)).toBe(2);
  });
  it('copes with lists too short to move through', () => {
    expect(focusAt([], 50)).toBe(0);
    expect(focusAt([10], 50)).toBe(0);
  });
});

describe('reading one entry at a time', () => {
  it('always comes to rest on the entry, without overshooting it', () => {
    const reading = new Reading();
    let last = 0;
    for (let i = 0; i < 240; i++) {
      reading.update(3, 1 / 60, false);
      expect(reading.eased).toBeGreaterThanOrEqual(last);
      expect(reading.eased).toBeLessThanOrEqual(3);
      last = reading.eased;
    }
    expect(reading.eased).toBeCloseTo(3, 4);
  });
  it('sets off softly', () => {
    const reading = new Reading();
    reading.update(1, 1 / 60, false);
    const first = reading.eased;
    reading.update(1, 1 / 60, false);
    expect(first).toBeLessThan(0.02);
    expect(reading.eased - first).toBeGreaterThan(first);
  });
  it('is there at once in a frozen frame', () => {
    const reading = new Reading();
    reading.update(4, 0, true);
    expect(reading.eased).toBe(4);
  });
});

describe('shared assets', () => {
  it('delivers to those who asked before the owner built it', async () => {
    const assets = new SharedAssets();
    const early = assets.need('sky');
    const made = { dispose: () => undefined };
    await assets.share('sky', () => Promise.resolve(made));
    expect(await early).toBe(made);
    expect(await assets.need('sky')).toBe(made);
  });
});

describe('relics', () => {
  it('gives every published project its own, and no relic to anything else', () => {
    expect(Object.keys(FORMS).sort()).toEqual(PROJECTS.map(({ id }) => id).sort());
    const plans = Object.values(FORMS).map(({ parts }) => parts.map(({ kind }) => kind).sort().join());
    expect(new Set(plans).size).toBe(plans.length);
  });
  for (const [name, form] of Object.entries({ ...FORMS, gimbal: gimbal([1, 1, 1], 1), threshold })) {
    it(`builds ${name} as sound geometry within reach of its light`, () => {
      const geometry = createRelicGeometry(form.parts);
      const normal = geometry.getAttribute('normal') as BufferAttribute;
      const at = new Vector3();
      for (let i = 0; i < normal.count; i++) expect(at.fromBufferAttribute(normal, i).length()).toBeCloseTo(1, 2);
      expect(Array.from(geometry.getAttribute('position').array).every(Number.isFinite)).toBe(true);
      expect(emitField(form.parts)).toContain('float relicField(vec3 p)');
      expect(emitField(form.parts)).not.toMatch(/NaN|undefined|Infinity/);
      geometry.dispose();
    });
  }
  it('meets the camera exactly where Chapter III lets go of it', () => {
    expect(DISRUPTOR_CAMERA.at(-1)!.pose).toEqual(ARRIVAL);
    expect(approach(3.33, new Vector3()).distanceTo(ORBIT_CENTER)).toBeCloseTo(0, 6);
    expect(ORBIT.front.dot(ORBIT.axis)).toBeCloseTo(0, 6);
    expect(ORBIT.front.dot(ORBIT.side)).toBeCloseTo(0, 6);
  });
});

describe('the way from the orbit to the stars', () => {
  /** Where relic `i` is while it leaves, with the last project still in front. */
  const placeAt = (i: number, story: number) => {
    const angle = ((i - PROJECTS.length + 1) * Math.PI * 2) / PROJECTS.length;
    const place = approach(story, new Vector3())
      .addScaledVector(ORBIT.front, Math.cos(angle) * ORBIT.radius)
      .addScaledVector(ORBIT.side, Math.sin(angle) * ORBIT.radius);
    return { place, gone: release(i, story, place) };
  };

  it('starts on the orbit and ends exactly on a star', () => {
    PROJECTS.forEach((_, i) => {
      expect(placeAt(i, 3.86).gone).toBe(0);
      const { place, gone } = placeAt(i, 4.1);
      expect(gone).toBe(1);
      expect(place.distanceTo(starAt(i))).toBeLessThan(1e-6);
    });
  });

  it('keeps the relics clear of one another on a wide screen', () => {
    const track = new CameraTrack(CAMERA_KEYS);
    const pose = createPose();
    const camera = new PerspectiveCamera(48, 16 / 9, 0.01, 100);
    for (let story = 3.88; story < 4.08; story += 0.005) {
      applyPose(camera, track.evaluate(story, pose), 16 / 9);
      camera.updateMatrixWorld();
      const seen = PROJECTS.map((_, i) => {
        const { place, gone } = placeAt(i, story);
        const away = -place.clone().applyMatrix4(camera.matrixWorldInverse).z;
        const at = place.project(camera);
        const size = ORBIT.scale * (1 + ((i === 0 ? 0.62 : 0.42) - 1) * gone);
        return { x: at.x * (16 / 9), y: at.y, radius: size / away / Math.tan((camera.fov * Math.PI) / 360), gone };
      }).filter(({ y, radius, gone }) => gone > 0.02 && Math.abs(y) < 1 + radius);
      seen.forEach((a, i) => seen.slice(0, i).forEach((b) => {
        // Their outlines fill about three quarters of the circle around them.
        expect(Math.hypot(a.x - b.x, a.y - b.y) / (a.radius + b.radius), `at ${story.toFixed(3)}`).toBeGreaterThan(0.75);
      }));
    }
  });
});

describe('constellation', () => {
  it('has one star for every published entry, and none besides', () => {
    const entries = [...EXPERIENCE, ...EDUCATION, ...CERTIFICATIONS, ...RECOGNITION].map(({ id }) => id);
    expect(STARS.map(({ id }) => id)).toEqual(entries);
    expect(COUNT.experience + COUNT.education + COUNT.credential).toBe(STARS.length);
  });
  it('is a chronology: later is higher', () => {
    expect(decimalYear('2025-06')).toBeCloseTo(2025 + 5 / 12);
    for (let year = 2017; year < 2027; year += 0.25) expect(heightOf(year + 0.25)).toBeGreaterThan(heightOf(year));
    for (const layer of ['experience', 'education'] as const) {
      const heights = STARS.filter((star) => star.layer === layer).map(({ place }) => place.y);
      expect(heights).toEqual([...heights].sort((a, b) => b - a));
    }
    for (const { layer, date, place } of STARS) {
      if (layer !== 'credential') continue;
      expect(place.y).toBeGreaterThanOrEqual(heightOf(date) - 1e-6);
      expect(place.y).toBeLessThanOrEqual(heightOf(date + 1) + 1e-6);
    }
  });
  it('joins neighbours of one kind only', () => {
    expect(PATHS).toHaveLength(STARS.length - 3);
    for (const [a, b] of PATHS) {
      expect(b).toBe(a + 1);
      expect(STARS[a]!.layer).toBe(STARS[b]!.layer);
    }
  });
});

describe('the chart becomes a doorway', () => {
  it('runs through every star once, along lines the chart has', () => {
    expect([...LOOP].sort((a, b) => a - b)).toEqual(STARS.map((_, i) => i));
    const drawn = new Set([...PATHS, ...CLOSING].map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));
    LOOP.forEach((star, i) => {
      const next = LOOP[(i + 1) % LOOP.length]!;
      expect(drawn).toContain(`${Math.min(star, next)}-${Math.max(star, next)}`);
    });
  });

  it('draws the whole frame with straight lines, whatever the number of entries', () => {
    for (const count of [4, 9, STARS.length, 31]) {
      const points = outline(count);
      expect(points).toHaveLength(count);
      points.forEach(([x, y], i) => {
        const [tx, ty] = points[(i + 1) % count]!;
        // Each line keeps to one side of the frame, so none of them cuts a corner.
        expect(Math.min(Math.abs(tx - x), Math.abs(ty - y))).toBeLessThan(1e-9);
        expect(Math.hypot(tx - x, ty - y)).toBeGreaterThan(0.05);
      });
    }
  });

  it('gives every role an instrument of its own', () => {
    const emblems = EXPERIENCE.map(({ id }) => EMBLEMS[id]);
    expect(emblems.every(Boolean)).toBe(true);
    expect(new Set(emblems.map((emblem) => JSON.stringify(emblem))).size).toBe(EXPERIENCE.length);
    // Cast from the same pieces: one shader program serves them all.
    const programs = EXPERIENCE.map(({ id }) => emitField(gimbal([1, 1, 1], 1, EMBLEMS[id]).parts));
    expect(new Set(programs).size).toBe(1);
  });
});

describe('scene registry', () => {
  it('covers the whole story with ranges that make sense', () => {
    for (const { from, to } of SCENES) {
      expect(from).toBeLessThan(to);
      expect(from).toBeGreaterThanOrEqual(0);
      expect(to).toBeLessThanOrEqual(STORY_END);
    }
    expect(SCENES.some(({ from, to }) => from === 0 && to === STORY_END)).toBe(true);
  });

  it('leaves the approved flight of Chapter I exactly as it was', () => {
    // The key that followed the hero when it was approved. Curves look one key ahead.
    const next = { at: 1.5, pose: { position: [0.2, 0.1, -4.2], target: [6, 0.8, -9], fov: 46 } } as const;
    const approved = new CameraTrack([...HERO_CAMERA, next]);
    const now = new CameraTrack(CAMERA_KEYS);
    const [a, b] = [createPose(), createPose()];
    for (let story = 0; story <= 1; story += 0.01) {
      approved.evaluate(story, a);
      now.evaluate(story, b);
      expect(b.position.distanceTo(a.position), `story ${story.toFixed(2)}`).toBeLessThan(1e-9);
      expect(b.fov).toBeCloseTo(a.fov, 9);
      expect(b.quaternion.angleTo(a.quaternion)).toBeLessThan(1e-6);
    }
  });

  it('keeps the camera outside both worlds of Chapters II and III', () => {
    const track = new CameraTrack(CAMERA_KEYS);
    const pose = createPose();
    const camera = new PerspectiveCamera();
    for (let story = 1; story <= 3.5; story += 0.01) {
      track.evaluate(story, pose);
      applyPose(camera, pose, 16 / 9);
      for (const center of [ARCHITECT.center, DISRUPTOR.center]) {
        expect(camera.position.distanceTo(new Vector3(...center)), `story ${story.toFixed(2)}`).toBeGreaterThan(1.15);
      }
    }
  });

  it('leaves the approved flight of Chapters II and III exactly as it was', () => {
    // The key that followed them when they were approved. Curves look one key ahead.
    const next = { at: 3.5, pose: { position: [1.4, 1.4, -11.4], target: [5, 2, -18], fov: 46 } } as const;
    const approved = new CameraTrack([...HERO_CAMERA, ...ARCHITECT_CAMERA, ...DISRUPTOR_CAMERA, next]);
    const now = new CameraTrack(CAMERA_KEYS);
    const [a, b] = [createPose(), createPose()];
    for (let story = 1; story <= 3.22; story += 0.02) {
      approved.evaluate(story, a);
      now.evaluate(story, b);
      expect(a.position.distanceTo(b.position)).toBeLessThan(1e-6);
      expect(a.quaternion.angleTo(b.quaternion)).toBeLessThan(1e-3);
      expect(a.fov).toBeCloseTo(b.fov, 6);
    }
  });

  it('leaves the approved flight of Chapters IV and V as it was', () => {
    // The key that followed them when they were approved. Curves look one key ahead.
    const next = { at: 5.5, pose: { position: [0, 0.2, -15.4], target: [-4.5, 1, -23], fov: 46 } } as const;
    const approved = new CameraTrack([...HERO_CAMERA, ...ARCHITECT_CAMERA, ...DISRUPTOR_CAMERA, ...ARTIFACTS_CAMERA, ...CHRONICLES_CAMERA, next]);
    const now = new CameraTrack(CAMERA_KEYS);
    const [a, b] = [createPose(), createPose()];
    for (let story = 3; story <= 5.18; story += 0.01) {
      approved.evaluate(story, a);
      now.evaluate(story, b);
      // The last stretch, inside the cloud, is free to turn toward the sea.
      expect(a.position.distanceTo(b.position), `story ${story.toFixed(2)}`).toBeLessThan(story <= 5.1 ? 1e-6 : 0.06);
      expect(a.quaternion.angleTo(b.quaternion)).toBeLessThan(1e-3);
    }
  });

  it('holds the camera all but still while the projects and the roles are read', () => {
    const track = new CameraTrack(CAMERA_KEYS);
    const [a, b] = [createPose(), createPose()];
    for (const [from, to, reach] of [[3.36, 3.86, 0.15], [4.14, 4.5, 0.15], [5.32, 5.76, 0.45]] as const) {
      track.evaluate(from, a);
      for (let story = from; story <= to; story += 0.02) {
        track.evaluate(story, b);
        expect(a.position.distanceTo(b.position)).toBeLessThan(reach);
        expect(a.quaternion.angleTo(b.quaternion)).toBeLessThan(0.06);
      }
    }
  });

  it('lights the wreckage of Chapter II from where the molten fissure of Chapter III really is', () => {
    const fissure = new Vector3(...DISRUPTOR.center).addScaledVector(FISSURE.opening, 0.9);
    expect(fissure.distanceTo(new Vector3(...NEXT_LIGHT))).toBeLessThan(0.3);
  });

  it('circles the blue world by 10 to 20 degrees while its chapter is read', () => {
    const [arrive, , leave] = ARCHITECT_CAMERA.map(({ pose }) =>
      new Vector3(...pose.position).sub(new Vector3(...ARCHITECT.center)).setY(0),
    );
    const degrees = (arrive!.angleTo(leave!) * 180) / Math.PI;
    expect(degrees).toBeGreaterThan(10);
    expect(degrees).toBeLessThan(20);
  });
});

describe('the still sea', () => {
  const at = (story: number, aspect: number): PerspectiveCamera => {
    const camera = new PerspectiveCamera(40, aspect, 0.01, 400);
    applyPose(camera, new CameraTrack(CAMERA_KEYS).evaluate(story, createPose()), aspect);
    return camera;
  };

  it('stays below the visitor from the doorway to the end', () => {
    for (let story = 5.08; story <= STORY_END; story += 0.02) expect(at(story, 16 / 9).position.y - LEVEL, `story ${story.toFixed(2)}`).toBeGreaterThan(0.55);
  });

  it('hangs each frame exactly around the picture on the page, clear of the water', () => {
    for (const [width, height, box] of [
      [1920, 1080, { left: 800, top: 180, width: 870, height: 624 }],
      [2560, 1440, { left: 1500, top: 250, width: 560, height: 838 }],
      [390, 844, { left: 24, top: 380, width: 342, height: 245 }],
    ] as const) {
      const { places } = hangIn({ from: 0, to: 1, boxes: [box] }, width, height);
      for (const story of [5.2, 5.5, 5.75]) {
        const camera = at(story, width / height);
        const { position, halfWidth, halfHeight, unit } = dockPicture(places[0]!, camera, createDock());
        const corner = (x: number, y: number): Vector3 => new Vector3(x * halfWidth, y * halfHeight, 0).applyQuaternion(camera.quaternion).add(position);
        const [low, high] = [corner(-1, -1).project(camera), corner(1, 1).project(camera)];
        expect(((low.x + 1) / 2) * width).toBeCloseTo(box.left, 3);
        expect(((1 - low.y) / 2) * height).toBeCloseTo(box.top + box.height, 3);
        expect(((high.x + 1) / 2) * width).toBeCloseTo(box.left + box.width, 3);
        expect(((1 - high.y) / 2) * height).toBeCloseTo(box.top, 3);
        const foot = new Vector3(0, -halfHeight - unit * FRAME_WIDTH, 0).applyQuaternion(camera.quaternion).add(position);
        expect(foot.y - LEVEL).toBeGreaterThan(CLEARANCE * 0.6);
      }
    }
  });

  it('frames any picture with one closed moulding, mitred at the corners', () => {
    const moulding = createMoulding();
    const [position, profile] = [moulding.getAttribute('position'), moulding.getAttribute('aProfile')];
    const ends = new Map<string, number>();
    for (let i = 0; i < position.count; i++) {
      expect(Math.abs(position.getX(i)) + Math.abs(position.getY(i))).toBe(2);
      expect(Math.hypot(profile.getZ(i), profile.getW(i))).toBeCloseTo(1, 5);
      const key = [position.getX(i), position.getY(i), profile.getX(i).toFixed(4), profile.getY(i).toFixed(4)].join(':');
      ends.set(key, (ends.get(key) ?? 0) + 1);
    }
    // Each point of the profile is shared by two faces, and each corner by two sides.
    expect([...ends.values()].every((count) => count === 4)).toBe(true);
    moulding.dispose();
  });

  it('mirrors each point where the water shows it, and nothing from under the surface', () => {
    const mirror = createMirror(LEVEL);
    let clipOf: (point: Vector3) => Vector4 = () => new Vector4();
    const stub = {
      getRenderTarget: () => null, setRenderTarget: () => undefined, getClearAlpha: () => 1,
      getClearColor: () => undefined, setClearColor: () => undefined, clear: () => undefined,
      render: (_: unknown, under: PerspectiveCamera) => {
        const seen = under.projectionMatrix.clone().multiply(under.matrixWorldInverse);
        clipOf = (point) => new Vector4(point.x, point.y, point.z, 1).applyMatrix4(seen);
      },
    } as unknown as WebGLRenderer;
    const place = (point: Vector3): [number, number] => {
      const { x, y, w } = new Vector4(point.x, point.y, point.z, 1).applyMatrix4(mirror.toImage);
      return [x / w, y / w];
    };
    for (const story of [5.5, 6.1, 7]) {
      const camera = at(story, 16 / 9);
      mirror.render(stub, new Group(), camera, 1600, 900);
      for (const offset of [new Vector3(0, 1, 0), new Vector3(0.8, 0.2, 0.3), new Vector3(-0.9, -0.6, 0)]) {
        const above = STANDING.middle.clone().add(offset);
        // Where the line of sight to its mirror image crosses the surface.
        const image = above.clone().setY(2 * LEVEL - above.y);
        const share = (camera.position.y - LEVEL) / (camera.position.y - image.y);
        const surface = camera.position.clone().lerp(image, share);
        expect(surface.y).toBeCloseTo(LEVEL, 6);
        const [here, there] = [place(above), place(surface)];
        expect(here[0]).toBeCloseTo(there[0], 5);
        expect(here[1]).toBeCloseTo(there[1], 5);
        const kept = clipOf(above);
        expect(kept.z).toBeGreaterThan(-kept.w);
        const sunk = clipOf(image);
        expect(sunk.z).toBeLessThan(-sunk.w);
      }
    }
    mirror.dispose();
  });

  it('keeps the ring in front of the camera, and the portal beside the copy or above it', () => {
    for (const story of [5.2, 5.8, 6, 6.2, 7]) {
      const eye = at(story, 16 / 9).position;
      expect(Math.hypot(eye.x - CAROUSEL.middle.x, eye.z - CAROUSEL.middle.z)).toBeGreaterThan(CAROUSEL.radius + 1);
      expect(eye.distanceTo(STANDING.middle)).toBeGreaterThan(STANDING.radius * 3);
    }
    const wide = STANDING.middle.clone().project(at(7, 16 / 9));
    expect(wide.x).toBeGreaterThan(0.35);
    expect(wide.x).toBeLessThan(0.5);
    const narrow = STANDING_NARROW.clone().project(at(7, 390 / 844));
    expect(Math.abs(narrow.x)).toBeLessThan(0.2);
    expect(narrow.y).toBeGreaterThan(0.45);
  });
});

describe('signs', () => {
  it('gives every capability its own, in as many strokes as the shader reads', () => {
    expect(Object.keys(SIGNS).sort()).toEqual(CAPABILITIES.map(({ id }) => id).sort());
    for (const strokes of Object.values(SIGNS)) {
      expect(strokes.length).toBeGreaterThan(2);
      expect(strokes.length).toBeLessThanOrEqual(6);
      for (const stroke of strokes) expect(strokePath(stroke)).toMatch(/^M[-\d. LAZ]+$/);
    }
    const texture = packSigns(Object.values(SIGNS));
    expect(texture.image.height).toBe(4);
    texture.dispose();
  });
});

describe('shard ring', () => {
  const flat: ShardRingShape = {
    form: 'flat', inner: 1.3, outer: 1.5, thickness: 0.04, bevel: 0.007, pieces: [40, 2], seed: 11, origin: 0.1,
  };

  for (const form of ['flat', 'hoop'] as const) {
    it(`is a closed ${form} solid whose surface faces outward`, () => {
      const geometry = createShardRing({ ...flat, form });
      const position = geometry.getAttribute('position');
      const normal = geometry.getAttribute('normal');
      const index = geometry.getIndex()!;
      const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
      let volume = 0;
      let wrong = 0;
      let area = 0;
      for (let i = 0; i < index.count; i += 3) {
        a.fromBufferAttribute(position, index.getX(i));
        b.fromBufferAttribute(position, index.getX(i + 1));
        c.fromBufferAttribute(position, index.getX(i + 2));
        n.fromBufferAttribute(normal, index.getX(i));
        volume += a.dot(b.clone().cross(c)) / 6;
        const face = b.sub(a).cross(c.sub(a));
        area += face.length() / 2;
        if (face.dot(n) < 0) wrong += face.length() / 2;
      }
      expect(wrong / area).toBeLessThan(0.002);
      // Cracks have no width, so the pieces add up to the plate, less its bevels.
      const plate = Math.PI * (1.5 ** 2 - 1.3 ** 2) * 0.04;
      expect(volume).toBeGreaterThan(plate * 0.96);
      expect(volume).toBeLessThan(plate * 1.005);
      geometry.dispose();
    });
  }

  it('shares crack edges exactly, so nothing shows while the ring is whole', () => {
    const geometry = createShardRing(flat);
    const position = geometry.getAttribute('position');
    const part = geometry.getAttribute('aPart');
    const seen = new Map<string, number>();
    for (let i = 0; i < position.count; i++) {
      if (part.getX(i) !== PART.broken || part.getY(i) !== 0) continue;
      const radius = Math.hypot(position.getX(i), position.getY(i));
      // At the rims a crack ends, and its last point belongs to one wall of each piece.
      if (Math.min(radius - flat.inner, flat.outer - radius) < flat.bevel + 1e-6) continue;
      const key = `${position.getX(i)}:${position.getY(i)}`;
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    // Every other point is shared by the walls of at least two pieces, two facets each.
    expect(seen.size).toBeGreaterThan(1000);
    expect(Math.min(...seen.values())).toBeGreaterThanOrEqual(4);
    geometry.dispose();
  });
});
