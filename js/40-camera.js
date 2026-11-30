// Camera presentation controls; input providers live in src/spatial/providers.
let mirrorEnabled = true, passthroughEnabled = false, skeletonEnabled = true;

function updateCameraPresentation() {
  $('space').classList.toggle('camera-backdrop', passthroughEnabled);
  $('cam').style.transform = mirrorEnabled ? 'scaleX(-1)' : 'none';
  $('btnPassthrough').classList.toggle('active', passthroughEnabled);
  $('btnMirror').classList.toggle('active', mirrorEnabled);
  $('btnSkeleton').classList.toggle('active', skeletonEnabled);
  $('skeletonCanvas').style.display = skeletonEnabled ? 'block' : 'none';
  if (typeof setMirrorInput === 'function') setMirrorInput(mirrorEnabled);
  if (window.spatialCamera) {
    const preview = $('camPreview');
    if ($('cam').srcObject) preview.srcObject = $('cam').srcObject;
    preview.style.transform = mirrorEnabled ? 'scaleX(-1)' : 'none';
  }
}

function setCameraActive(active) {
  state.camOn = active;
  $('camLed').classList.toggle('cam', active);
  $('btnCam').classList.toggle('on', active);
  $('btnCam').textContent = active ? 'Đang bật · Tắt' : 'Bật camera';
  $('cameraStatus').textContent = active
    ? (passthroughEnabled ? 'Nền camera · Camera đang bật' : 'Không gian tối · Camera đang bật')
    : 'Không gian tối · Camera tắt';
  updateCameraPresentation();
  if (!active) {
    $('camPreview').srcObject = null;
    $('skeletonCanvas').getContext('2d').clearRect(0, 0, $('skeletonCanvas').width, $('skeletonCanvas').height);
  }
}

function setCameraStatus(message) {
  $('handStat').textContent = message;
  if (!state.camOn) $('cameraStatus').textContent = message;
}

$('btnPassthrough').addEventListener('click', () => {
  passthroughEnabled = !passthroughEnabled;
  updateCameraPresentation();
  $('cameraStatus').textContent = state.camOn
    ? (passthroughEnabled ? 'Nền camera · Camera đang bật' : 'Không gian tối · Camera đang bật')
    : (passthroughEnabled ? 'Nền camera · Camera tắt' : 'Không gian tối · Camera tắt');
});
$('btnMirror').addEventListener('click', () => {
  mirrorEnabled = !mirrorEnabled;
  updateCameraPresentation();
});
$('btnSkeleton').addEventListener('click', () => {
  skeletonEnabled = !skeletonEnabled;
  updateCameraPresentation();
});
$('btnReset3d').addEventListener('click', reset3D);
updateCameraPresentation();
