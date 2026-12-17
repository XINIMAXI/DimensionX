import * as THREE from 'three';
import type { VfxStyle } from './types';

interface ActiveVfxItem {
  group: THREE.Group;
  age: number;
  duration: number;
  update: (t: number, dt: number) => void;
}

const _tmpVec = new THREE.Vector3();

/**
 * Modular 3D Stylized VFX Spawner for Octopath / Expedition-inspired flashy attacks.
 */
export class BattleVfxManager {
  private scene: THREE.Scene;
  private active: ActiveVfxItem[] = [];

  // Shared reusable geometries to minimize allocations
  private sphereGeo = new THREE.SphereGeometry(1, 14, 12);
  private torusGeo = new THREE.TorusGeometry(1, 0.08, 8, 32);
  private cylinderGeo = new THREE.CylinderGeometry(0.65, 0.95, 1, 16, 1, true);
  private coneGeo = new THREE.ConeGeometry(0.28, 1.4, 5);
  private shardGeo = new THREE.OctahedronGeometry(0.14, 0);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public spawnSkillVfx(
    style: VfxStyle,
    casterPos: THREE.Vector3,
    targetPositions: THREE.Vector3[],
    primaryHex: string,
    secondaryHex: string,
    boostLevel: number
  ): void {
    const scaleBoost = 1 + boostLevel * 0.22;
    const primary = new THREE.Color(primaryHex);
    const secondary = new THREE.Color(secondaryHex);

    // Caster aura burst
    this.spawnRingBurst(casterPos, primary, 0.9 * scaleBoost, 0.48);

    const targets = targetPositions.length > 0 ? targetPositions : [casterPos];
    for (const targetPos of targets) {
      if (style === 'solar_pillar' || style === 'nature_wrath' || style === 'void_dominion') {
        this.spawnPillarAndShockwave(targetPos, primary, secondary, scaleBoost);
      } else if (style === 'frost_zero' || style === 'frost_thrust') {
        this.spawnFrostSpikes(targetPos, primary, secondary, scaleBoost);
      } else if (style === 'chronos_cataclysm' || style === 'chronos_gear' || style === 'chronos_slash') {
        this.spawnChronosGear(targetPos, primary, secondary, scaleBoost);
      } else if (style === 'void_eclipse' || style === 'void_cleave') {
        this.spawnEclipseImplosion(targetPos, primary, secondary, scaleBoost);
      } else if (style === 'solar_aegis' || style === 'nature_bloom' || style === 'frost_aegis') {
        this.spawnSanctuarySpiral(targetPos, primary, secondary, scaleBoost);
      } else {
        this.spawnCrossSlash(targetPos, primary, secondary, scaleBoost);
      }
      this.spawnSparkBurst(targetPos, primary, secondary, Math.round(14 * scaleBoost));
    }
  }

  public spawnBreakShatter(pos: THREE.Vector3): void {
    const gold = new THREE.Color('#fde047');
    const ice = new THREE.Color('#7dd3fc');
    this.spawnRingBurst(pos, gold, 1.9, 0.7);
    this.spawnSparkBurst(pos, gold, ice, 24);
  }

  public spawnParryFlash(pos: THREE.Vector3): void {
    const cyan = new THREE.Color('#38bdf8');
    const white = new THREE.Color('#ffffff');
    this.spawnRingBurst(pos, white, 1.4, 0.42);
    this.spawnSparkBurst(pos, cyan, white, 16);
  }

  private spawnRingBurst(pos: THREE.Vector3, color: THREE.Color, maxRadius: number, duration: number): void {
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y + 0.12, pos.z);

    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const ring = new THREE.Mesh(this.torusGeo, mat);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    this.scene.add(group);

