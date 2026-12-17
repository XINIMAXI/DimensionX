import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getCharacterById } from '../game/characters';
import type { ExtractedCharacterAssets } from '../game/spriteExtractor';
import type { BattleState, CombatantState, VfxStyle } from '../game/types';
import { BattleVfxManager } from '../game/vfxSystem';

export interface ActionAnimationCue {
  actorId: string;
  targetIds: string[];
  vfxStyle: VfxStyle;
  primaryColor: string;
  secondaryColor: string;
  boostLevel: number;
  isUltimate?: boolean;
  triggeredBreak?: boolean;
  parried?: boolean;
  isHealOnly?: boolean;
}

export interface HD2DBattleCanvasHandle {
  triggerSkillCue: (cue: ActionAnimationCue) => void;
  triggerParryFlash: (targetId: string) => void;
}

interface HD2DBattleCanvasProps {
  battleState: BattleState;
  assets: Map<string, ExtractedCharacterAssets> | null;
  mode: 'title' | 'playing' | 'portfolio';
  onSelectTarget: (targetId: string) => void;
  overlayElementsRef: React.MutableRefObject<Map<string, HTMLDivElement>>;
}

interface ActorVisualNode {
  id: string;
  defId: string;
  side: 'hero' | 'boss';
  root: THREE.Group;
  spriteMesh: THREE.Mesh;
  spriteMat: THREE.MeshBasicMaterial;
  shadowMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  basePos: THREE.Vector3;
  height: number;
  lungeTimer: number;
  lungeDuration: number;
  lungeTarget: THREE.Vector3;
  hitFlashTimer: number;
  koProgress: number;
  alive: boolean;
  broken: boolean;
}

const _projVec = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _camCurLook = new THREE.Vector3(0, 1.2, -0.5);

function createCobblestoneTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Base mortar
  cCtx.fillStyle = '#1b1f2e';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#222222';
  bCtx.fillRect(0, 0, size, size);

  const rows = 12;
  const cols = 8;
  const tileW = size / cols;
  const tileH = size / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (tileW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * tileW + offset + 3;
      const y = r * tileH + 3;
      const w = tileW - 6;
      const h = tileH - 6;
      const shade = 44 + ((r * 13 + c * 29) % 24);
      const blueTint = 62 + ((r * 7 + c * 17) % 22);
      cCtx.fillStyle = `rgb(${shade}, ${shade + 5}, ${blueTint})`;
      cCtx.fillRect(x, y, w, h);

      // Subtle frost dust along stone edges
      if ((r + c * 3) % 5 === 0) {
        cCtx.fillStyle = 'rgba(195, 214, 245, 0.22)';
        cCtx.fillRect(x + 2, y + 2, w - 4, 6);
      }

      const bVal = 155 + ((r * 19 + c * 11) % 60);
      bCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      bCtx.fillRect(x, y, w, h);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 2.2);
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 2.2);
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.32)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBannerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#5f121e');
  grad.addColorStop(0.6, '#7f1d2c');
  grad.addColorStop(1, '#3b0a12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 108, 236);

  // Solar diamond emblem
  ctx.fillStyle = '#e5c158';
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(94, 118);
  ctx.lineTo(64, 172);
  ctx.lineTo(34, 118);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#5f121e';
  ctx.beginPath();
  ctx.arc(64, 118, 12, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFallbackSpriteCanvas(defId: string, accentHex: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = accentHex;
  ctx.fillRect(30, 32, 36, 68);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(36, 16, 24, 24);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(defId.slice(0, 3).toUpperCase(), 32, 72);
  return canvas;
}

export const HD2DBattleCanvas = forwardRef<HD2DBattleCanvasHandle, HD2DBattleCanvasProps>(
  function HD2DBattleCanvas({ battleState, assets, mode, onSelectTarget, overlayElementsRef }, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const battleStateRef = useRef<BattleState>(battleState);
    const assetsRef = useRef<Map<string, ExtractedCharacterAssets> | null>(assets);
    const modeRef = useRef(mode);
    const onSelectTargetRef = useRef(onSelectTarget);

    battleStateRef.current = battleState;
    assetsRef.current = assets;
    modeRef.current = mode;
    onSelectTargetRef.current = onSelectTarget;

    const pendingCuesRef = useRef<ActionAnimationCue[]>([]);
    const pendingParriesRef = useRef<string[]>([]);

    useImperativeHandle(
      ref,
      () => ({
        triggerSkillCue: (cue: ActionAnimationCue) => {
          pendingCuesRef.current.push(cue);
        },
        triggerParryFlash: (targetId: string) => {
          pendingParriesRef.current.push(targetId);
        },
      }),
      []
    );

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      })();

      const width = Math.max(320, container.clientWidth);
      const height = Math.max(240, container.clientHeight);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const skyColor = new THREE.Color(0x0d1224);
      scene.background = skyColor;
      scene.fog = new THREE.FogExp2(0x0d1224, 0.044);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      pmremGenerator.dispose();

      const initialAspect = width / height;
      const camera = new THREE.PerspectiveCamera(initialAspect < 0.85 ? 56 : 40, initialAspect, 0.1, 100);
      camera.position.set(0, 3.8, 9.2);
      camera.lookAt(0, 1.1, -0.5);

      // Balanced Warm-vs-Cool Octopath Lighting
      const hemi = new THREE.HemisphereLight(0x7496ff, 0x1a1728, 1.15);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xffdfb0, 1.45);
      keyLight.position.set(-5.5, 9.5, 6.5);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 28;
      keyLight.shadow.camera.left = -9;
      keyLight.shadow.camera.right = 9;
      keyLight.shadow.camera.top = 9;
      keyLight.shadow.camera.bottom = -9;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.8);
      rimLight.position.set(6, 5, -7);
      scene.add(rimLight);

      // --- BUILD HD-2D CATHEDRAL COURTYARD DIORAMA ---
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const { map: cobbleMap, bumpMap: cobbleBump } = createCobblestoneTextures(maxAniso);
      const shadowTex = createContactShadowTexture();
      const bannerTex = createBannerTexture();

      const stoneMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: cobbleMap,
        bumpMap: cobbleBump,
        bumpScale: 0.06,
        roughness: 0.72,
        metalness: 0.08,
      });

      const darkStoneMat = new THREE.MeshStandardMaterial({
        color: 0x262c40,
        roughness: 0.82,
        metalness: 0.12,
      });

      const snowMat = new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        roughness: 0.9,
        metalness: 0.02,
      });

      const bronzeMat = new THREE.MeshStandardMaterial({
        color: 0xb8860b,
        roughness: 0.35,
        metalness: 0.78,
      });

      const ironMat = new THREE.MeshStandardMaterial({
        color: 0x1e2230,
        roughness: 0.48,
        metalness: 0.7,
      });

      // Outer snow expanse (prevents floating box void)
      const snowFieldGeo = new THREE.PlaneGeometry(75, 75);
      const snowField = new THREE.Mesh(snowFieldGeo, snowMat);
      snowField.rotation.x = -Math.PI / 2;
      snowField.position.y = -0.82;
      snowField.receiveShadow = true;
      scene.add(snowField);

      // Central Raised Battle Dais
      const daisGeo = new THREE.BoxGeometry(11.6, 0.75, 7.6);
      const dais = new THREE.Mesh(daisGeo, stoneMat);
      dais.position.set(0, -0.375, 0);
      dais.receiveShadow = true;
      scene.add(dais);

      // Dais trim border (offset below dais top y=0.00 to prevent coplanar Z-fighting)
      const trimGeo = new THREE.BoxGeometry(11.9, 0.14, 7.9);
      const trim = new THREE.Mesh(trimGeo, darkStoneMat);
      trim.position.set(0, -0.11, 0);
      trim.receiveShadow = true;
      scene.add(trim);

      // Front descending stone steps (4 wide steps)
      for (let s = 0; s < 4; s++) {
        const stepGeo = new THREE.BoxGeometry(6.8, 0.18, 0.55);
        const step = new THREE.Mesh(stepGeo, stoneMat);
        step.position.set(0, -0.11 - s * 0.18, 4.05 + s * 0.5);
        step.receiveShadow = true;
        scene.add(step);
      }

      // Rear Cathedral Facade Wall & Arched Portal
      const cathedralGroup = new THREE.Group();
      cathedralGroup.position.set(0, 0, -6.4);

      const wallGeo = new THREE.BoxGeometry(18, 7.5, 1.2);
      const wall = new THREE.Mesh(wallGeo, darkStoneMat);
      wall.position.set(0, 3.3, 0);
      wall.receiveShadow = true;
      cathedralGroup.add(wall);

      // Portal pillars & carved arch lintel
      const pilasterGeo = new THREE.BoxGeometry(0.85, 6.2, 1.6);
      [-2.1, 2.1, -5.6, 5.6].forEach((px) => {
        const p = new THREE.Mesh(pilasterGeo, darkStoneMat);
        p.position.set(px, 2.9, 0.2);
        cathedralGroup.add(p);
      });

      const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.65, 1.65), darkStoneMat);
      lintel.position.set(0, 4.75, 0.25);
      cathedralGroup.add(lintel);

      const doorWoodMat = new THREE.MeshStandardMaterial({
        color: 0x2a1c19,
        roughness: 0.78,
        metalness: 0.15,
      });
      const portalRecess = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.5, 0.4), doorWoodMat);
      portalRecess.position.set(0, 2.2, 0.55);
      cathedralGroup.add(portalRecess);

      // Center door seam & bronze iron bands
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.5, 0.45), ironMat);
      seam.position.set(0, 2.2, 0.58);
      cathedralGroup.add(seam);
      [1.3, 3.1].forEach((by) => {
        const band = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.12, 0.46), bronzeMat);
        band.position.set(0, by, 0.58);
        cathedralGroup.add(band);
      });

      // Glowing Crimson Stained Glass Windows (Octopath signature glow!)
      const glassMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      [-3.85, 3.85].forEach((wx) => {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.1, 0.15), glassMat);
        win.position.set(wx, 3.6, 0.62);
        cathedralGroup.add(win);

        // Window mullion frame
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.1, 0.2), ironMat);
        mullion.position.set(wx, 3.6, 0.66);
        cathedralGroup.add(mullion);
      });

      // Crimson Hanging Banners
      const bannerMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: bannerTex,
        roughness: 0.78,
        side: THREE.DoubleSide,
      });
      [-2.5, 2.5].forEach((bx) => {
        const bannerGroup = new THREE.Group();
        bannerGroup.position.set(bx, 3.2, 1.05);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.35, 8), bronzeMat);
        pole.rotation.z = Math.PI / 2;
        pole.position.y = 1.2;
        const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.25), bannerMat);
        bannerGroup.add(pole, cloth);
        cathedralGroup.add(bannerGroup);
      });

      scene.add(cathedralGroup);

      // 4 Iron Braziers with flickering warm PointLights & radial glow halo
      const brazierCoords: [number, number, number][] = [
        [-4.25, 0, 2.55],
        [4.25, 0, 2.55],
        [-3.95, 0, -3.15],
        [3.95, 0, -3.15],
      ];

      const brazierFlames: {
        flame: THREE.Mesh;
        halo: THREE.Sprite;
        light: THREE.PointLight;
        phase: number;
      }[] = [];

      const plinthGeo = new THREE.BoxGeometry(0.75, 0.9, 0.75);
      const bowlGeo = new THREE.CylinderGeometry(0.42, 0.22, 0.35, 8);
      const flameGeo = new THREE.ConeGeometry(0.22, 0.56, 6);

      // Radial flame glow texture
      const glowCanvas = document.createElement('canvas');
      glowCanvas.width = 64;
      glowCanvas.height = 64;
      const gCtx = glowCanvas.getContext('2d')!;
      const gGrad = gCtx.createRadialGradient(32, 32, 2, 32, 32, 32);
      gGrad.addColorStop(0, 'rgba(255, 220, 140, 0.95)');
      gGrad.addColorStop(0.45, 'rgba(255, 125, 35, 0.45)');
      gGrad.addColorStop(1, 'rgba(255, 90, 10, 0)');
      gCtx.fillStyle = gGrad;
      gCtx.fillRect(0, 0, 64, 64);
      const flameGlowTex = new THREE.CanvasTexture(glowCanvas);
      flameGlowTex.colorSpace = THREE.SRGBColorSpace;

      brazierCoords.forEach(([x, y, z], idx) => {
        const bg = new THREE.Group();
        bg.position.set(x, y, z);

        const plinth = new THREE.Mesh(plinthGeo, darkStoneMat);
        plinth.position.y = 0.45;
        plinth.castShadow = !isSoftwareGl;

        const bowl = new THREE.Mesh(bowlGeo, ironMat);
        bowl.position.y = 1.05;

        const ember = new THREE.Mesh(
          new THREE.SphereGeometry(0.26, 8, 6),
          new THREE.MeshBasicMaterial({ color: 0xff7b1c })
        );
        ember.position.y = 1.18;
        ember.scale.y = 0.5;

        const flameMat = new THREE.MeshBasicMaterial({
          color: 0xffc66b,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const flame = new THREE.Mesh(flameGeo, flameMat);
        flame.position.y = 1.44;

        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: flameGlowTex,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        halo.position.y = 1.48;
        halo.scale.set(1.9, 1.9, 1);

        const ptLight = new THREE.PointLight(0xff8c2b, 6.0, 12.5, 1.45);
        ptLight.position.set(0, 1.75, 0);

        bg.add(plinth, bowl, ember, flame, halo, ptLight);
        scene.add(bg);
        brazierFlames.push({ flame, halo, light: ptLight, phase: idx * 1.7 });
      });

      // Snow-Dusted Pine Trees along left/right flanks (3-tier InstancedMesh)
      const pinePositions: [number, number, number, number][] = [
        [-7.6, -0.8, -2.5, 1.1],
        [-8.4, -0.8, 1.8, 1.35],
        [-7.1, -0.8, 4.4, 0.95],
        [7.6, -0.8, -2.2, 1.15],
        [8.5, -0.8, 2.1, 1.3],
        [7.2, -0.8, 4.5, 1.0],
        [-9.1, -0.8, -5.8, 1.4],
        [9.1, -0.8, -5.8, 1.4],
      ];

      const pineTrunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.4, 6);
      const pineTierGeo = new THREE.ConeGeometry(1.18, 2.1, 8);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3a2820, roughness: 0.9 });
      const pineMat = new THREE.MeshStandardMaterial({ color: 0x18342e, roughness: 0.88 });

      const trunks = new THREE.InstancedMesh(pineTrunkGeo, trunkMat, pinePositions.length);
      const tier1 = new THREE.InstancedMesh(pineTierGeo, pineMat, pinePositions.length);
      const tier2 = new THREE.InstancedMesh(pineTierGeo, pineMat, pinePositions.length);
      const tier3 = new THREE.InstancedMesh(pineTierGeo, snowMat, pinePositions.length);
      const dummy = new THREE.Object3D();

      pinePositions.forEach(([px, py, pz, sc], i) => {
        dummy.position.set(px, py + 0.7 * sc, pz);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, py + 1.85 * sc, pz);
        dummy.scale.setScalar(sc * 1.05);
        dummy.updateMatrix();
        tier1.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, py + 2.75 * sc, pz);
        dummy.scale.setScalar(sc * 0.82);
        dummy.updateMatrix();
        tier2.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, py + 3.45 * sc, pz);
        dummy.scale.setScalar(sc * 0.56);
        dummy.updateMatrix();
        tier3.setMatrixAt(i, dummy.matrix);
      });
      trunks.computeBoundingSphere();
      tier1.computeBoundingSphere();
      tier2.computeBoundingSphere();
      tier3.computeBoundingSphere();
      scene.add(trunks, tier1, tier2, tier3);

      // Ring-Buffer Snow & Glowing Embers
      const snowCount = 160;
      const snowPositions = new Float32Array(snowCount * 3);
      for (let i = 0; i < snowCount; i++) {
        snowPositions[i * 3] = (Math.random() - 0.5) * 18;
        snowPositions[i * 3 + 1] = Math.random() * 8;
        snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 14;
      }
      const snowGeo = new THREE.BufferGeometry();
      snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
      const snowPoints = new THREE.Points(
        snowGeo,
        new THREE.PointsMaterial({
          color: 0xe0f2fe,
          size: 0.08,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        })
      );
      scene.add(snowPoints);

      const emberCount = 48;
      const emberPositions = new Float32Array(emberCount * 3);
      for (let i = 0; i < emberCount; i++) {
        const b = brazierCoords[i % brazierCoords.length];
        emberPositions[i * 3] = b[0] + (Math.random() - 0.5) * 0.8;
        emberPositions[i * 3 + 1] = 1.2 + Math.random() * 2.5;
        emberPositions[i * 3 + 2] = b[2] + (Math.random() - 0.5) * 0.8;
      }
      const emberGeo = new THREE.BufferGeometry();
      emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
      const emberPoints = new THREE.Points(
        emberGeo,
        new THREE.PointsMaterial({
          color: 0xff8c2b,
          size: 0.09,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      scene.add(emberPoints);

      // --- CHARACTER BILLBOARDS ---
      const actorNodes = new Map<string, ActorVisualNode>();
      const clickableMeshes: THREE.Object3D[] = [];
      const createdTextures: THREE.Texture[] = [];

      const heroSlots: [number, number, number][] = [
        [-1.95, 0.02, 1.4],
        [-3.05, 0.02, -0.1],
        [-1.85, 0.02, -1.65],
      ];
      const bossSlots: [number, number, number][] = [
        [1.45, 0.02, 1.35],
        [3.95, 0.02, -0.45],
        [2.55, 0.02, -2.0],
      ];

      function syncActorsWithState(state: BattleState, extracted: Map<string, ExtractedCharacterAssets> | null) {
        let heroIdx = 0;
        let bossIdx = 0;

        for (const c of state.combatants) {
          const slot =
            c.side === 'hero'
              ? heroSlots[heroIdx++ % heroSlots.length]
              : bossSlots[bossIdx++ % bossSlots.length];

          let node = actorNodes.get(c.id);
          if (!node) {
            const def = getCharacterById(c.defId);
            const charAsset = extracted?.get(c.defId);
            const canvas = charAsset?.spriteCanvas ?? createFallbackSpriteCanvas(c.defId, c.accentHex);

            const tex = new THREE.CanvasTexture(canvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.magFilter = THREE.NearestFilter;
            tex.minFilter = THREE.NearestFilter;
            tex.generateMipmaps = false;
            createdTextures.push(tex);

            const aspect = charAsset?.aspectRatio ?? 0.75;
            const spriteHeight = c.side === 'boss' ? 2.25 : 1.95;
            const spriteWidth = spriteHeight * aspect;

            const spriteGeo = new THREE.PlaneGeometry(spriteWidth, spriteHeight);
            const spriteMat = new THREE.MeshBasicMaterial({
              map: tex,
              transparent: true,
              alphaTest: 0.25,
              side: THREE.DoubleSide,
            });
            const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
            spriteMesh.position.y = spriteHeight * 0.5;
            spriteMesh.userData.combatantId = c.id;

            // Flip horizontally if sprite naturally faces right and is standing on boss side
            if (c.side === 'boss' && def.crop.facingRight) {
              spriteMesh.scale.x = -1;
            } else if (c.side === 'hero' && !def.crop.facingRight) {
              spriteMesh.scale.x = -1;
            }

            const shadowMesh = new THREE.Mesh(
              new THREE.CircleGeometry(0.75, 20),
              new THREE.MeshBasicMaterial({
                map: shadowTex,
                transparent: true,
                depthWrite: false,
                opacity: 0.65,
              })
            );
            shadowMesh.rotation.x = -Math.PI / 2;
            shadowMesh.position.y = 0.012;

            const ringMat = new THREE.MeshBasicMaterial({
              color: new THREE.Color(c.accentHex),
              transparent: true,
              opacity: 0,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              side: THREE.DoubleSide,
            });
            const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 28), ringMat);
            ringMesh.rotation.x = -Math.PI / 2;
            ringMesh.position.y = 0.025;

            const root = new THREE.Group();
            root.position.set(slot[0], slot[1], slot[2]);
            root.add(shadowMesh, ringMesh, spriteMesh);
            scene.add(root);

            clickableMeshes.push(spriteMesh);

            node = {
              id: c.id,
              defId: c.defId,
              side: c.side,
              root,
              spriteMesh,
              spriteMat,
              shadowMesh,
              ringMesh,
              ringMat,
              basePos: new THREE.Vector3(slot[0], slot[1], slot[2]),
              height: spriteHeight,
              lungeTimer: 0,
              lungeDuration: 0.45,
              lungeTarget: new THREE.Vector3(),
              hitFlashTimer: 0,
              koProgress: 0,
              alive: c.alive,
              broken: c.broken,
            };
            actorNodes.set(c.id, node);
          } else if (extracted && extracted.has(c.defId)) {
            // Upgrade fallback texture once extracted pixel sprite finishes loading
            const charAsset = extracted.get(c.defId)!;
            if ((node.spriteMat.map?.image as HTMLCanvasElement | undefined) !== charAsset.spriteCanvas) {
              const newTex = new THREE.CanvasTexture(charAsset.spriteCanvas);
              newTex.colorSpace = THREE.SRGBColorSpace;
              newTex.magFilter = THREE.NearestFilter;
              newTex.minFilter = THREE.NearestFilter;
              newTex.generateMipmaps = false;
              createdTextures.push(newTex);
              node.spriteMat.map = newTex;
              node.spriteMat.needsUpdate = true;

              const spriteHeight = c.side === 'boss' ? 2.25 : 1.95;
              const spriteWidth = spriteHeight * charAsset.aspectRatio;
              node.spriteMesh.geometry.dispose();
              node.spriteMesh.geometry = new THREE.PlaneGeometry(spriteWidth, spriteHeight);
            }
          }

          node.alive = c.alive;
          node.broken = c.broken;
        }
      }

      syncActorsWithState(battleStateRef.current, assetsRef.current);

      const vfxManager = new BattleVfxManager(scene);

      // Raycasting for clicking enemy targets on the 3D stage
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      const handlePointerDown = (e: PointerEvent) => {
        if (modeRef.current !== 'playing') return;
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(clickableMeshes, false);
        if (hits.length > 0) {
          const hitId = hits[0].object.userData.combatantId as string | undefined;
          if (hitId) {
            onSelectTargetRef.current(hitId);
          }
        }
      };
      renderer.domElement.addEventListener('pointerdown', handlePointerDown);

      const handleResize = () => {
        if (!container) return;
        const w = Math.max(320, container.clientWidth);
        const h = Math.max(240, container.clientHeight);
        const aspect = w / h;
        camera.fov = aspect < 0.85 ? 56 : 40;
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);

      // Pre-warm shaders on GPU
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Animation Loop with Hitstop, Shake, & Software-WebGL afterDraw pacing
      let frameId = 0;
      let disposed = false;
      let lastTime = performance.now();
      let elapsed = 0;
      let hitstopTimer = 0;
      let cameraTrauma = 0;
      let actionCamTimer = 0;
      const actionCamPos = new THREE.Vector3();
      const actionCamLook = new THREE.Vector3();

      function afterDraw(cb: () => void) {
        if (disposed) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function tick() {
        if (disposed) return;
        const now = performance.now();
        const rawDt = (now - lastTime) / 1000;
        lastTime = now;
        const dt = Math.min(rawDt, 0.05);
        elapsed += dt;

        const curState = battleStateRef.current;
        syncActorsWithState(curState, assetsRef.current);

        // Consume pending skill VFX & parry flashes
        while (pendingCuesRef.current.length > 0) {
          const cue = pendingCuesRef.current.shift()!;
          const actorNode = actorNodes.get(cue.actorId);
          const targetPositions: THREE.Vector3[] = [];
          for (const tid of cue.targetIds) {
            const tn = actorNodes.get(tid);
            if (tn) {
              targetPositions.push(tn.basePos);
              if (!cue.isHealOnly && tid !== cue.actorId) {
                tn.hitFlashTimer = cue.isUltimate ? 0.24 : 0.14;
              }
            }
          }

          if (actorNode) {
            vfxManager.spawnSkillVfx(
              cue.vfxStyle,
              actorNode.basePos,
              targetPositions,
              cue.primaryColor,
              cue.secondaryColor,
              cue.boostLevel
            );
            if (targetPositions.length > 0 && !cue.isHealOnly) {
              actorNode.lungeTimer = 0.44;
              actorNode.lungeDuration = 0.44;
              actorNode.lungeTarget.copy(targetPositions[0]);
            }
          }

          if (cue.triggeredBreak && targetPositions[0]) {
            vfxManager.spawnBreakShatter(targetPositions[0]);
          }

          hitstopTimer = cue.isUltimate || cue.triggeredBreak ? 0.075 : 0.035;
          cameraTrauma = Math.min(1, cameraTrauma + (cue.isUltimate ? 0.85 : cue.triggeredBreak ? 0.72 : 0.36));

          // Dramatic Expedition camera swoop during skill
          if (actorNode && targetPositions[0]) {
            actionCamTimer = cue.isUltimate ? 1.15 : 0.7;
            const midX = (actorNode.basePos.x + targetPositions[0].x) * 0.5;
            actionCamPos.set(midX - 0.6, 2.35, 5.1);
            actionCamLook.set(targetPositions[0].x * 0.65, 1.05, targetPositions[0].z);
          }
        }

        while (pendingParriesRef.current.length > 0) {
          const tid = pendingParriesRef.current.shift()!;
          const tn = actorNodes.get(tid);
          if (tn) {
            vfxManager.spawnParryFlash(tn.basePos);
            cameraTrauma = Math.min(1, cameraTrauma + 0.45);
          }
        }

        // Hitstop pauses actor lunge kinematics slightly while shake & VFX continue
        let simDt = dt;
        if (hitstopTimer > 0) {
          hitstopTimer = Math.max(0, hitstopTimer - dt);
          simDt = dt * 0.12;
        }

        // Update flickering braziers
        for (const b of brazierFlames) {
          const flicker =
            1 +
            Math.sin(elapsed * 9.5 + b.phase) * 0.12 +
            Math.cos(elapsed * 15.2 + b.phase) * 0.07;
          b.light.intensity = 6.0 * flicker;
          b.flame.scale.set(0.95 + (flicker - 1) * 0.6, 1.0 + (flicker - 1) * 1.4, 0.95);
          b.halo.scale.setScalar(1.85 + (flicker - 1) * 1.6);
        }

        // Update drifting snow & rising embers in-place
        const sArr = snowGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < snowCount; i++) {
          sArr[i * 3 + 1] -= dt * 0.85;
          sArr[i * 3] += Math.sin(elapsed + i) * dt * 0.18;
          if (sArr[i * 3 + 1] < -0.5) {
            sArr[i * 3 + 1] = 7.5;
          }
        }
        snowGeo.attributes.position.needsUpdate = true;

        const eArr = emberGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < emberCount; i++) {
          eArr[i * 3 + 1] += dt * (0.9 + (i % 5) * 0.15);
          eArr[i * 3] += Math.cos(elapsed * 2 + i) * dt * 0.12;
          if (eArr[i * 3 + 1] > 4.2) {
            const b = brazierCoords[i % brazierCoords.length];
            eArr[i * 3] = b[0] + (Math.random() - 0.5) * 0.6;
            eArr[i * 3 + 1] = 1.2;
            eArr[i * 3 + 2] = b[2] + (Math.random() - 0.5) * 0.6;
          }
        }
        emberGeo.attributes.position.needsUpdate = true;

        // Update VFX
        vfxManager.update(dt);

        // Update character billboard sprites & animations
        const activeId = curState.activeCombatantId;
        const targetId = curState.selectedTargetId;

        actorNodes.forEach((node, idx) => {
          const phase = node.basePos.x * 1.3 + node.basePos.z;
          const isActive = node.id === activeId && curState.status === 'active';
          const isSelectedTarget = node.id === targetId && curState.status === 'active';

          if (!node.alive) {
            node.koProgress = Math.min(1, node.koProgress + dt * 2.2);
            node.spriteMat.opacity = Math.max(0, 1 - node.koProgress);
            node.spriteMesh.rotation.z =
              (node.side === 'hero' ? 1 : -1) * node.koProgress * 0.85;
            node.shadowMesh.visible = false;
            node.ringMesh.visible = false;
          } else {
            node.koProgress = 0;
            node.spriteMat.opacity = 1;
            node.spriteMesh.rotation.z = node.broken ? Math.sin(elapsed * 18) * 0.08 : 0;
            node.shadowMesh.visible = true;
            node.ringMesh.visible = true;

            // Idle breathing + active step forward
            const breath = 1 + Math.sin(elapsed * 3.1 + phase) * 0.025;
            node.spriteMesh.scale.y = breath;

            const stepForward = isActive ? (node.side === 'hero' ? 0.55 : -0.45) : 0;
            let curX = node.basePos.x + stepForward;
            let curY = node.basePos.y;
            let curZ = node.basePos.z;

            if (node.lungeTimer > 0) {
              node.lungeTimer = Math.max(0, node.lungeTimer - simDt);
              const p = 1 - node.lungeTimer / node.lungeDuration;
              const arc = Math.sin(p * Math.PI);
              curX = THREE.MathUtils.lerp(curX, node.lungeTarget.x * 0.45, arc);
              curZ = THREE.MathUtils.lerp(curZ, node.lungeTarget.z * 0.45, arc);
              curY += arc * 0.35;
            }

            if (node.hitFlashTimer > 0) {
              node.hitFlashTimer = Math.max(0, node.hitFlashTimer - dt);
              const flashAmt = Math.sin((node.hitFlashTimer / 0.16) * Math.PI);
              node.spriteMat.color.setRGB(1 + flashAmt * 1.4, 1 + flashAmt * 1.4, 1 + flashAmt * 1.4);
              curX += (node.side === 'boss' ? 0.22 : -0.22) * flashAmt;
            } else if (node.broken) {
              node.spriteMat.color.setRGB(0.65, 0.72, 0.95);
            } else {
              node.spriteMat.color.setRGB(1, 1, 1);
            }

            node.root.position.set(curX, curY, curZ);
            // Keep billboard facing camera horizontally for clean HD-2D look
            node.spriteMesh.lookAt(camera.position.x, node.root.position.y + node.height * 0.5, camera.position.z);

            // Selection / Active ring glow (hidden during title/portfolio showcase)
            if (modeRef.current !== 'playing') {
              node.ringMat.opacity = 0;
            } else if (isSelectedTarget) {
              node.ringMat.color.setHex(0xf43f5e);
              node.ringMat.opacity = 0.75 + Math.sin(elapsed * 6) * 0.2;
              node.ringMesh.scale.setScalar(1.08 + Math.sin(elapsed * 5) * 0.06);
            } else if (isActive) {
              node.ringMat.color.setHex(0xfbbf24);
              node.ringMat.opacity = 0.75;
              node.ringMesh.scale.setScalar(1.05);
            } else {
              node.ringMat.opacity = 0;
            }
          }
          void idx;
        });

        // --- DYNAMIC EXPEDITION CAMERA CHOREOGRAPHY ---
        const curMode = modeRef.current;
        if (curMode === 'title' || curMode === 'portfolio') {
          _camTargetPos.set(Math.sin(elapsed * 0.22) * 1.8, 3.85, 9.8 + Math.cos(elapsed * 0.18) * 0.5);
          _camTargetLook.set(0, 1.9, -1.6);
        } else if (actionCamTimer > 0) {
          actionCamTimer = Math.max(0, actionCamTimer - dt);
          _camTargetPos.copy(actionCamPos);
          _camTargetLook.copy(actionCamLook);
        } else {
          // Over-the-shoulder Expedition 33 / Star Rail angle anchored slightly behind active hero
          const activeNode = actorNodes.get(activeId);
          if (activeNode && activeNode.side === 'hero') {
            _camTargetPos.set(
              activeNode.basePos.x - 1.55,
              2.72,
              activeNode.basePos.z + 5.75
            );
            _camTargetLook.set(0.6, 1.15, -0.35);
          } else {
            _camTargetPos.set(-1.3, 3.15, 7.8);
            _camTargetLook.set(0.3, 1.15, -0.3);
          }
        }

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 4.2, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 4.2, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 4.2, dt);

        _camCurLook.x = THREE.MathUtils.damp(_camCurLook.x, _camTargetLook.x, 5.0, dt);
        _camCurLook.y = THREE.MathUtils.damp(_camCurLook.y, _camTargetLook.y, 5.0, dt);
        _camCurLook.z = THREE.MathUtils.damp(_camCurLook.z, _camTargetLook.z, 5.0, dt);

        camera.lookAt(_camCurLook);

        // Decaying trauma shake
        if (cameraTrauma > 0) {
          const shake = cameraTrauma * cameraTrauma * 0.14;
          camera.position.x += (Math.random() - 0.5) * shake;
          camera.position.y += (Math.random() - 0.5) * shake;
          cameraTrauma = Math.max(0, cameraTrauma - dt * 2.2);
        }

        renderer.render(scene, camera);

        // Project 3D actor head anchors directly onto DOM overlay elements (Zero React re-renders!)
        const cw = renderer.domElement.clientWidth;
        const ch = renderer.domElement.clientHeight;
        actorNodes.forEach((node) => {
          const el = overlayElementsRef.current.get(node.id);
          if (!el) return;
          if (!node.alive || curMode !== 'playing') {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            return;
          }
          _projVec.set(
            node.root.position.x,
            node.root.position.y + node.height + 0.32,
            node.root.position.z
          );
          _projVec.project(camera);
          if (_projVec.z < -1 || _projVec.z > 1) {
            el.style.opacity = '0';
            return;
          }
          const sx = (_projVec.x * 0.5 + 0.5) * cw;
          const sy = (-_projVec.y * 0.5 + 0.5) * ch;
          el.style.opacity = '1';
          el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
        });

        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      }

      tick();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('pointerdown', handlePointerDown);

        vfxManager.dispose();
        createdTextures.forEach((t) => t.dispose());
        cobbleMap.dispose();
        cobbleBump.dispose();
        shadowTex.dispose();
        bannerTex.dispose();
        flameGlowTex.dispose();
        snowFieldGeo.dispose();
        daisGeo.dispose();
        trimGeo.dispose();
        wallGeo.dispose();
        pilasterGeo.dispose();
        plinthGeo.dispose();
        bowlGeo.dispose();
        flameGeo.dispose();
        pineTrunkGeo.dispose();
        pineTierGeo.dispose();
        snowGeo.dispose();
        emberGeo.dispose();

        actorNodes.forEach((n) => {
          n.spriteMesh.geometry.dispose();
          n.spriteMat.dispose();
          n.shadowMesh.geometry.dispose();
          (n.shadowMesh.material as THREE.Material).dispose();
          n.ringMesh.geometry.dispose();
          n.ringMat.dispose();
        });

        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    return (
      <div
        ref={mountRef}
        data-testid="hd2d-battle-canvas"
        className="w-full h-full relative select-none"
      />
    );
  }
);
