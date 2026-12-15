import gsap from "gsap";
import * as THREE from "three";

// The onboarding scene: the AI host as a living orb, with each interest you pick flying in as a
// firefly that joins its orbit. Picking a city sends a pulse across the ground, free times become
// orbit rings, "blur my face" rebuilds the orb block by block into a voxel sphere, and "find my community" pulls everything into
// the orb while nearby people light up and connect to it. Loaded lazily (three.js is large) and
// only when motion is allowed; components/onboarding/scene.tsx falls back to the CSS orb otherwise.

export type Phase = "intro" | "name" | "city" | "interests" | "times" | "privacy" | "review" | "matching";

type Mote = {
  sprite: THREE.Sprite;
  radius: number;
  tilt: number;
  speed: number;
  angle: number;
  /** 0 = at its launch point, 1 = in orbit. */
  flight: { t: number };
  from: THREE.Vector3;
  leaving: boolean;
};

const ORB_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uAmp;
  uniform float uShrink;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vPos;
  void main() {
    vec3 p = position;
    float n = sin(p.x * 3.1 + uTime * 1.3) * sin(p.y * 3.5 + uTime * 1.05) * sin(p.z * 2.7 + uTime * 0.85);
    p += normal * n * uAmp;
    p *= uShrink;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    vPos = p;
    gl_Position = projectionMatrix * mv;
  }
`;

const ORB_FRAGMENT = /* glsl */ `
  uniform vec3 uC1;
  uniform vec3 uC2;
  uniform vec3 uC3;
  uniform float uTime;
  uniform float uFlare;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vPos;
  void main() {
    float fres = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.2);
    float a = 0.5 + 0.5 * sin(vPos.y * 2.3 + uTime * 0.7);
    float b = 0.5 + 0.5 * sin(vPos.x * 2.0 - vPos.z * 1.3 - uTime * 0.5);
    vec3 col = mix(mix(uC1, uC2, a), uC3, b * 0.65);
    col += fres * (0.55 + uFlare * 0.8);
    col = mix(col, vec3(1.0), uFlare * 0.35);
    gl_FragColor = vec4(col, 1.0);
  }
`;

// The blocky host: each cube is coloured by where it sits in the orb (so the gradient reads as
// pixels), with simple face shading and a lit bevel so the blocks stay crisp on both themes.
const BLOCK_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vCenter;
  varying vec2 vUv;
  void main() {
    vec4 local = instanceMatrix * vec4(position, 1.0);
    vec4 mv = modelViewMatrix * local;
    vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
    vView = normalize(-mv.xyz);
    vCenter = instanceMatrix[3].xyz;
    vUv = uv;
    gl_Position = projectionMatrix * mv;
  }
`;

const BLOCK_FRAGMENT = /* glsl */ `
  uniform vec3 uC1;
  uniform vec3 uC2;
  uniform vec3 uC3;
  uniform float uTime;
  uniform float uFlare;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vCenter;
  varying vec2 vUv;
  void main() {
    float a = 0.5 + 0.5 * sin(vCenter.y * 2.3 + uTime * 0.7);
    float b = 0.5 + 0.5 * sin(vCenter.x * 2.0 - vCenter.z * 1.3 - uTime * 0.5);
    vec3 col = mix(mix(uC1, uC2, a), uC3, b * 0.65);
    col *= 0.8 + 0.25 * max(dot(vNormal, normalize(vec3(0.35, 0.8, 0.5))), 0.0);
    vec2 e = abs(vUv - 0.5) * 2.0;
    col += smoothstep(0.78, 0.96, max(e.x, e.y)) * 0.22;
    col += pow(1.0 - max(dot(vNormal, vView), 0.0), 2.5) * (0.35 + uFlare * 0.8);
    col = mix(col, vec3(1.0), uFlare * 0.35);
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Blocks across the orb's diameter: enough to read as a sphere, few enough to feel blocky. */
const BLOCKS_ACROSS = 10;

type Block = { home: THREE.Vector3; delay: number; spin: THREE.Vector3 };

/** The cells of a voxel grid that make the shell of a unit sphere (the inside stays empty). */
function sphereBlocks(): { blocks: Block[]; cell: number } {
  const cell = 2 / BLOCKS_ACROSS;
  const blocks: Block[] = [];
  for (let x = 0; x < BLOCKS_ACROSS; x++)
    for (let y = 0; y < BLOCKS_ACROSS; y++)
      for (let z = 0; z < BLOCKS_ACROSS; z++) {
        const home = new THREE.Vector3(-1 + cell * (x + 0.5), -1 + cell * (y + 0.5), -1 + cell * (z + 0.5));
        const d = home.length();
        if (d > 1 - cell * 0.05 || d < 1 - cell * 1.7) continue;
        // Top to bottom with some scatter, so the orb is rebuilt block by block, not all at once.
        const delay = 0.6 * ((1 - home.y) / 2) + 0.4 * Math.random();
        const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(Math.PI);
        blocks.push({ home, delay, spin });
      }
  return { blocks, cell };
}

const backOut = (x: number) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2;
const cubicOut = (x: number) => 1 - (1 - x) ** 3;

const DUST_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPixel;
  attribute float aPhase;
  attribute float aSize;
  varying float vTwinkle;
  void main() {
    vec3 p = position;
    p.y += sin(uTime * 0.25 + aPhase * 6.28) * 0.25;
    p.x += cos(uTime * 0.2 + aPhase * 4.0) * 0.2;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vTwinkle = 0.45 + 0.55 * sin(uTime * (0.8 + aPhase) + aPhase * 12.0);
    gl_PointSize = aSize * uPixel * (6.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const DUST_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vTwinkle;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(uColor, a * vTwinkle * uOpacity);
  }
`;

function glowTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.18, "rgba(255,255,255,0.85)");
  g.addColorStop(0.45, "rgba(255,255,255,0.25)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** sRGB components of a CSS colour (shader uniforms are written as-is). */
function srgb(css: string): THREE.Vector3 {
  const c = new THREE.Color();
  c.setStyle(css, THREE.SRGBColorSpace);
  const out = { r: 0, g: 0, b: 0 };
  c.getRGB(out, THREE.SRGBColorSpace);
  return new THREE.Vector3(out.r, out.g, out.b);
}

/** Resolves "var(--ff-teal)" (or any CSS colour) against the page's current theme. */
export function resolveColor(css: string): string {
  const m = /^var\((--[\w-]+)\)$/.exec(css.trim());
  if (!m) return css;
  return getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() || "#c8f560";
}

const PHASE_CAMERA: Record<Phase, { z: number; y: number; rot: number }> = {
  intro: { z: 7.6, y: 0, rot: 0 },
  name: { z: 7.0, y: 0.15, rot: 0.08 },
  city: { z: 7.9, y: 1.2, rot: -0.1 },
  interests: { z: 7.2, y: 0.3, rot: 0.14 },
  times: { z: 8.2, y: 0.6, rot: -0.18 },
  privacy: { z: 6.6, y: 0, rot: 0.04 },
  review: { z: 7.4, y: 0.35, rot: 0 },
  matching: { z: 6.2, y: 0, rot: 0 },
};

export class OnboardingEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  private timer = new THREE.Timer();
  private stage = new THREE.Group();
  private orbit = new THREE.Group();
  private orb: THREE.Mesh<THREE.IcosahedronGeometry, THREE.ShaderMaterial>;
  private halo: THREE.Sprite;
  private blocks: THREE.InstancedMesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  private blockData: Block[];
  private blockCell: number;
  /** 0 = the smooth orb, 1 = fully blocky ("blur my face"). */
  private blockiness = { t: 0 };
  private blocksDrawn = -1;
  private dust: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private glow = glowTexture();
  private motes = new Map<string, Mote>();
  private rings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = [];
  private people: THREE.Sprite[] = [];
  private links: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> | null = null;
  private pointer = new THREE.Vector2();
  private look = new THREE.Vector2();
  private raf = 0;
  private running = false;
  private dark: boolean;
  private phase: Phase = "intro";
  private width = 1;
  private height = 1;
  private matchTl: gsap.core.Timeline | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
    // Phones: fewer pixels and triangles keep the scene smooth next to the rest of the page.
    const phone = window.matchMedia("(pointer: coarse)").matches;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, phone ? 1.5 : 2));
    this.renderer.setClearColor(0x000000, 0);

    this.camera.position.set(0, 0, PHASE_CAMERA.intro.z);
    this.scene.add(this.stage);
    this.stage.add(this.orbit);

    const blending = this.dark ? THREE.AdditiveBlending : THREE.NormalBlending;

    this.orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, phone ? 20 : 48),
      new THREE.ShaderMaterial({
        vertexShader: ORB_VERTEX,
        fragmentShader: ORB_FRAGMENT,
        uniforms: {
          uTime: { value: 0 },
          uAmp: { value: 0.04 },
          uShrink: { value: 1 },
          uFlare: { value: 0 },
          uC1: { value: srgb("#c8f560") },
          uC2: { value: srgb("#3dd6c6") },
          uC3: { value: srgb("#8b7cff") },
        },
      }),
    );
    this.stage.add(this.orb);

    this.halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.glow, color: "#c8f560", transparent: true, opacity: this.dark ? 0.35 : 0.5, depthWrite: false, blending }),
    );
    this.halo.scale.setScalar(4.4);
    this.stage.add(this.halo);

    // The blocky orb lives inside the smooth one's transform, so it shares its spin, bloom and flares,
    // and its colours (the uniforms are the same objects, so palette changes reach both).
    const { blocks, cell } = sphereBlocks();
    this.blockData = blocks;
    this.blockCell = cell;
    const orbUniforms = this.orb.material.uniforms;
    this.blocks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.ShaderMaterial({
        vertexShader: BLOCK_VERTEX,
        fragmentShader: BLOCK_FRAGMENT,
        uniforms: { uTime: orbUniforms.uTime, uFlare: orbUniforms.uFlare, uC1: orbUniforms.uC1, uC2: orbUniforms.uC2, uC3: orbUniforms.uC3 },
      }),
      blocks.length,
    );
    this.blocks.visible = false;
    this.blocks.frustumCulled = false;
    this.orb.add(this.blocks);

    // Ambient fireflies.
    const n = 260;
    const pos = new Float32Array(n * 3);
    const phase = new Float32Array(n);
    const size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 22;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 13;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 10 - 2;
      phase[i] = Math.random();
      size[i] = 0.6 + Math.random() * 1.8;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    dustGeo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    dustGeo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    this.dust = new THREE.Points(
      dustGeo,
      new THREE.ShaderMaterial({
        vertexShader: DUST_VERTEX,
        fragmentShader: DUST_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending,
        uniforms: {
          uTime: { value: 0 },
          uPixel: { value: this.renderer.getPixelRatio() * 3 },
          uColor: { value: srgb(this.dark ? "#c8f560" : "#3a6300") },
          uOpacity: { value: this.dark ? 0.75 : 0.45 },
        },
      }),
    );
    this.scene.add(this.dust);

    // Entrance: the orb blooms in.
    this.orb.scale.setScalar(0.001);
    this.halo.material.opacity = 0;
    gsap.to(this.orb.scale, { x: 1, y: 1, z: 1, duration: 1.6, ease: "elastic.out(1, 0.55)", delay: 0.15 });
    gsap.to(this.halo.material, { opacity: this.dark ? 0.35 : 0.5, duration: 1.8, delay: 0.2 });

    window.addEventListener("pointermove", this.onPointer, { passive: true });
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  private onPointer = (e: PointerEvent) => {
    this.pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
  };

  private onVisibility = () => {
    if (document.hidden) this.stop();
    else this.start();
  };

  resize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    // Wide screens: the host sits in the left half, beside the form. Narrow: above it, smaller.
    const wide = this.width >= 1024;
    if (wide) {
      this.stage.position.set(-2.6 * Math.min(1.25, this.camera.aspect / 1.6), 0, 0);
      this.stage.scale.setScalar(1);
    } else {
      // Keep the whole orb (and its halo) inside the top of the screen: place it from the visible
      // height at the camera's distance, not at a fixed height that clips on tall phones.
      const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * PHASE_CAMERA.intro.z;
      const halfW = halfH * this.camera.aspect;
      this.stage.position.set(0, halfH * 0.5, 0);
      this.stage.scale.setScalar(Math.min(0.62, halfW * 0.42, halfH * 0.22));
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.timer.reset();
    const loop = () => {
      if (!this.running) return;
      this.frame();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private frame() {
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    const t = this.timer.getElapsed();
    this.orb.material.uniforms.uTime.value = t;
    this.dust.material.uniforms.uTime.value = t;
    this.orb.rotation.y += dt * 0.15;
    this.drawBlocks();

    // Gentle parallax toward the pointer.
    this.look.lerp(this.pointer, 0.04);
    this.scene.rotation.y = this.look.x * 0.08;
    this.scene.rotation.x = this.look.y * 0.05;

    for (const [id, m] of this.motes) {
      m.angle += m.speed * dt;
      const orbitPos = new THREE.Vector3(Math.cos(m.angle) * m.radius, 0, Math.sin(m.angle) * m.radius).applyAxisAngle(
        new THREE.Vector3(1, 0, 0),
        m.tilt,
      );
      m.sprite.position.lerpVectors(m.from, orbitPos, m.flight.t);
      if (m.leaving && m.sprite.scale.x < 0.01) {
        this.orbit.remove(m.sprite);
        m.sprite.material.dispose();
        this.motes.delete(id);
      }
    }
    for (const [i, r] of this.rings.entries()) r.rotation.z += dt * (0.05 + i * 0.02);

    if (this.links) {
      const p = this.links.geometry.attributes.position as THREE.BufferAttribute;
      this.people.forEach((s, i) => {
        p.setXYZ(i * 2, 0, 0, 0);
        p.setXYZ(i * 2 + 1, s.position.x, s.position.y, s.position.z);
      });
      p.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }

  setPhase(phase: Phase) {
    if (phase === this.phase) return;
    const leavingMatch = this.phase === "matching";
    this.phase = phase;
    const cam = PHASE_CAMERA[phase];
    gsap.to(this.camera.position, { z: cam.z, y: cam.y, duration: 1.4, ease: "power3.inOut", onUpdate: () => this.camera.lookAt(this.stage.position.x * 0.35, 0, 0) });
    gsap.to(this.orbit.rotation, { x: cam.rot, duration: 1.4, ease: "power3.inOut" });
    const palette: Record<string, [string, string, string]> = {
      city: ["#3dd6c6", "#c8f560", "#5ab8ff"],
      interests: ["#c8f560", "#ffb547", "#3dd6c6"],
      times: ["#8b7cff", "#3dd6c6", "#c8f560"],
      privacy: ["#5ab8ff", "#8b7cff", "#3dd6c6"],
      matching: ["#8b7cff", "#3dd6c6", "#c8f560"],
    };
    const [c1, c2, c3] = palette[phase] ?? ["#c8f560", "#3dd6c6", "#8b7cff"];
    const u = this.orb.material.uniforms;
    for (const [key, css] of [["uC1", c1], ["uC2", c2], ["uC3", c3]] as const) {
      const target = srgb(css);
      gsap.to(u[key].value, { x: target.x, y: target.y, z: target.z, duration: 1.2, ease: "power2.out" });
    }
    if (phase === "matching") this.match();
    else if (leavingMatch) this.unmatch();
  }

  /** Adds new interests (flying in from `origin`, a point on screen) and lets removed ones fade. */
  syncMotes(motes: { id: string; color: string }[], origin: (id: string) => { x: number; y: number } | null) {
    const want = new Set(motes.map((m) => m.id));
    for (const [id, m] of this.motes) {
      if (!want.has(id) && !m.leaving) {
        m.leaving = true;
        gsap.to(m.sprite.scale, { x: 0, y: 0, duration: 0.5, ease: "back.in(2)" });
      }
    }
    motes.forEach((m, i) => {
      const existing = this.motes.get(m.id);
      if (existing && !existing.leaving) return;
      if (existing) {
        this.orbit.remove(existing.sprite);
        this.motes.delete(m.id);
      }
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glow,
          color: resolveColor(m.color),
          transparent: true,
          depthWrite: false,
          blending: this.dark ? THREE.AdditiveBlending : THREE.NormalBlending,
        }),
      );
      const size = 0.42 + Math.random() * 0.12;
      sprite.scale.setScalar(size);
      this.orbit.add(sprite);
      const o = origin(m.id);
      const from = o ? this.screenToStage(o.x, o.y) : new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 8, 3);
      const mote: Mote = {
        sprite,
        radius: 1.55 + ((i * 0.37) % 1.1) + Math.random() * 0.25,
        tilt: (Math.random() - 0.5) * 1.1,
        speed: (0.25 + Math.random() * 0.35) * (i % 2 ? 1 : -1),
        angle: Math.random() * Math.PI * 2,
        flight: { t: 0 },
        from,
        leaving: false,
      };
      this.motes.set(m.id, mote);
      gsap.to(mote.flight, { t: 1, duration: 1.3, ease: "expo.out" });
      gsap.fromTo(sprite.scale, { x: size * 2.2, y: size * 2.2 }, { x: size, y: size, duration: 1.2, ease: "power3.out" });
      this.flare(0.35);
    });
  }

  /** A point on screen (client px) as a position in the orbit's space, a little in front of the orb. */
  private screenToStage(x: number, y: number): THREE.Vector3 {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector3(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1, 0.5);
    ndc.unproject(this.camera);
    const dir = ndc.sub(this.camera.position).normalize();
    const dist = (1.5 - this.camera.position.z) / dir.z;
    const world = this.camera.position.clone().add(dir.multiplyScalar(dist));
    return this.orbit.worldToLocal(world);
  }

  private flare(amount: number) {
    const u = this.orb.material.uniforms;
    gsap.fromTo(u.uFlare, { value: amount }, { value: 0, duration: 1.1, ease: "power2.out" });
    gsap.fromTo(this.orb.scale, { x: 1.08, y: 1.08, z: 1.08 }, { x: 1, y: 1, z: 1, duration: 0.9, ease: "elastic.out(1, 0.4)" });
  }

  /** A pulse across the ground: "here's where you are". */
  pulseCity() {
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.98, 1, 96),
        new THREE.MeshBasicMaterial({
          color: this.dark ? "#3dd6c6" : "#1d6b5e",
          transparent: true,
          opacity: 0.7,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -1.1;
      this.stage.add(ring);
      gsap.fromTo(ring.scale, { x: 0.6, y: 0.6 }, { x: 7, y: 7, duration: 2.4, delay: i * 0.35, ease: "power2.out" });
      gsap.to(ring.material, {
        opacity: 0,
        duration: 2.4,
        delay: i * 0.35,
        ease: "power1.in",
        onComplete: () => {
          this.stage.remove(ring);
          ring.geometry.dispose();
          ring.material.dispose();
        },
      });
    }
    this.flare(0.5);
  }

  /** One thin orbit ring per free time slot. */
  setTimes(count: number) {
    while (this.rings.length < count) {
      const i = this.rings.length;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.35 + i * 0.22, 0.006, 6, 160),
        new THREE.MeshBasicMaterial({ color: this.dark ? "#8b7cff" : "#6a5ae6", transparent: true, opacity: 0, depthWrite: false }),
      );
      ring.rotation.x = Math.PI / 2 + (i % 2 ? 0.35 : -0.3) + i * 0.05;
      ring.rotation.y = i * 0.4;
      this.stage.add(ring);
      this.rings.push(ring);
      gsap.to(ring.material, { opacity: this.dark ? 0.55 : 0.6, duration: 0.8 });
      gsap.fromTo(ring.scale, { x: 0.6, y: 0.6, z: 0.6 }, { x: 1, y: 1, z: 1, duration: 1.1, ease: "expo.out" });
    }
    while (this.rings.length > count) {
      const ring = this.rings.pop()!;
      gsap.to(ring.material, {
        opacity: 0,
        duration: 0.4,
        onComplete: () => {
          this.stage.remove(ring);
          ring.geometry.dispose();
          ring.material.dispose();
        },
      });
    }
  }

  /** "Blur my face": the orb rebuilds itself block by block into a voxel sphere, and back again. */
  setPrivacy(on: boolean) {
    gsap.to(this.blockiness, { t: on ? 1 : 0, duration: 1.8, ease: "none", overwrite: true });
  }

  /** Places each block for the current blockiness; skipped when nothing changed. */
  private drawBlocks() {
    const t = this.blockiness.t;
    if (t === this.blocksDrawn) return;
    this.blocksDrawn = t;
    this.blocks.visible = t > 0;
    // The smooth orb shrinks into a glowing core that shows between the blocks.
    this.orb.material.uniforms.uShrink.value = 1 - 0.24 * cubicOut(t);
    if (t <= 0) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const size = this.blockCell * 0.92;
    this.blockData.forEach((b, i) => {
      // Each block takes its own short slot in the timeline: in reverse, the last in is first out.
      const s = THREE.MathUtils.clamp((t - b.delay * 0.7) / 0.3, 0, 1);
      const settle = cubicOut(s);
      pos.copy(b.home).multiplyScalar(1 + (1 - settle) * 0.6);
      q.setFromEuler(e.set(b.spin.x * (1 - settle), b.spin.y * (1 - settle), b.spin.z * (1 - settle)));
      scale.setScalar(Math.max(0.0001, backOut(s) * size));
      this.blocks.setMatrixAt(i, m.compose(pos, q, scale));
    });
    this.blocks.instanceMatrix.needsUpdate = true;
  }

  /** "Finding your community": interests spiral into the host; people nearby light up and connect. */
  private match() {
    this.matchTl?.kill();
    const tl = gsap.timeline();
    this.matchTl = tl;
    for (const m of this.motes.values()) {
      tl.to(m, { radius: 0.15, speed: m.speed * 6, duration: 1.6, ease: "power3.in" }, 0);
      tl.to(m.sprite.scale, { x: 0.12, y: 0.12, duration: 1.6, ease: "power3.in" }, 0);
    }
    tl.to(this.orb.material.uniforms.uAmp, { value: 0.16, duration: 1.2, ease: "power2.inOut" }, 0);
    tl.add(() => this.flare(1), 1.55);

    const count = 9;
    const pos = new Float32Array(count * 2 * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.links = new THREE.LineSegments(
      geo,
      new THREE.LineBasicMaterial({ color: this.dark ? "#c8f560" : "#3a6300", transparent: true, opacity: 0 }),
    );
    this.stage.add(this.links);
    const hues = ["#ffb547", "#8b7cff", "#3dd6c6", "#ff8fd1", "#5ab8ff", "#7be0a1", "#f5d04c", "#ff9e6b", "#c8f560"];
    for (let i = 0; i < count; i++) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glow,
          color: hues[i],
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: this.dark ? THREE.AdditiveBlending : THREE.NormalBlending,
        }),
      );
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const r = 2.6 + Math.random() * 1.2;
      s.position.set(Math.cos(a) * r, (Math.random() - 0.5) * 2.2, Math.sin(a) * r * 0.6);
      s.scale.setScalar(0.001);
      this.stage.add(s);
      this.people.push(s);
      tl.to(s.material, { opacity: 1, duration: 0.6 }, 1.8 + i * 0.12);
      tl.to(s.scale, { x: 0.5, y: 0.5, duration: 0.9, ease: "back.out(2.5)" }, 1.8 + i * 0.12);
    }
    tl.to(this.links.material, { opacity: this.dark ? 0.35 : 0.45, duration: 1.2 }, 2.2);
    tl.to(this.orb.material.uniforms.uAmp, { value: 0.09, duration: 2, yoyo: true, repeat: -1, ease: "sine.inOut" }, 2.6);
  }

  /** Back from matching (the server answered with an error): restore the orbit. */
  private unmatch() {
    this.matchTl?.kill();
    this.matchTl = null;
    for (const m of this.motes.values()) {
      gsap.to(m, { radius: 1.6 + Math.random() * 0.9, speed: 0.3 * Math.sign(m.speed || 1), duration: 1.2, ease: "expo.out" });
      gsap.to(m.sprite.scale, { x: 0.45, y: 0.45, duration: 1 });
    }
    gsap.to(this.orb.material.uniforms.uAmp, { value: 0.04, duration: 0.8 });
    for (const s of this.people) {
      this.stage.remove(s);
      s.material.dispose();
    }
    this.people = [];
    if (this.links) {
      this.stage.remove(this.links);
      this.links.geometry.dispose();
      this.links.material.dispose();
      this.links = null;
    }
  }

  dispose() {
    this.stop();
    this.matchTl?.kill();
    window.removeEventListener("pointermove", this.onPointer);
    document.removeEventListener("visibilitychange", this.onVisibility);
    gsap.killTweensOf(this.camera.position);
    gsap.killTweensOf(this.blockiness);
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose?.();
    });
    this.glow.dispose();
    this.renderer.dispose();
  }
}
