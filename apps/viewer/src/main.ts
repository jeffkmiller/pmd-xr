/**
 * Viewer entry point: wires store -> scene, desktop controls, XR input and the in-world panel,
 * and the WebXR entry button. Immersive VR is entered with the "Enter VR" button
 * (Quest browser / WebXR emulator).
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { VRButton } from "three/examples/jsm/webxr/VRButton.js";
import { Store, initialState } from "@pmd-xr/core";
import { SceneView, Tooltip } from "@pmd-xr/render";
import { VRPanel, XRInput } from "@pmd-xr/xr";
import { detectMode, listSamples, loadSample, type SampleInfo } from "./data";
import { addSequenceAsPlot, mountPanel } from "./panel";
import { vrPanelContent } from "./vrPanel";

const container = document.getElementById("app")!;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;
container.appendChild(renderer.domElement);
// Hand tracking must be requested explicitly, or the headset reports no hands.
document.body.appendChild(VRButton.createButton(renderer, { optionalFeatures: ["hand-tracking"] }));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e1118);
scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x1a1d26, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(2, 4, 3);
scene.add(sun);

const floor = new THREE.GridHelper(20, 40, 0x2c3445, 0x1b2130);
scene.add(floor);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 100);
camera.position.set(0, 1.6, 0.6);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const store = new Store(initialState());
const sceneView = new SceneView();
scene.add(sceneView.workspace);
store.subscribe((state) => sceneView.sync(state));
sceneView.sync(store.state);

const vrPanel = new VRPanel();
vrPanel.object.visible = false; // shown on entering VR
scene.add(vrPanel.object);
/** Per-viewer preferences (local, not shared with other viewers). */
const prefs = { showValues: true };
const xrInput = new XRInput({ renderer, scene, store, sceneView, panel: vrPanel, showValues: () => prefs.showValues });

// Desktop: hovering the mouse over a node or arc shows its values.
const mouseTooltip = new Tooltip();
scene.add(mouseTooltip.object);
const mouse = new THREE.Vector2();
let mouseActive = false;
renderer.domElement.addEventListener("pointermove", (e) => {
  mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  mouseActive = true;
});
renderer.domElement.addEventListener("pointerleave", () => (mouseActive = false));
const mouseRaycaster = new THREE.Raycaster();
function updateMouseTooltip(): void {
  if (!prefs.showValues || !mouseActive) return mouseTooltip.hide();
  mouseRaycaster.setFromCamera(mouse, camera);
  const tolerance = 0.012 * camera.position.distanceTo(controls.target);
  const found = sceneView.pointAt(mouseRaycaster.ray, tolerance);
  if (found) mouseTooltip.show(found.text, found.point, camera.position);
  else mouseTooltip.hide();
}

/** Point the desktop camera at everything that is shown. */
function frameAll(): void {
  const box = new THREE.Box3().setFromObject(sceneView.workspace);
  if (box.isEmpty()) return;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3()).length();
  controls.target.copy(center);
  camera.position.set(center.x, center.y + size * 0.15, center.z + size * 1.1);
  controls.update();
}

let plotCounter = 0;
const newPlotId = () => `plot-${Date.now().toString(36)}-${(plotCounter++).toString(36)}`;

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (renderer.xr.isPresenting) {
    mouseTooltip.hide();
    xrInput.update(dt);
  } else {
    controls.update();
    sceneView.updateForViewer(camera.position);
    updateMouseTooltip();
  }
  renderer.render(scene, camera);
});

function mountVRPanel(samples: SampleInfo[]): void {
  let sampleIndex = 0;
  const refresh = () =>
    vrPanel.setContent(
      vrPanelContent(store.state, {
        store,
        sceneView,
        samples,
        sampleIndex,
        setSampleIndex: (i) => {
          sampleIndex = i;
          refresh();
        },
        addSample: (file) => void loadSample(file).then((seq) => addSequenceAsPlot({ store, newPlotId }, seq)),
        placeForViewer: (plotIds, mode) => xrInput.placeForViewer(plotIds, mode),
        showValues: prefs.showValues,
        setShowValues: (on) => {
          prefs.showValues = on;
          refresh();
        },
      }),
    );
  store.subscribe(refresh);
  refresh();
}

async function start(): Promise<void> {
  const { mode, detail } = await detectMode();
  mountPanel(document.getElementById("panel")!, { store, sceneView, mode, modeDetail: detail, newPlotId, onFrameAll: frameAll, prefs });
  mountVRPanel(await listSamples().catch(() => []));

  // Opening demo: the same progression in two keys, stacked for comparison.
  for (const file of ["ii_v_i_c.json", "ii_v_i_eb.json"]) {
    addSequenceAsPlot({ store, newPlotId }, await loadSample(file));
  }
  frameAll();
}

void start();
