import { useEffect, useMemo } from 'react';
import {
  Bodies,
  Body,
  Composite,
  Engine,
  Events,
  Sleeping,
  type IEventCollision,
} from 'matter-js';

const STEP = 1000 / 60;
const PILL_HEIGHT = 44;
const WALL_INSET = 10;

type PoseListener = (left: number, top: number, angle: number) => void;
type Entry = {
  body: Body;
  width: number;
  landed: boolean;
  listener: PoseListener;
};

export type CarryPhysics = {
  add: (id: string, width: number, left: number, top: number, listener: PoseListener) => void;
  remove: (id: string) => void;
  dispose: () => void;
};

function createPhysics(
  width: number,
  bottom: number,
  reducedMotion: boolean,
  onPileHeight: (height: number) => void,
): CarryPhysics {
  const engine = Engine.create({ enableSleeping: true });
  engine.gravity.y = 1.15;
  engine.positionIterations = 8;
  engine.velocityIterations = 8;
  const floor = Bodies.rectangle(width / 2, bottom + 10, width + 100, 40, {
    isStatic: true,
    label: 'carry-floor',
    friction: 0.8,
  });
  Composite.add(engine.world, [
    floor,
    Bodies.rectangle(WALL_INSET - 24, bottom / 2, 48, bottom + 2000, { isStatic: true }),
    Bodies.rectangle(width - WALL_INSET + 24, bottom / 2, 48, bottom + 2000, { isStatic: true }),
  ]);

  const entries = new Map<string, Entry>();
  const byBody = new Map<number, Entry>();
  let frame: number | undefined;
  let previousTime = 0;
  let accumulator = 0;
  let lastHeightTime = 0;
  let lastHeight = 126;

  const markLanded = (event: IEventCollision<Engine>) => {
    for (const pair of event.pairs) {
      const a = byBody.get(pair.bodyA.id);
      const b = byBody.get(pair.bodyB.id);
      if (pair.bodyA === floor || a?.landed) {
        if (b) b.landed = true;
      }
      if (pair.bodyB === floor || b?.landed) {
        if (a) a.landed = true;
      }
    }
  };
  Events.on(engine, 'collisionStart', markLanded);
  Events.on(engine, 'collisionActive', markLanded);

  const reportHeight = (force = false) => {
    if (!force && engine.timing.timestamp - lastHeightTime < 100) return;
    lastHeightTime = engine.timing.timestamp;
    let top = bottom;
    for (const entry of entries.values()) {
      if (entry.landed) top = Math.min(top, entry.body.bounds.min.y);
    }
    const height = Math.min(bottom - 8, Math.max(126, bottom - top + 48));
    if (Math.abs(height - lastHeight) > 2 || force) {
      lastHeight = height;
      onPileHeight(height);
    }
  };

  const sync = () => {
    for (const { body, width: pillWidth, listener } of entries.values()) {
      const degrees = body.angle * 180 / Math.PI;
      // A capsule has 180-degree symmetry; keep its label upright without
      // changing the shape or position used by the collision solver.
      const readableDegrees = degrees - Math.round(degrees / 180) * 180;
      listener(
        body.position.x - pillWidth / 2,
        body.position.y - PILL_HEIGHT / 2,
        readableDegrees,
      );
    }
    reportHeight();
  };

  const tick = (time: number) => {
    frame = undefined;
    accumulator += previousTime ? Math.min(time - previousTime, 50) : STEP;
    previousTime = time;
    while (accumulator >= STEP) {
      Engine.update(engine, STEP);
      accumulator -= STEP;
    }
    sync();
    if ([...entries.values()].some(({ body }) => !body.isSleeping)) {
      frame = requestAnimationFrame(tick);
    } else {
      previousTime = 0;
      reportHeight(true);
    }
  };

  const wake = () => {
    for (const { body } of entries.values()) Sleeping.set(body, false);
    if (reducedMotion) {
      for (let step = 0; step < 300; step += 1) Engine.update(engine, STEP);
      sync();
      reportHeight(true);
    } else if (frame === undefined && entries.size) {
      previousTime = 0;
      frame = requestAnimationFrame(tick);
    }
  };

  const remove = (id: string) => {
    const entry = entries.get(id);
    if (!entry) return;
    Composite.remove(engine.world, entry.body);
    byBody.delete(entry.body.id);
    entries.delete(id);
    wake();
    reportHeight(true);
  };

  return {
    add(id, pillWidth, left, top, listener) {
      if (entries.has(id)) remove(id);
      const seed = [...id].reduce((sum, character) => sum + character.charCodeAt(0), 0);
      const direction = seed % 2 ? 1 : -1;
      const body = Bodies.rectangle(
        Math.max(
          pillWidth / 2 + WALL_INSET + 3,
          Math.min(width - pillWidth / 2 - WALL_INSET - 3, left + pillWidth / 2),
        ),
        top + PILL_HEIGHT / 2,
        pillWidth,
        PILL_HEIGHT,
        {
          chamfer: { radius: 18, quality: 8 },
          angle: direction * (0.08 + (seed % 5) * 0.025),
          restitution: 0.15,
          friction: 0.7,
          frictionStatic: 1,
          frictionAir: 0.014,
          density: 0.002,
          sleepThreshold: 70,
        },
      );
      const entry = { body, width: pillWidth, landed: false, listener };
      entries.set(id, entry);
      byBody.set(body.id, entry);
      Composite.add(engine.world, body);
      Body.setVelocity(body, { x: direction * 0.55, y: 0.8 });
      Body.setAngularVelocity(body, direction * 0.012);
      wake();
    },
    remove,
    dispose() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      previousTime = 0;
      accumulator = 0;
      for (const { body } of entries.values()) Composite.remove(engine.world, body);
      entries.clear();
      byBody.clear();
      Engine.clear(engine);
    },
  };
}

export function useCarryPhysics(
  width: number,
  bottom: number,
  reducedMotion: boolean,
  onPileHeight: (height: number) => void,
): CarryPhysics {
  const physics = useMemo(
    () => createPhysics(width, bottom, reducedMotion, onPileHeight),
    [bottom, onPileHeight, reducedMotion, width],
  );
  useEffect(() => {
    onPileHeight(126);
    return () => physics.dispose();
  }, [onPileHeight, physics]);
  return physics;
}