    this.active.push({
      group,
      age: 0,
      duration,
      update: (t) => {
        const s = 0.25 + t * maxRadius;
        ring.scale.set(s, s, 1 + (1 - t) * 1.4);
        mat.opacity = Math.max(0, (1 - t) * 0.9);
      },
    });
  }

  private spawnCrossSlash(
    pos: THREE.Vector3,
    primary: THREE.Color,
    secondary: THREE.Color,
    scale: number
  ): void {
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y + 0.95, pos.z);

    const mat1 = new THREE.MeshBasicMaterial({
      color: primary,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mat2 = mat1.clone();
    mat2.color.copy(secondary);

    const arc1 = new THREE.Mesh(this.torusGeo, mat1);
    arc1.scale.set(1.25 * scale, 1.25 * scale, 2.2);
    arc1.rotation.set(0.4, 0.3, Math.PI / 4);

    const arc2 = new THREE.Mesh(this.torusGeo, mat2);
    arc2.scale.set(1.1 * scale, 1.1 * scale, 2.0);
    arc2.rotation.set(-0.35, -0.25, -Math.PI / 4);

    group.add(arc1, arc2);
    this.scene.add(group);

    this.active.push({
      group,
      age: 0,
      duration: 0.55,
      update: (t) => {
        arc1.rotation.y = t * 2.2;
        arc2.rotation.y = -t * 2.4;
        const pop = 0.6 + Math.sin(t * Math.PI) * 0.85 * scale;
        group.scale.setScalar(pop);
        mat1.opacity = Math.max(0, 1 - t);
        mat2.opacity = Math.max(0, 1 - t);
      },
    });
  }

  private spawnPillarAndShockwave(
    pos: THREE.Vector3,
    primary: THREE.Color,
    secondary: THREE.Color,
    scale: number
  ): void {
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y, pos.z);

    const beamMat = new THREE.MeshBasicMaterial({
      color: primary,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: secondary,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: primary,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const outerBeam = new THREE.Mesh(this.cylinderGeo, beamMat);
    outerBeam.position.y = 3.6;
    outerBeam.scale.set(1.1 * scale, 7.2, 1.1 * scale);

    const coreBeam = new THREE.Mesh(this.cylinderGeo, innerMat);
    coreBeam.position.y = 3.6;
    coreBeam.scale.set(0.45 * scale, 7.2, 0.45 * scale);

    const shockRing = new THREE.Mesh(this.torusGeo, ringMat);
    shockRing.rotation.x = Math.PI / 2;
    shockRing.position.y = 0.16;

    group.add(outerBeam, coreBeam, shockRing);
    this.scene.add(group);

    this.active.push({
      group,
      age: 0,
      duration: 0.95,
      update: (t) => {
        const pulse = Math.sin(Math.min(1, t * 2) * Math.PI * 0.5);
        const w = (1.15 - t * 0.55) * scale;
        outerBeam.scale.set(w * pulse, 7.2, w * pulse);
        outerBeam.rotation.y += 0.08;
        coreBeam.scale.set(w * 0.42 * pulse, 7.2, w * 0.42 * pulse);

        const r = 0.4 + t * 2.8 * scale;
        shockRing.scale.set(r, r, 1.6);

        beamMat.opacity = Math.max(0, (1 - t) * 0.85);
        innerMat.opacity = Math.max(0, (1 - t) * 0.95);
        ringMat.opacity = Math.max(0, 1 - t);
      },
    });
  }

  private spawnFrostSpikes(
    pos: THREE.Vector3,
    primary: THREE.Color,
    secondary: THREE.Color,
    scale: number
  ): void {
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y, pos.z);

    const spikes: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; targetY: number }[] = [];
    const count = 7;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const rad = i === 0 ? 0 : 0.72 * scale;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? primary : secondary,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const cone = new THREE.Mesh(this.coneGeo, mat);
      cone.position.set(Math.cos(ang) * rad, -0.5, Math.sin(ang) * rad);
      cone.rotation.z = (Math.random() - 0.5) * 0.35;
      cone.rotation.x = (Math.random() - 0.5) * 0.35;
      const h = (i === 0 ? 1.55 : 0.95 + (i % 3) * 0.25) * scale;
      cone.scale.set(1.1 * scale, h, 1.1 * scale);
      group.add(cone);
      spikes.push({ mesh: cone, mat, targetY: h * 0.55 });
    }

    this.scene.add(group);
    this.active.push({
      group,
      age: 0,
      duration: 0.85,
      update: (t) => {
        const rise = Math.min(1, t * 3.5);
        const fade = t > 0.55 ? 1 - (t - 0.55) / 0.45 : 1;
        for (const s of spikes) {
          s.mesh.position.y = THREE.MathUtils.lerp(-0.4, s.targetY, rise);
          s.mat.opacity = Math.max(0, fade * 0.92);
        }
      },
    });
  }

  private spawnChronosGear(
    pos: THREE.Vector3,
    primary: THREE.Color,
    secondary: THREE.Color,
    scale: number
  ): void {
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y + 1.35, pos.z);

    const outerMat = new THREE.MeshBasicMaterial({
      color: secondary,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: primary,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const wheel = new THREE.Mesh(this.torusGeo, outerMat);
    wheel.scale.setScalar(1.35 * scale);
    group.add(wheel);

    // Clock spokes
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(this.cylinderGeo, innerMat);
      spoke.scale.set(0.06, 2.5 * scale, 0.06);
      spoke.rotation.z = (i / 6) * Math.PI;
      group.add(spoke);
    }

    this.scene.add(group);
    this.active.push({
      group,
      age: 0,
      duration: 0.9,
      update: (t) => {
        group.rotation.z += 0.14;
        group.rotation.y = Math.sin(t * Math.PI) * 0.35;
        const sc = 0.5 + Math.sin(Math.min(1, t * 1.8) * Math.PI * 0.5) * 0.75;
        group.scale.setScalar(sc);
        const op = t > 0.65 ? (1 - t) / 0.35 : 1;
        outerMat.opacity = Math.max(0, op * 0.95);
        innerMat.opacity = Math.max(0, op * 0.85);
      },
    });
  }

  private spawnEclipseImplosion(
    pos: THREE.Vector3,
    primary: THREE.Color,
    secondary: THREE.Color,
    scale: number
  ): void {
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y + 1.1, pos.z);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x1e0933,
      transparent: true,
      opacity: 0.95,
    });
    const coronaMat = new THREE.MeshBasicMaterial({
      color: primary,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: secondary,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const core = new THREE.Mesh(this.sphereGeo, coreMat);
    const corona = new THREE.Mesh(this.sphereGeo, coronaMat);
    const halo = new THREE.Mesh(this.torusGeo, haloMat);
    halo.rotation.x = Math.PI / 2.6;

    group.add(core, corona, halo);
    this.scene.add(group);

    this.active.push({
      group,
      age: 0,
      duration: 0.95,
      update: (t) => {
        const expand = t < 0.5 ? t * 2 : 1 + (t - 0.5) * 1.8;
        core.scale.setScalar(0.55 * scale * (1 - t * 0.4));
        corona.scale.setScalar(0.85 * scale * expand);
        halo.scale.setScalar(1.4 * scale * expand);
        halo.rotation.z += 0.12;
        const op = Math.max(0, 1 - Math.max(0, t - 0.35) / 0.65);
        coreMat.opacity = op;
        coronaMat.opacity = op * 0.75;
        haloMat.opacity = op;
      },
    });
  }

  private spawnSanctuarySpiral(
    pos: THREE.Vector3,
    primary: THREE.Color,
    secondary: THREE.Color,
    scale: number
  ): void {
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y + 0.1, pos.z);

    const ringMat = new THREE.MeshBasicMaterial({
      color: primary,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring2Mat = new THREE.MeshBasicMaterial({
      color: secondary,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const r1 = new THREE.Mesh(this.torusGeo, ringMat);
    r1.rotation.x = Math.PI / 2;
    r1.scale.setScalar(1.1 * scale);

    const r2 = new THREE.Mesh(this.torusGeo, ring2Mat);
    r2.rotation.x = Math.PI / 2;
    r2.scale.setScalar(0.75 * scale);

    group.add(r1, r2);
    this.scene.add(group);

    this.active.push({
      group,
      age: 0,
      duration: 0.85,
      update: (t) => {
        r1.position.y = t * 1.9;
        r2.position.y = t * 2.5;
        r1.rotation.z += 0.1;
        r2.rotation.z -= 0.14;
        const op = Math.max(0, 1 - t);
        ringMat.opacity = op;
        ring2Mat.opacity = op;
      },
    });
  }

  private spawnSparkBurst(
    pos: THREE.Vector3,
    primary: THREE.Color,
    secondary: THREE.Color,
    count: number
  ): void {
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y + 0.85, pos.z);

    const particles: {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      vx: number;
      vy: number;
      vz: number;
    }[] = [];

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? primary : secondary,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const shard = new THREE.Mesh(this.shardGeo, mat);
      const theta = Math.random() * Math.PI * 2;
      const speed = 1.6 + Math.random() * 3.4;
      const vy = 1.2 + Math.random() * 3.2;
      group.add(shard);
      particles.push({
        mesh: shard,
        mat,
        vx: Math.cos(theta) * speed,
        vy,
        vz: Math.sin(theta) * speed,
      });
    }

    this.scene.add(group);
    this.active.push({
      group,
      age: 0,
      duration: 0.72,
      update: (t, dt) => {
        for (const p of particles) {
          _tmpVec.set(p.vx, p.vy, p.vz).multiplyScalar(dt);
          p.mesh.position.add(_tmpVec);
          p.vy -= 6.5 * dt;
          p.mesh.rotation.x += 0.2;
          p.mesh.rotation.y += 0.2;
          p.mat.opacity = Math.max(0, 1 - t);
          p.mesh.scale.setScalar(Math.max(0.2, 1 - t * 0.7));
        }
      },
    });
  }

  public update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const item = this.active[i];
      item.age += dt;
      const t = Math.min(1, item.age / item.duration);
      item.update(t, dt);
      if (item.age >= item.duration) {
        item.group.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.Material) {
            child.material.dispose();
          }
        });
        this.scene.remove(item.group);
        this.active.splice(i, 1);
      }
    }
  }

  public dispose(): void {
    for (const item of this.active) {
      item.group.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.Material) {
          child.material.dispose();
        }
      });
      this.scene.remove(item.group);
    }
    this.active = [];
    this.sphereGeo.dispose();
    this.torusGeo.dispose();
    this.cylinderGeo.dispose();
    this.coneGeo.dispose();
    this.shardGeo.dispose();
  }
}
