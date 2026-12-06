/**
 * Builds a stylised, real-scale (metres) 3D model for every dish on the demo
 * menu and writes them to public/models/<item id>.glb.
 *
 * Run with: npm run models
 *
 * Real dish scans (photogrammetry) can replace these files later: keep the
 * same file name per item and the app picks them up.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { createDemoRestaurant } from "../lib/seed.ts";
import type { DishKind, MenuItem } from "../lib/types.ts";

/** GLTFExporter reads Blobs with FileReader, which Node does not have. */
class NodeFileReader {
  result: ArrayBuffer | string | null = null;
  onloadend: (() => void) | null = null;
  readAsArrayBuffer(blob: Blob): void {
    void blob.arrayBuffer().then((buffer) => {
      this.result = buffer;
      this.onloadend?.();
    });
  }
  readAsDataURL(blob: Blob): void {
    void blob.arrayBuffer().then((buffer) => {
      this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString("base64")}`;
      this.onloadend?.();
    });
  }
}
(globalThis as unknown as { FileReader: typeof NodeFileReader }).FileReader = NodeFileReader;

let seed = 7;
function random(): number {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

const material = (color: string, options: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...options });

const ceramic = material("#fbf8f2", { roughness: 0.35 });
const glassMaterial = material("#e8f4f8", { roughness: 0.05, transparent: true, opacity: 0.35 });
const steel = material("#b8bcc2", { roughness: 0.3, metalness: 0.9 });

function mesh(geometry: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const result = new THREE.Mesh(geometry, mat);
  result.position.set(x, y, z);
  return result;
}

/** Flat dinner plate, 26 cm across. Returns the height of its top surface. */
function addPlate(group: THREE.Group, radius = 0.13): number {
  const profile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radius * 0.6, 0),
    new THREE.Vector2(radius * 0.62, 0.006),
    new THREE.Vector2(radius * 0.75, 0.008),
    new THREE.Vector2(radius, 0.018),
    new THREE.Vector2(radius * 0.98, 0.02),
    new THREE.Vector2(radius * 0.74, 0.011),
    new THREE.Vector2(0, 0.009),
  ];
  group.add(mesh(new THREE.LatheGeometry(profile, 48), ceramic));
  return 0.01;
}

/** Shallow mezze bowl. Returns the height where the food sits. */
function addBowl(group: THREE.Group, radius = 0.075, depth = 0.04, colour?: string): number {
  const profile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radius * 0.55, 0),
    new THREE.Vector2(radius * 0.6, 0.004),
    new THREE.Vector2(radius, depth),
    new THREE.Vector2(radius * 0.96, depth + 0.002),
    new THREE.Vector2(radius * 0.58, 0.008),
    new THREE.Vector2(0, 0.008),
  ];
  group.add(mesh(new THREE.LatheGeometry(profile, 40), colour ? material(colour, { roughness: 0.4 }) : ceramic));
  return depth * 0.7;
}

function scatter(
  group: THREE.Group,
  count: number,
  radius: number,
  y: number,
  make: () => THREE.BufferGeometry,
  colours: string[],
): void {
  for (let index = 0; index < count; index++) {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * radius;
    const piece = mesh(make(), material(colours[index % colours.length]), Math.cos(angle) * distance, y + random() * 0.006, Math.sin(angle) * distance);
    piece.rotation.set(random() * Math.PI, random() * Math.PI, random() * Math.PI);
    group.add(piece);
  }
}

const builders: Record<DishKind, (group: THREE.Group, main: string, accent: string) => void> = {
  dip(group, main, accent) {
    const top = addBowl(group, 0.075, 0.035, "#2f5d8a");
    const dip = mesh(new THREE.SphereGeometry(0.066, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), material(main, { roughness: 0.6 }), 0, top - 0.012, 0);
    dip.scale.y = 0.35;
    group.add(dip);
    const oil = mesh(new THREE.TorusGeometry(0.03, 0.006, 8, 40), material("#c8b02a", { roughness: 0.1 }), 0, top + 0.01, 0);
    oil.rotation.x = Math.PI / 2;
    oil.scale.z = 0.3;
    group.add(oil);
    scatter(group, 7, 0.022, top + 0.012, () => new THREE.SphereGeometry(0.006, 10, 8), [main]);
    scatter(group, 10, 0.05, top + 0.012, () => new THREE.SphereGeometry(0.0025, 6, 4), [accent]);
  },
  salad(group, main, accent) {
    const top = addBowl(group, 0.085, 0.05);
    const mound = mesh(new THREE.SphereGeometry(0.07, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), material(main), 0, top - 0.015, 0);
    mound.scale.y = 0.5;
    group.add(mound);
    scatter(group, 40, 0.06, top + 0.012, () => new THREE.BoxGeometry(0.014, 0.004, 0.01), [main, "#5c9a3a"]);
    scatter(group, 14, 0.055, top + 0.016, () => new THREE.BoxGeometry(0.01, 0.008, 0.01), [accent]);
  },
  balls(group, main, accent) {
    const top = addPlate(group, 0.12);
    for (let index = 0; index < 4; index++) {
      const angle = (index / 4) * Math.PI * 2 + 0.4;
      const ball = mesh(new THREE.SphereGeometry(0.022, 24, 16), material(main, { roughness: 0.85 }), Math.cos(angle) * 0.045, top + 0.02, Math.sin(angle) * 0.045);
      ball.scale.set(1.6, 0.95, 0.95);
      ball.rotation.y = -angle;
      group.add(ball);
    }
    const lemon = mesh(new THREE.SphereGeometry(0.02, 16, 8, 0, Math.PI), material("#f2d64b"), 0.085, top + 0.01, 0.03);
    lemon.rotation.x = -Math.PI / 2;
    group.add(lemon);
    scatter(group, 12, 0.03, top + 0.005, () => new THREE.SphereGeometry(0.003, 6, 4), [accent]);
  },
  fries(group, main, accent) {
    const top = addBowl(group, 0.08, 0.04);
    scatter(group, 34, 0.06, top, () => new THREE.BoxGeometry(0.016, 0.016, 0.016), [main, "#d79a3c"]);
    scatter(group, 30, 0.06, top + 0.02, () => new THREE.BoxGeometry(0.004, 0.001, 0.004), [accent]);
    scatter(group, 6, 0.05, top + 0.02, () => new THREE.SphereGeometry(0.003, 6, 4), ["#c0392b"]);
  },
  pastries(group, main, accent) {
    const top = addPlate(group, 0.12);
    for (let index = 0; index < 5; index++) {
      const angle = (index / 5) * Math.PI * 2;
      const pastry = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 24, 1, false, 0, Math.PI), material(main, { roughness: 0.6 }), Math.cos(angle) * 0.055, top + 0.008, Math.sin(angle) * 0.055);
      pastry.rotation.y = -angle;
      group.add(pastry);
    }
    group.add(mesh(new THREE.SphereGeometry(0.018, 16, 12), material(accent), 0, top + 0.012, 0));
  },
  flatbread(group, main, accent) {
    const board = mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.015, 48), material("#8a5a34", { roughness: 0.9 }), 0, 0.0075, 0);
    group.add(board);
    const top = 0.015;
    group.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.006, 48), material(main), 0, top + 0.003, 0));
    const rim = mesh(new THREE.TorusGeometry(0.118, 0.006, 8, 48), material("#c89a5c"), 0, top + 0.005, 0);
    rim.rotation.x = Math.PI / 2;
    group.add(rim);
    group.add(mesh(new THREE.CylinderGeometry(0.108, 0.108, 0.003, 48), material(accent, { roughness: 0.9 }), 0, top + 0.0075, 0));
    scatter(group, 60, 0.1, top + 0.009, () => new THREE.SphereGeometry(0.0022, 5, 3), ["#f4ecd8", accent]);
  },
  skewers(group, main, accent) {
    const top = addPlate(group, 0.15);
    for (let index = 0; index < 2; index++) {
      const z = (index - 0.5) * 0.05;
      const stick = mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.25, 8), steel, 0, top + 0.016, z);
      stick.rotation.z = Math.PI / 2;
      group.add(stick);
      for (let piece = 0; piece < 6; piece++) {
        const chunk = mesh(new THREE.BoxGeometry(0.026, 0.024, 0.026), material(piece % 2 ? accent : main, { roughness: 0.9 }), -0.08 + piece * 0.032, top + 0.016, z);
        chunk.rotation.set(random() * 0.4, random() * 0.6, random() * 0.4);
        group.add(chunk);
      }
    }
    scatter(group, 16, 0.03, top + 0.012, () => new THREE.BoxGeometry(0.05, 0.007, 0.007), ["#e3b04b"]);
    group.children.slice(-16).forEach((child) => child.position.add(new THREE.Vector3(0.02, 0, 0.085)));
    group.add(mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.022, 20), ceramic, -0.07, top + 0.011, 0.08));
    group.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.004, 20), material("#f7f3ea"), -0.07, top + 0.021, 0.08));
  },
  wrap(group, main, accent) {
    const top = addPlate(group, 0.12);
    for (let index = 0; index < 2; index++) {
      const half = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.09, 28, 1, true), material(main, { roughness: 0.8, side: THREE.DoubleSide }), (index - 0.5) * 0.11, top + 0.026, 0);
      half.rotation.z = Math.PI / 2;
      group.add(half);
      const filling = mesh(new THREE.CircleGeometry(0.024, 28), material(accent), (index - 0.5) * 0.11 + (index ? -0.045 : 0.045), top + 0.026, 0);
      filling.rotation.y = index ? -Math.PI / 2 : Math.PI / 2;
      group.add(filling);
    }
    scatter(group, 8, 0.02, top + 0.006, () => new THREE.BoxGeometry(0.02, 0.004, 0.008), ["#7aa63a"]);
    group.children.slice(-8).forEach((child) => child.position.add(new THREE.Vector3(0, 0, 0.07)));
  },
  cake(group, main, accent) {
    const top = addPlate(group, 0.11);
    group.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 40), material(accent), 0, top + 0.006, 0));
    group.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.01, 40), material(main, { roughness: 0.5 }), 0, top + 0.017, 0));
    scatter(group, 20, 0.05, top + 0.023, () => new THREE.SphereGeometry(0.0025, 6, 4), ["#7ab648"]);
    const sesame = mesh(new THREE.SphereGeometry(0.045, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), material("#d8a85a"), 0.075, top, -0.03);
    sesame.scale.y = 0.6;
    group.add(sesame);
  },
  pudding(group, main, accent) {
    const profile = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.035, 0),
      new THREE.Vector2(0.045, 0.06),
      new THREE.Vector2(0.043, 0.06),
      new THREE.Vector2(0.033, 0.003),
      new THREE.Vector2(0, 0.003),
    ];
    group.add(mesh(new THREE.LatheGeometry(profile, 36), glassMaterial));
    group.add(mesh(new THREE.CylinderGeometry(0.041, 0.034, 0.048, 36), material(main, { roughness: 0.4 }), 0, 0.027, 0));
    scatter(group, 24, 0.03, 0.052, () => new THREE.SphereGeometry(0.0028, 6, 4), [accent]);
  },
  glass(group, main, accent) {
    const profile = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.032, 0),
      new THREE.Vector2(0.038, 0.14),
      new THREE.Vector2(0.036, 0.14),
      new THREE.Vector2(0.03, 0.006),
      new THREE.Vector2(0, 0.006),
    ];
    group.add(mesh(new THREE.LatheGeometry(profile, 36), glassMaterial));
    group.add(mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.11, 36), material(main, { roughness: 0.15, transparent: true, opacity: 0.85 }), 0, 0.062, 0));
    scatter(group, 5, 0.018, 0.118, () => new THREE.BoxGeometry(0.014, 0.014, 0.014), ["#eaf6fb"]);
    for (let index = 0; index < 3; index++) {
      const leaf = mesh(new THREE.SphereGeometry(0.009, 10, 6), material(accent), 0.012 * index - 0.012, 0.128, 0.01);
      leaf.scale.set(1.6, 0.3, 0.8);
      group.add(leaf);
    }
    const straw = mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.18, 8), material("#ffffff"), 0.015, 0.11, 0);
    straw.rotation.z = -0.25;
    group.add(straw);
  },
  coffee(group, main, accent) {
    const saucer = mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.008, 36), ceramic, 0, 0.004, 0);
    group.add(saucer);
    const profile = [
      new THREE.Vector2(0, 0.008),
      new THREE.Vector2(0.018, 0.008),
      new THREE.Vector2(0.026, 0.05),
      new THREE.Vector2(0.024, 0.05),
      new THREE.Vector2(0.016, 0.011),
      new THREE.Vector2(0, 0.011),
    ];
    group.add(mesh(new THREE.LatheGeometry(profile, 32), material(accent, { roughness: 0.3 })));
    group.add(mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.002, 32), material(main, { roughness: 0.2 }), 0, 0.046, 0));
  },
};

async function exportModel(item: MenuItem, outputDirectory: string): Promise<number> {
  seed = [...item.id].reduce((sum, character) => sum + character.charCodeAt(0), 7);
  const scene = new THREE.Scene();
  const group = new THREE.Group();
  group.name = item.name.en;
  builders[item.model.kind](group, item.model.colors[0], item.model.colors[1]);
  scene.add(group);

  const exporter = new GLTFExporter();
  const result = await exporter.parseAsync(scene, { binary: true });
  const buffer = Buffer.from(result as ArrayBuffer);
  writeFileSync(path.join(outputDirectory, `${item.id}.glb`), buffer);
  return buffer.length;
}

const outputDirectory = path.resolve(import.meta.dirname, "../public/models");
mkdirSync(outputDirectory, { recursive: true });
for (const item of createDemoRestaurant().items) {
  const bytes = await exportModel(item, outputDirectory);
  console.log(`${item.id}.glb  ${(bytes / 1024).toFixed(1)} KB`);
}
