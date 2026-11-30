// One transparent Three.js scene sits directly over the optional camera feed.
let THREE = null, scene = null, camera = null, renderer = null, group3d = null;
let raycaster = null, dragPlane = null, spatialCursor = null, activePieceDrag = null, activePointer = null;
let rotationTarget = null, pointerMoved = false, mirrorInput = true;
let scaleGesture = null;
const pointTargets = new Map(), pinchTargets = new Map(), wristTargets = new Map();
const threeReady = () => !!renderer && !!group3d;

async function init3D(threeModule) {
  const host = $('stage3d');
  try {
    THREE = threeModule;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 1.65, 8.5);
    camera.lookAt(0, 0, 0);
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xe5f5ff, 0x26374a, 1.8));
    const key = new THREE.DirectionalLight(0xfff4dd, 3.2);
    key.position.set(-3.5, 6, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -5;
    key.shadow.camera.right = 5;
    key.shadow.camera.top = 5;
    key.shadow.camera.bottom = -5;
    key.shadow.bias = -0.0004;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x91d5ff, 1.1);
    fill.position.set(5, 2, -4);
    scene.add(fill);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.ShadowMaterial({ color: 0x02060b, opacity: 0.22 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1.65;
    ground.receiveShadow = true;
    scene.add(ground);

    raycaster = new THREE.Raycaster();
    dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    spatialCursor = new THREE.Group();
    const cursorCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0x76e4d1, depthTest: false }),
    );
    const cursorHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.009, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xc2fff3, transparent: true, opacity: 0.86, depthTest: false }),
    );
    spatialCursor.add(cursorCore, cursorHalo);
    spatialCursor.renderOrder = 20;
    spatialCursor.visible = false;
    scene.add(spatialCursor);
    spatialCursor.userData.core = cursorCore;
    spatialCursor.userData.halo = cursorHalo;
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('contextmenu', event => event.preventDefault());
    window.addEventListener('resize', resize3D);
    rebuild3D();
    animate();
  } catch (error) {
    console.error('Unable to initialize the spatial scene.', error);
    const message = $('sceneError');
    message.textContent = 'Không thể khởi tạo không gian 3D. Kiểm tra WebGL và kết nối mạng rồi tải lại trang.';
    message.classList.add('show');
  }
}

