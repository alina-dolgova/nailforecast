import * as THREE from 'three';

/**
 * The storm between the forecast and the hand: rhinestones, glitter and drops of
 * the sign's lacquer burst out of the medallion in one wave (no loop).
 */
const N_STONES = 70, N_DROPS = 46;

function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function createStorm() {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0.2, roughness: 0.02, transmission: 0.6, thickness: 0.5,
    ior: 2.2, clearcoat: 1, iridescence: 0.6, transparent: true,
  });
  const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xd8b46a, metalness: 1, roughness: 0.2, transparent: true });
  const dropMat = new THREE.MeshPhysicalMaterial({ color: 0x4a1f8c, roughness: 0.08, clearcoat: 1, transparent: true });
  const dropMat2 = dropMat.clone();

  const stones = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), stoneMat, N_STONES / 2);
  const flakes = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), goldMat, N_STONES / 2);
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), dropMat, N_DROPS / 2);
  const drops2 = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), dropMat2, N_DROPS / 2);
  const sets = [stones, flakes, drops, drops2];
  sets.forEach((m) => { m.frustumCulled = false; group.add(m); });

  const rnd = seeded(7);
  const parts = sets.map((m) => Array.from({ length: m.count }, (_, i) => ({
    a: rnd() * Math.PI * 2,
    z: (rnd() - 0.3) * 0.9,
    ph: (i / m.count) * 0.9 + rnd() * 0.05,
    spin: (rnd() < 0.5 ? -1 : 1) * (2 + rnd() * 4),
    size: 0.6 + rnd() * 0.9,
    axis: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
  })));

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), Sv = new THREE.Vector3();

  function setColors(a, b) { dropMat.color.set(a); dropMat2.color.set(b); }

  /** q 0..1 through the storm; centre in world units; R spread radius; base piece size. */
  function update(q, centre, R, base, reduce) {
    group.visible = q > 0 && q < 1 && !reduce;
    if (!group.visible) return;
    sets.forEach((mesh, si) => {
      const drop = si >= 2;
      parts[si].forEach((p, i) => {
        const s = Math.min(1, Math.max(0, (q - 0.45 * p.ph) / 0.55));
        const r = (0.05 + s ** 1.4 * 0.95) * R;
        V.set(Math.cos(p.a) * r, Math.sin(p.a) * r * 0.8, p.z * r * 0.6).add(centre);
        const sc = s <= 0 || s >= 1 ? 0 : (0.25 + 1.6 * s) * p.size * base * (drop ? 0.8 : 1) * Math.sin(Math.PI * s) ** 0.5;
        Q.setFromAxisAngle(p.axis, p.spin * s);
        Sv.set(sc, sc * (drop ? 1.15 : 1), sc);
        M.compose(V, Q, Sv);
        mesh.setMatrixAt(i, M);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  return { group, update, setColors };
}
