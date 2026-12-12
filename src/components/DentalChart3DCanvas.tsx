import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type DentalChartCameraView = 'perspective' | 'front' | 'upper' | 'lower';

export interface Tooth3DMeta {
  fdi: number;
  labelAr: string;
}

interface DentalChart3DCanvasProps {
  dentition: 'permanent' | 'primary';
  selectedTeeth: number[];
  selectedColor: string;
  cameraView: DentalChartCameraView;
  viewNonce?: number;
  teethMeta: Tooth3DMeta[];
  onToggleTooth: (fdi: number) => void;
  onHoverTooth: (fdi: number | null) => void;
  onWebGLUnsupported?: () => void;
}

type ToothKind = 'molar' | 'premolar' | 'canine' | 'incisor';

const _targetColor = new THREE.Color();
const _baseEnamelColor = new THREE.Color('#fbf7ed');
const _hoverEnamelColor = new THREE.Color('#ccfbf1');
const _hoverEmissive = new THREE.Color('#0f766e');
const _zeroEmissive = new THREE.Color('#000000');

function getToothKind(fdi: number): ToothKind {
  const unit = fdi % 10;
  const isPrimary = fdi >= 51;
  if (isPrimary) {
    if (unit >= 4) return 'molar';
    if (unit === 3) return 'canine';
    return 'incisor';
  }
  if (unit >= 6) return 'molar';
  if (unit >= 4) return 'premolar';
  if (unit === 3) return 'canine';
  return 'incisor';
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createBadgeTexture(
  fdi: number,
  active: boolean,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const r = 16;
    ctx.beginPath();
    ctx.roundRect(6, 8, 84, 48, r);
    ctx.fillStyle = active ? accentHex : 'rgba(255, 255, 255, 0.94)';
    ctx.fill();
    ctx.lineWidth = active ? 3 : 2.5;
    ctx.strokeStyle = active ? '#ffffff' : '#64748b';
    ctx.stroke();

    ctx.fillStyle = active ? '#ffffff' : '#0f172a';
    ctx.font = '700 28px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(fdi), 48, 33);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(4, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

function createSharedGeometries() {
  const incisorShape = new THREE.Shape();
  incisorShape.moveTo(-0.24, -0.34);
  incisorShape.quadraticCurveTo(-0.26, 0.08, -0.18, 0.34);
  incisorShape.quadraticCurveTo(0, 0.4, 0.18, 0.34);
  incisorShape.quadraticCurveTo(0.26, 0.08, 0.24, -0.34);
  incisorShape.quadraticCurveTo(0, -0.38, -0.24, -0.34);
  const incisorCrown = new THREE.ExtrudeGeometry(incisorShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.06,
    bevelSegments: 4,
    curveSegments: 10,
  });
  incisorCrown.center();

  const caninePoints = [
    new THREE.Vector2(0.0, -0.42),
    new THREE.Vector2(0.18, -0.32),
    new THREE.Vector2(0.27, -0.05),
    new THREE.Vector2(0.25, 0.22),
    new THREE.Vector2(0.14, 0.36),
    new THREE.Vector2(0.0, 0.4),
  ];
  const canineCrown = new THREE.LatheGeometry(caninePoints, 20);
  canineCrown.scale(0.95, 1, 0.85);

  const premolarPoints = [
    new THREE.Vector2(0.0, -0.34),
    new THREE.Vector2(0.26, -0.26),
    new THREE.Vector2(0.32, 0.02),
    new THREE.Vector2(0.27, 0.26),
    new THREE.Vector2(0.15, 0.34),
    new THREE.Vector2(0.0, 0.32),
  ];
  const premolarCrown = new THREE.LatheGeometry(premolarPoints, 22);
  premolarCrown.scale(0.95, 1, 1.08);

  const molarPoints = [
    new THREE.Vector2(0.0, -0.32),
    new THREE.Vector2(0.38, -0.24),
    new THREE.Vector2(0.42, 0.04),
    new THREE.Vector2(0.36, 0.28),
    new THREE.Vector2(0.22, 0.34),
    new THREE.Vector2(0.0, 0.28),
  ];
  const molarCrown = new THREE.LatheGeometry(molarPoints, 24);
  molarCrown.scale(1.04, 1, 1.06);

  const cuspLobe = new THREE.SphereGeometry(0.14, 14, 12);
  cuspLobe.scale(1, 0.72, 1);

  const rootPoints = [
    new THREE.Vector2(0.0, -0.42),
    new THREE.Vector2(0.07, -0.22),
    new THREE.Vector2(0.15, 0.12),
    new THREE.Vector2(0.17, 0.28),
    new THREE.Vector2(0.0, 0.28),
  ];
  const singleRoot = new THREE.LatheGeometry(rootPoints, 14);

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sCtx = shadowCanvas.getContext('2d');
  if (sCtx) {
    const grad = sCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.26)');
    grad.addColorStop(0.65, 'rgba(15, 23, 42, 0.08)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 256, 256);
  }
  const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
  shadowTexture.colorSpace = THREE.SRGBColorSpace;

  return {
    incisorCrown,
    canineCrown,
    premolarCrown,
    molarCrown,
    cuspLobe,
    singleRoot,
    shadowTexture,
  };
}

function getCameraPreset(view: DentalChartCameraView): {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  jawOpen: number;
} {
  switch (view) {
    case 'front':
      return {
        pos: new THREE.Vector3(0, 0.35, 11.4),
        target: new THREE.Vector3(0, 0, 0.55),
        jawOpen: 0.18,
      };
    case 'upper':
      return {
        pos: new THREE.Vector3(0, -5.6, 5.4),
        target: new THREE.Vector3(0, 1.4, 0.15),
        jawOpen: 0.72,
      };
    case 'lower':
      return {
        pos: new THREE.Vector3(0, 5.6, 5.4),
        target: new THREE.Vector3(0, -1.4, 0.15),
        jawOpen: 0.72,
      };
    case 'perspective':
    default:
      return {
        pos: new THREE.Vector3(5.6, 3.2, 10.2),
        target: new THREE.Vector3(0, 0, 0.35),
        jawOpen: 0.26,
      };
  }
}

export function DentalChart3DCanvas({
  dentition,
  selectedTeeth,
  selectedColor,
  cameraView,
  viewNonce = 0,
  teethMeta,
  onToggleTooth,
  onHoverTooth,
  onWebGLUnsupported,
}: DentalChart3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const onToggleRef = useRef(onToggleTooth);
  const onHoverRef = useRef(onHoverTooth);
  onToggleRef.current = onToggleTooth;
  onHoverRef.current = onHoverTooth;

  const selectedSetRef = useRef<Set<number>>(new Set(selectedTeeth));
  const selectedColorRef = useRef<string>(selectedColor);
  const hoveredFdiRef = useRef<number | null>(null);

  const sceneControllerRef = useRef<{
    rebuildDentition: (mode: 'permanent' | 'primary') => void;
    updateMaterials: () => void;
    animateToView: (view: DentalChartCameraView) => void;
  } | null>(null);

  useEffect(() => {
    selectedSetRef.current = new Set(selectedTeeth);
    selectedColorRef.current = selectedColor;
    sceneControllerRef.current?.updateMaterials();
  }, [selectedTeeth, selectedColor]);

  useEffect(() => {
    sceneControllerRef.current?.rebuildDentition(dentition);
    sceneControllerRef.current?.updateMaterials();
  }, [dentition]);

  useEffect(() => {
    sceneControllerRef.current?.animateToView(cameraView);
  }, [cameraView, viewNonce]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglFailed(true);
      onWebGLUnsupported?.();
      return;
    }

    const width = container.clientWidth || 600;
    const height = container.clientHeight || 340;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#f1f5f9');
    scene.fog = new THREE.Fog('#f1f5f9', 16, 32);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 80);
    const initialPreset = getCameraPreset(cameraView);
    camera.position.copy(initialPreset.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(initialPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 5.5;
    controls.maxDistance = 17.5;
    controls.minPolarAngle = 0.24;
    controls.maxPolarAngle = Math.PI - 0.24;
    controls.update();

    const hemiLight = new THREE.HemisphereLight('#e0f2fe', '#94a3b8', 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff8eb', 2.0);
    keyLight.position.set(6, 9, 8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 26;
      keyLight.shadow.camera.left = -6;
      keyLight.shadow.camera.right = 6;
      keyLight.shadow.camera.top = 6;
      keyLight.shadow.camera.bottom = -6;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#bae6fd', 0.9);
    rimLight.position.set(-7, -4, -6);
    scene.add(rimLight);

    const shared = createSharedGeometries();

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 11),
      new THREE.MeshBasicMaterial({
        map: shared.shadowTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, -2.75, 0);
    scene.add(shadowPlane);

    const rootJawGroup = new THREE.Group();
    const upperArchGroup = new THREE.Group();
    const lowerArchGroup = new THREE.Group();
    // Pivot lower jaw near TMJ condyle (-Z) for realistic articulation
    lowerArchGroup.position.set(0, -initialPreset.jawOpen * 0.45, 0);
    lowerArchGroup.rotation.x = initialPreset.jawOpen * 0.45;
    upperArchGroup.position.set(0, initialPreset.jawOpen * 0.35, 0);
    rootJawGroup.add(upperArchGroup, lowerArchGroup);
    scene.add(rootJawGroup);

    const gingivaMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e8a3b0'),
      roughness: 0.42,
      metalness: 0.0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.32,
    });

    const rootDentinMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e6dec8'),
      roughness: 0.62,
      metalness: 0.0,
    });

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    interface ToothEntry {
      fdi: number;
      group: THREE.Group;
      crownMat: THREE.MeshPhysicalMaterial;
      hitMeshes: THREE.Object3D[];
      sprite: THREE.Sprite;
      spriteMat: THREE.SpriteMaterial;
      defaultTex: THREE.CanvasTexture;
      activeTexCache: Map<string, THREE.CanvasTexture>;
    }

    const toothEntries = new Map<number, ToothEntry>();
    let clickableTargets: THREE.Object3D[] = [];
    const disposableArchGeos: THREE.BufferGeometry[] = [];

    function clearJawGroup() {
      for (const entry of toothEntries.values()) {
        entry.crownMat.dispose();
        entry.spriteMat.dispose();
        entry.defaultTex.dispose();
        for (const tex of entry.activeTexCache.values()) {
          tex.dispose();
        }
      }
      toothEntries.clear();
      clickableTargets = [];
      for (const g of disposableArchGeos) {
        g.dispose();
      }
      disposableArchGeos.length = 0;
      upperArchGroup.clear();
      lowerArchGroup.clear();
    }

    function buildSingleTooth(
      parentArch: THREE.Group,
      fdi: number,
      arch: 'upper' | 'lower',
      pos: THREE.Vector3,
      angleY: number
    ) {
      const kind = getToothKind(fdi);
      const isPrimary = fdi >= 51;
      const scaleFactor = isPrimary ? 0.88 : 1.0;

      const toothGroup = new THREE.Group();
      toothGroup.position.copy(pos);
      toothGroup.rotation.y = angleY;
      const flipY = arch === 'upper' ? 1 : -1;
      toothGroup.userData.fdi = fdi;

      const crownMat = new THREE.MeshPhysicalMaterial({
        color: _baseEnamelColor.clone(),
        roughness: 0.18,
        metalness: 0.02,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
      });

      const crownGroup = new THREE.Group();
      crownGroup.scale.set(scaleFactor, scaleFactor * flipY, scaleFactor);

      let crownGeo: THREE.BufferGeometry;
      if (kind === 'incisor') crownGeo = shared.incisorCrown;
      else if (kind === 'canine') crownGeo = shared.canineCrown;
      else if (kind === 'premolar') crownGeo = shared.premolarCrown;
      else crownGeo = shared.molarCrown;

      const crownMesh = new THREE.Mesh(crownGeo, crownMat);
      crownMesh.position.y = -0.18;
      if (!isSoftwareGl) {
        crownMesh.castShadow = true;
        crownMesh.receiveShadow = true;
      }
      crownMesh.userData.fdi = fdi;
      crownGroup.add(crownMesh);

      const hitMeshes: THREE.Object3D[] = [crownMesh];

      if (kind === 'molar') {
        const offsets: [number, number][] = [
          [-0.16, -0.16],
          [0.16, -0.16],
          [-0.16, 0.16],
          [0.16, 0.16],
        ];
        for (const [cx, cz] of offsets) {
          const cusp = new THREE.Mesh(shared.cuspLobe, crownMat);
          cusp.position.set(cx, -0.45, cz);
          cusp.userData.fdi = fdi;
          crownGroup.add(cusp);
          hitMeshes.push(cusp);
        }
      } else if (kind === 'premolar') {
        const offsets: [number, number][] = [
          [0, -0.15],
          [0, 0.15],
        ];
        for (const [cx, cz] of offsets) {
          const cusp = new THREE.Mesh(shared.cuspLobe, crownMat);
          cusp.scale.set(0.85, 0.7, 0.85);
          cusp.position.set(cx, -0.43, cz);
          cusp.userData.fdi = fdi;
          crownGroup.add(cusp);
          hitMeshes.push(cusp);
        }
      }

      if (kind === 'molar') {
        const rootOffsets: [number, number][] = [
          [-0.15, 0.08],
          [0.15, -0.06],
        ];
        for (const [rx, rz] of rootOffsets) {
          const root = new THREE.Mesh(shared.singleRoot, rootDentinMaterial);
          root.position.set(rx, 0.36, rz);
          root.rotation.x = Math.PI;
          root.userData.fdi = fdi;
          crownGroup.add(root);
        }
      } else {
        const root = new THREE.Mesh(shared.singleRoot, rootDentinMaterial);
        root.position.set(0, 0.36, 0);
        root.rotation.x = Math.PI;
        root.userData.fdi = fdi;
        crownGroup.add(root);
      }

      toothGroup.add(crownGroup);

      const defaultTex = createBadgeTexture(fdi, false, selectedColorRef.current, maxAniso);
      const spriteMat = new THREE.SpriteMaterial({
        map: defaultTex,
        transparent: true,
        depthTest: false,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.scale.set(0.56, 0.38, 1);
      sprite.position.set(0, arch === 'upper' ? 0.56 : -0.56, 0.44);
      sprite.renderOrder = 4;
      sprite.userData.fdi = fdi;
      toothGroup.add(sprite);
      hitMeshes.push(sprite);

      parentArch.add(toothGroup);

      toothEntries.set(fdi, {
        fdi,
        group: toothGroup,
        crownMat,
        hitMeshes,
        sprite,
        spriteMat,
        defaultTex,
        activeTexCache: new Map(),
      });
      clickableTargets.push(...hitMeshes);
    }

    function buildArchGingiva(
      parentArch: THREE.Group,
      curvePoints: THREE.Vector3[],
      yOffset: number
    ) {
      const curve = new THREE.CatmullRomCurve3(curvePoints);
      const tubeGeo = new THREE.TubeGeometry(curve, 56, 0.34, 14, false);
      tubeGeo.scale(1, 0.72, 1);
      const gumMesh = new THREE.Mesh(tubeGeo, gingivaMaterial);
      gumMesh.position.y = yOffset;
      if (!isSoftwareGl) {
        gumMesh.receiveShadow = true;
      }
      disposableArchGeos.push(tubeGeo);
      parentArch.add(gumMesh);
    }

    function buildDentition(mode: 'permanent' | 'primary') {
      clearJawGroup();

      const upperRight =
        mode === 'primary' ? [55, 54, 53, 52, 51] : [18, 17, 16, 15, 14, 13, 12, 11];
      const upperLeft =
        mode === 'primary' ? [61, 62, 63, 64, 65] : [21, 22, 23, 24, 25, 26, 27, 28];
      const lowerRight =
        mode === 'primary' ? [85, 84, 83, 82, 81] : [48, 47, 46, 45, 44, 43, 42, 41];
      const lowerLeft =
        mode === 'primary' ? [71, 72, 73, 74, 75] : [31, 32, 33, 34, 35, 36, 37, 38];

      const upperList = [...upperRight, ...upperLeft];
      const lowerList = [...lowerRight, ...lowerLeft];
      const half = upperList.length / 2;

      const upperCurvePts: THREE.Vector3[] = [];
      const lowerCurvePts: THREE.Vector3[] = [];

      const archWidth = mode === 'primary' ? 2.45 : 3.25;
      const archDepth = mode === 'primary' ? 2.35 : 3.45;

      upperList.forEach((fdi, idx) => {
        const signedNorm = (idx + 0.5 - half) / half;
        const theta = signedNorm * (Math.PI * 0.46);
        const x = Math.sin(theta) * archWidth;
        const z = Math.cos(theta) * archDepth - archDepth * 0.48;
        const pos = new THREE.Vector3(x, 1.05, z);
        upperCurvePts.push(new THREE.Vector3(x, 0, z));
        buildSingleTooth(upperArchGroup, fdi, 'upper', pos, theta);
      });

      lowerList.forEach((fdi, idx) => {
        const signedNorm = (idx + 0.5 - half) / half;
        const theta = signedNorm * (Math.PI * 0.46);
        const x = Math.sin(theta) * (archWidth * 0.96);
        const z = Math.cos(theta) * (archDepth * 0.96) - archDepth * 0.46;
        const pos = new THREE.Vector3(x, -1.05, z);
        lowerCurvePts.push(new THREE.Vector3(x, 0, z));
        buildSingleTooth(lowerArchGroup, fdi, 'lower', pos, theta);
      });

      buildArchGingiva(upperArchGroup, upperCurvePts, 1.38);
      buildArchGingiva(lowerArchGroup, lowerCurvePts, -1.38);
    }

    function updateMaterials() {
      const selectedSet = selectedSetRef.current;
      const colorHex = selectedColorRef.current;
      const hoveredFdi = hoveredFdiRef.current;

      for (const entry of toothEntries.values()) {
        const isSelected = selectedSet.has(entry.fdi);
        const isHovered = hoveredFdi === entry.fdi;

        if (isSelected) {
          _targetColor.set(colorHex);
          entry.crownMat.color.copy(_targetColor);
          entry.crownMat.emissive.copy(_targetColor);
          entry.crownMat.emissiveIntensity = isHovered ? 0.36 : 0.22;
          entry.crownMat.roughness = 0.24;

          let activeTex = entry.activeTexCache.get(colorHex);
          if (!activeTex) {
            activeTex = createBadgeTexture(entry.fdi, true, colorHex, maxAniso);
            entry.activeTexCache.set(colorHex, activeTex);
          }
          entry.spriteMat.map = activeTex;
          entry.spriteMat.needsUpdate = true;
          entry.group.scale.setScalar(isHovered ? 1.09 : 1.04);
        } else if (isHovered) {
          entry.crownMat.color.copy(_hoverEnamelColor);
          entry.crownMat.emissive.copy(_hoverEmissive);
          entry.crownMat.emissiveIntensity = 0.2;
          entry.crownMat.roughness = 0.16;
          entry.spriteMat.map = entry.defaultTex;
          entry.spriteMat.needsUpdate = true;
          entry.group.scale.setScalar(1.08);
        } else {
          entry.crownMat.color.copy(_baseEnamelColor);
          entry.crownMat.emissive.copy(_zeroEmissive);
          entry.crownMat.emissiveIntensity = 0;
          entry.crownMat.roughness = 0.18;
          entry.spriteMat.map = entry.defaultTex;
          entry.spriteMat.needsUpdate = true;
          entry.group.scale.setScalar(1.0);
        }
      }
      requestRender();
    }

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let transitionActive = false;
    let currentJawOpen = initialPreset.jawOpen;
    let goalJawOpen = initialPreset.jawOpen;
    const goalPos = new THREE.Vector3().copy(initialPreset.pos);
    const goalTarget = new THREE.Vector3().copy(initialPreset.target);
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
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

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        if (transitionActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, goalPos.x, 8, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, goalPos.y, 8, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, goalPos.z, 8, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, goalTarget.x, 8, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, goalTarget.y, 8, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, goalTarget.z, 8, dt);
          currentJawOpen = THREE.MathUtils.damp(currentJawOpen, goalJawOpen, 8, dt);

          upperArchGroup.position.y = currentJawOpen * 0.35;
          lowerArchGroup.position.y = -currentJawOpen * 0.45;
          lowerArchGroup.rotation.x = currentJawOpen * 0.45;

          const distLeft =
            camera.position.distanceTo(goalPos) +
            controls.target.distanceTo(goalTarget) +
            Math.abs(currentJawOpen - goalJawOpen);
          if (distLeft < 0.015) {
            camera.position.copy(goalPos);
            controls.target.copy(goalTarget);
            currentJawOpen = goalJawOpen;
            upperArchGroup.position.y = currentJawOpen * 0.35;
            lowerArchGroup.position.y = -currentJawOpen * 0.45;
            lowerArchGroup.rotation.x = currentJawOpen * 0.45;
            transitionActive = false;
          } else {
            renderDirty = true;
          }
        }

        const dampingChanged = controls.update();
        if (dampingChanged && controls.enableDamping) {
          renderDirty = true;
        }
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    function animateToView(view: DentalChartCameraView) {
      const preset = getCameraPreset(view);
      goalPos.copy(preset.pos);
      goalTarget.copy(preset.target);
      goalJawOpen = preset.jawOpen;
      transitionActive = true;
      lastTime = performance.now();
      requestRender();
    }

    buildDentition(dentition);
    updateMaterials();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleControlsChange = () => {
      requestRender();
    };
    const handleControlsStart = () => {
      transitionActive = false;
    };
    controls.addEventListener('change', handleControlsChange);
    controls.addEventListener('start', handleControlsStart);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos: { x: number; y: number } | null = null;
    let lastMoveTime = 0;

    function pickTooth(clientX: number, clientY: number): number | null {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableTargets, false);
      if (hits.length === 0) return null;
      const fdi = hits[0].object.userData.fdi;
      return typeof fdi === 'number' ? fdi : null;
    }

    const handlePointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!downPos) return;
      const dx = e.clientX - downPos.x;
      const dy = e.clientY - downPos.y;
      downPos = null;
      if (Math.hypot(dx, dy) > 7) return;
      const fdi = pickTooth(e.clientX, e.clientY);
      if (fdi !== null) {
        onToggleRef.current(fdi);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveTime < 35) return;
      lastMoveTime = now;
      const fdi = pickTooth(e.clientX, e.clientY);
      if (fdi !== hoveredFdiRef.current) {
        hoveredFdiRef.current = fdi;
        renderer.domElement.style.cursor = fdi !== null ? 'pointer' : 'grab';
        onHoverRef.current(fdi);
        updateMaterials();
      }
    };

    const handlePointerLeave = () => {
      if (hoveredFdiRef.current !== null) {
        hoveredFdiRef.current = null;
        renderer.domElement.style.cursor = 'grab';
        onHoverRef.current(null);
        updateMaterials();
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(240, Math.floor(entry.contentRect.width));
      const h = Math.max(220, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    sceneControllerRef.current = {
      rebuildDentition: buildDentition,
      updateMaterials,
      animateToView,
    };

    requestRender();

    return () => {
      sceneControllerRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('change', handleControlsChange);
      controls.removeEventListener('start', handleControlsStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);

      clearJawGroup();
      gingivaMaterial.dispose();
      rootDentinMaterial.dispose();
      shared.incisorCrown.dispose();
      shared.canineCrown.dispose();
      shared.premolarCrown.dispose();
      shared.molarCrown.dispose();
      shared.cuspLobe.dispose();
      shared.singleRoot.dispose();
      shared.shadowTexture.dispose();
      (shadowPlane.geometry as THREE.BufferGeometry).dispose();
      (shadowPlane.material as THREE.Material).dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  if (webglFailed) {
    return null;
  }

  return (
    <div
      ref={mountRef}
      data-teeth-count={teethMeta.length}
      aria-label="نموذج dental chart ثلاثي الأبعاد"
      className="h-[290px] w-full overflow-hidden rounded-xl border border-slate-200/90 bg-slate-100 sm:h-[340px]"
    />
  );
}