function resize3D() {
  if (!renderer || !camera) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function disposeGroup(g) {
  g.traverse(object => {
    if (object.geometry) object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : (object.material ? [object.material] : []);
    for (const material of materials) {
      for (const key in material) {
        const value = material[key];
        if (value && value.isTexture) value.dispose();
      }
      material.dispose();
    }
  });
}

function rebuild3D() {
  if (!THREE || !scene) return;
  if (group3d) {
    scene.remove(group3d);
    disposeGroup(group3d);
  }
  group3d = MDL().build3d(state);
  group3d.userData.sig = MDL().geomSig(state);
  group3d.traverse(object => {
    if (object.isMesh) {
      object.castShadow = true;
      object.receiveShadow = true;
      object.userData.homePosition = object.position.clone();
      object.userData.snapTarget = null;
    }
  });
  scene.add(group3d);
  fitGroupToView();
  MDL().paint3d(group3d, state);
}

function fitGroupToView() {
  if (!group3d || !THREE) return;
  group3d.scale.setScalar(1);
  const bounds = new THREE.Box3().setFromObject(group3d);
  const size = bounds.getSize(new THREE.Vector3());
  const largest = Math.max(size.x, size.y, size.z, 1);
  group3d.scale.setScalar(Math.min(1.35, 3.1 / largest));
}

function sync3D() {
  if (!threeReady()) return;
  if (group3d.userData.sig !== MDL().geomSig(state)) {
    rebuild3D();
    return;
  }
  MDL().paint3d(group3d, state);
  const selected = pointTargets.values().next().value;
  group3d.traverse(object => {
    if (!object.isMesh || !object.material || Array.isArray(object.material)) return;
    if (object.userData.sect === selected) {
      object.material.emissive?.set(0x234d69);
      object.material.emissiveIntensity = 0.75;
    } else {
      object.material.emissive?.set(0x000000);
      object.material.emissiveIntensity = 0;
    }
  });
}

function pointerNdc(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  return new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
}

function handNdc(point) {
  return new THREE.Vector2(mirrorInput ? -point.x : point.x, point.y);
}

function hitAt(ndc) {
  raycaster.setFromCamera(ndc, camera);
  return raycaster.intersectObject(group3d, true).find(hit => hit.object.isMesh) || null;
}

function planePoint(ndc, plane) {
  raycaster.setFromCamera(ndc, camera);
  return raycaster.ray.intersectPlane(plane, new THREE.Vector3());
}

function beginPieceDrag(mesh, ndc, key) {
  dragPlane.set(new THREE.Vector3(0, 1, 0), -mesh.position.y);
  const point = planePoint(ndc, dragPlane);
  if (!point) return;
  activePieceDrag = {
    mesh,
    key,
    startNdc: ndc.clone(),
    offset: mesh.position.clone().sub(point),
    origin: mesh.userData.homePosition.clone(),
  };
}

function movePieceDrag(ndc) {
  if (!activePieceDrag) return;
  const point = planePoint(ndc, dragPlane);
  if (!point) return;
  activePieceDrag.mesh.position.copy(point.add(activePieceDrag.offset));
  activePieceDrag.mesh.userData.snapTarget = null;
}

function finishPieceDrag() {
  if (!activePieceDrag) return;
  const { mesh, origin } = activePieceDrag;
  if (mesh.position.distanceTo(origin) < 1.05) mesh.userData.snapTarget = origin.clone();
  activePieceDrag = null;
}

function onPointerDown(event) {
  if (!threeReady() || event.button > 0) return;
  renderer.domElement.setPointerCapture(event.pointerId);
  activePointer = event.pointerId;
  pointerMoved = false;
  const ndc = pointerNdc(event);
  const hit = hitAt(ndc);
  if (hit && Number.isInteger(hit.object.userData.sect) && state.step >= 1) {
    beginPieceDrag(hit.object, ndc, `pointer-${event.pointerId}`);
    rotationTarget = null;
  } else {
    rotationTarget = { x: event.clientX, y: event.clientY };
  }
}

function onPointerMove(event) {
  if (event.pointerId !== activePointer || !threeReady()) return;
  const ndc = pointerNdc(event);
  if (activePieceDrag) {
    if (activePieceDrag.startNdc.distanceTo(ndc) > 0.018) pointerMoved = true;
    movePieceDrag(ndc);
    return;
  }
  if (rotationTarget) {
    const dx = event.clientX - rotationTarget.x;
    const dy = event.clientY - rotationTarget.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) pointerMoved = true;
    group3d.rotation.y += dx * 0.008;
    group3d.rotation.x += dy * 0.008;
    rotationTarget = { x: event.clientX, y: event.clientY };
  }
}

function onPointerUp(event) {
  if (event.pointerId !== activePointer) return;
  if (activePieceDrag) {
    const mesh = activePieceDrag.mesh;
    finishPieceDrag();
    if (!pointerMoved && Number.isInteger(mesh.userData.sect)) toggleSect(mesh.userData.sect);
  }
  activePointer = null;
  rotationTarget = null;
}

function framePoint(hand, joint = null) {
  return joint === null ? hand.pinchPoint : hand.joints[joint];
}

