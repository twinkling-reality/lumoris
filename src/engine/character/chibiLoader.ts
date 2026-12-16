import * as THREE from 'three';

export interface RigBoneSpec {
  index: number;
  parentIndex: number;
  restPos: THREE.Vector3;
}

export interface LoadedChibiAsset {
  geometry: THREE.BufferGeometry;
  bones: RigBoneSpec[];
}

/**
 * Loads the watertight, 11-bone rigged frosted-glass Mochi Chibi binary asset (CHB4)
 * containing exact anatomical + Laplacian skin weights (4/vert) and 20-ray BVH AO.
 */
export async function loadChibiAsset(
  url = '/models/chibi-spirit.bin'
): Promise<LoadedChibiAsset> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch rigged chibi asset (${res.status}): ${url}`);
  }

  const buffer = await res.arrayBuffer();
  const magic = String.fromCharCode(...new Uint8Array(buffer, 0, 4));
  if (magic !== 'CHB4') {
    throw new Error(`Unexpected chibi binary format "${magic}" (expected "CHB4")`);
  }

  const dv = new DataView(buffer);
  const version = dv.getUint32(4, true);
  if (version !== 4) {
    throw new Error(`Unsupported CHB4 version ${version}`);
  }

  const vertexCount = dv.getUint32(8, true);
  const indexCount = dv.getUint32(12, true);
  const boneCount = dv.getUint32(16, true);

  let offset = 20;
  const bones: RigBoneSpec[] = [];
  for (let b = 0; b < boneCount; b++) {
    const parentIndex = dv.getInt32(offset, true);
    const rx = dv.getFloat32(offset + 4, true);
    const ry = dv.getFloat32(offset + 8, true);
    const rz = dv.getFloat32(offset + 12, true);
    offset += 16;
    bones.push({
      index: b,
      parentIndex,
      restPos: new THREE.Vector3(rx, ry, rz),
    });
  }

  const stride = 17;
  const floatCount = vertexCount * stride;
  const interleaved = new Float32Array(buffer, offset, floatCount);
  offset += floatCount * 4;

  const indices = new Uint32Array(buffer, offset, indexCount);

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const skinIdx = new Float32Array(vertexCount * 4);
  const skinWeight = new Float32Array(vertexCount * 4);
  const rigMeta = new Float32Array(vertexCount * 3);

  for (let i = 0; i < vertexCount; i++) {
    const s = i * stride;
    const p3 = i * 3;
    const p4 = i * 4;

    positions[p3] = interleaved[s];
    positions[p3 + 1] = interleaved[s + 1];
    positions[p3 + 2] = interleaved[s + 2];

    normals[p3] = interleaved[s + 3];
    normals[p3 + 1] = interleaved[s + 4];
    normals[p3 + 2] = interleaved[s + 5];

    skinIdx[p4] = interleaved[s + 6];
    skinIdx[p4 + 1] = interleaved[s + 7];
    skinIdx[p4 + 2] = interleaved[s + 8];
    skinIdx[p4 + 3] = interleaved[s + 9];

    skinWeight[p4] = interleaved[s + 10];
    skinWeight[p4 + 1] = interleaved[s + 11];
    skinWeight[p4 + 2] = interleaved[s + 12];
    skinWeight[p4 + 3] = interleaved[s + 13];

    rigMeta[p3] = interleaved[s + 14];
    rigMeta[p3 + 1] = interleaved[s + 15];
    rigMeta[p3 + 2] = interleaved[s + 16];
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('aSkinIdx', new THREE.BufferAttribute(skinIdx, 4));
  geometry.setAttribute('aSkinWeight', new THREE.BufferAttribute(skinWeight, 4));
  geometry.setAttribute('aRigMeta', new THREE.BufferAttribute(rigMeta, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();

  return { geometry, bones };
}