function handleSpatialFrames(hands) {
  if (!threeReady() || !$('handDrive').checked) return;
  const activeIds = new Set(hands.map(hand => hand.handId));
  for (const [id] of pinchTargets) {
    if (!activeIds.has(id)) releasePinch(id);
  }
  for (const [id] of wristTargets) if (!activeIds.has(id)) wristTargets.delete(id);
  for (const [id] of pointTargets) if (!activeIds.has(id)) pointTargets.delete(id);

  const scalingHands = hands.filter(hand => hand.gesture === 'two_hand_scale');
  if (scalingHands.length >= 2) {
    for (const id of [...pinchTargets.keys()]) releasePinch(id);
    const [left, right] = scalingHands;
    const a = handNdc(left.pinchPoint);
    const b = handNdc(right.pinchPoint);
    const distance = a.distanceTo(b);
    const midpoint = a.clone().add(b).multiplyScalar(0.5);
    updateSpatialCursor(midpoint, 'two_hand_scale', hitAt(midpoint));
    if (!scaleGesture) scaleGesture = { distance, scale: group3d.scale.x };
    const scale = THREE.MathUtils.clamp(scaleGesture.scale * distance / Math.max(scaleGesture.distance, 0.08), 0.45, 2.4);
    group3d.scale.setScalar(scale);
  } else {
    scaleGesture = null;
    if (hands.length && hands.every(hand => hand.gesture === 'two_hand_scale') && spatialCursor) {
      spatialCursor.visible = false;
    }
  }

  for (const hand of hands) {
    if (hand.gesture === 'two_hand_scale') continue;
    const ndc = handNdc(framePoint(hand, hand.gesture === 'point' ? 8 : null));
    const hit = hitAt(ndc);
    updateSpatialCursor(ndc, hand.gesture, hit);
    const sect = hit && Number.isInteger(hit.object.userData.sect) ? hit.object.userData.sect : null;

    if (hand.gesture === 'point') {
      const previous = pointTargets.get(hand.handId);
      if (sect !== null && previous !== sect && state.step >= 1) {
        toggleSect(sect);
        pointTargets.set(hand.handId, sect);
      } else if (sect === null) pointTargets.delete(hand.handId);
    } else {
      pointTargets.delete(hand.handId);
    }

    if (hand.gesture === 'pinch') {
      if (!pinchTargets.has(hand.handId) && hit?.object) {
        beginPieceDrag(hit.object, ndc, hand.handId);
        pinchTargets.set(hand.handId, true);
      } else if (pinchTargets.has(hand.handId)) movePieceDrag(ndc);
    } else if (pinchTargets.has(hand.handId)) {
      releasePinch(hand.handId);
    }

    if (hand.gesture === 'grab') {
      const wrist = hand.joints[0];
      const previous = wristTargets.get(hand.handId);
      if (previous) {
        const dx = wrist.x - previous.x;
        const dy = wrist.y - previous.y;
        group3d.rotation.y += (mirrorInput ? -dx : dx) * 2.8;
        group3d.rotation.x += dy * 2.8;
      }
      wristTargets.set(hand.handId, wrist);
    } else {
      wristTargets.delete(hand.handId);
    }
  }
  if (!hands.length && spatialCursor) spatialCursor.visible = false;
  sync3D();
}

function updateSpatialCursor(ndc, gesture, hit) {
  if (!spatialCursor) return;
  const point = hit?.point || planePoint(ndc, dragPlane);
  if (!point) {
    spatialCursor.visible = false;
    return;
  }
  spatialCursor.visible = true;
  spatialCursor.position.copy(point);
  if (hit?.face) spatialCursor.position.add(hit.face.normal.clone().multiplyScalar(0.08));
  const color = gesture === 'pinch' || gesture === 'two_hand_scale' ? 0xffd166 : 0x76e4d1;
  spatialCursor.userData.core.material.color.setHex(color);
  spatialCursor.userData.halo.material.color.setHex(color);
}

function releasePinch(handId) {
  pinchTargets.delete(handId);
  if (activePieceDrag?.key === handId) finishPieceDrag();
}

function reset3D() {
  if (!group3d) return;
  group3d.rotation.set(0, 0, 0);
  group3d.scale.setScalar(1);
  group3d.traverse(object => {
    if (object.isMesh && object.userData.homePosition) {
      object.position.copy(object.userData.homePosition);
      object.userData.snapTarget = null;
    }
  });
  pointTargets.clear();
  pinchTargets.clear();
  wristTargets.clear();
  activePieceDrag = null;
  scaleGesture = null;
  fitGroupToView();
  sync3D();
}

function setMirrorInput(mirror) {
  mirrorInput = mirror;
}

function animate() {
  requestAnimationFrame(animate);
  if (!renderer || !scene || !camera) return;
  if (group3d && !activePieceDrag) {
    group3d.traverse(object => {
      if (!object.isMesh || !object.userData.snapTarget) return;
      object.position.lerp(object.userData.snapTarget, 0.16);
      if (object.position.distanceTo(object.userData.snapTarget) < 0.012) {
        object.position.copy(object.userData.snapTarget);
        object.userData.snapTarget = null;
      }
    });
  }
  renderer.render(scene, camera);
}
