import React, {Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Html, OrbitControls, useGLTF} from '@react-three/drei';
import {
  BufferGeometry, CanvasTexture, Line, LineBasicMaterial, Plane, Raycaster,
  SRGBColorSpace, Vector3,
} from 'three';
import {XRControllerModelFactory} from 'three/addons/webxr/XRControllerModelFactory.js';
import {XRHandModelFactory} from 'three/addons/webxr/XRHandModelFactory.js';
import Tutor from './tutor.jsx';
import ModelBoundary from './ModelBoundary.jsx';
import useImmersiveVR from './useImmersiveVR.js';
import {organCatalog} from './organModels.jsx';
import InspectableOrgan, {heartFunctions} from './InspectableOrgan.jsx';
import {organSimulations} from './organSimulations.js';

const organHome = new Vector3(0, 1.25, -1.2);
const organCut = new Plane(new Vector3(1, 0, 0), 0);
const rayLength = 3;
const organKeys = Object.keys(organCatalog);

function MenuButton({action, label, height, offset = 0, active = false}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = active ? '#144f44' : '#122c48';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = active ? '#a6f4cf' : '#91b4da';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 52px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, canvas.width / 2, canvas.height / 2, canvas.width - 30);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return map;
  }, [label, active]);

  useEffect(() => () => texture.dispose(), [texture]);

  return <mesh name={label} position={[offset, height, 0]} userData={{action}} renderOrder={6}>
    <planeGeometry args={[0.55, 0.1375]}/>
    <meshBasicMaterial map={texture} toneMapped={false} depthTest={false}/>
  </mesh>;
}

function Lab({
  organId, url, cut, hidden, reset, immersive, onMenuAction, report, onModelError,
  inspect, separation, zoom, labels, picked, isolated, playing, flow, parts, onParts, onPick, guided,
}) {
  const {gl, scene} = useThree();
  const organ = useRef(null);
  const menu = useRef(null);
  const held = useRef(null);
  const inspecting = useRef(inspect);
  const clipping = useRef(cut);
  const worldCut = useMemo(() => new Plane(), []);
  const clippingPlanes = useMemo(() => cut ? [worldCut] : [], [cut, worldCut]);
  const simulation = !url && organSimulations[organId];

  useEffect(() => { inspecting.current = inspect; }, [inspect]);
  useEffect(() => { clipping.current = cut; }, [cut]);

  const release = useCallback(() => {
    if (!held.current) return;
    if (organ.current) scene.attach(organ.current);
    held.current = null;
    report('Organ released');
  }, [scene, report]);

  useEffect(() => {
    gl.xr.enabled = true;
    gl.localClippingEnabled = true;
    const controllerFactory = new XRControllerModelFactory();
    const handFactory = new XRHandModelFactory();
    const raycaster = new Raycaster(undefined, undefined, 0, rayLength);
    const cleanup = [];

    for (let index = 0; index < 2; index++) {
      const controller = gl.xr.getController(index);
      const grip = gl.xr.getControllerGrip(index);
      const hand = gl.xr.getHand(index);
      const controllerModel = controllerFactory.createControllerModel(grip);
      const handModel = handFactory.createHandModel(hand, 'mesh');
      const ray = new Line(
        new BufferGeometry().setFromPoints([new Vector3(), new Vector3(0, 0, -rayLength)]),
        new LineBasicMaterial({color: 0x88ff88}),
      );
      grip.add(controllerModel);
      hand.add(handModel);
      controller.add(ray);
      scene.add(controller, grip, hand);

      let pressedAction;
      function closestHit(menuOnly = false) {
        if (!controller.visible) return;
        controller.updateWorldMatrix(true, false);
        raycaster.setFromXRController(controller);
        menu.current?.updateWorldMatrix(true, true);
        const button = raycaster.intersectObjects(menu.current?.children || [], false)[0]?.object;
        if (button || menuOnly || !organ.current?.visible || held.current) return button;
        organ.current.updateWorldMatrix(true, true);
        return raycaster.intersectObject(organ.current, true).find(({object, point}) =>
          object.userData.labPart && object.parent.visible &&
            (!clipping.current || worldCut.distanceToPoint(point) >= 0),
        )?.object;
      }

      function selectStart() {
        pressedAction = undefined;
        const hit = closestHit();
        if (!hit) return;
        if (menu.current?.children.includes(hit)) {
          pressedAction = hit;
        } else if (inspecting.current && hit.userData.labPart) {
          onPick(hit.userData.labPart);
          report(hit.userData.labPart);
        } else if (organ.current) {
          held.current = controller;
          controller.attach(organ.current);
          report('Organ grabbed');
        }
      }

      function select() {
        if (pressedAction && closestHit(true) === pressedAction) {
          onMenuAction(pressedAction.userData.action);
        }
      }

      function selectEnd() {
        pressedAction = undefined;
        if (held.current === controller) release();
      }

      controller.addEventListener('selectstart', selectStart);
      controller.addEventListener('select', select);
      controller.addEventListener('selectend', selectEnd);
      controller.addEventListener('disconnected', selectEnd);
      cleanup.push(() => {
        selectEnd();
        controller.removeEventListener('selectstart', selectStart);
        controller.removeEventListener('select', select);
        controller.removeEventListener('selectend', selectEnd);
        controller.removeEventListener('disconnected', selectEnd);
        scene.remove(controller, grip, hand);
        controller.remove(ray);
        grip.remove(controllerModel);
        hand.remove(handModel);
        ray.geometry.dispose();
        ray.material.dispose();
      });
    }

    gl.xr.addEventListener('sessionend', release);
    return () => {
      gl.xr.removeEventListener('sessionend', release);
      cleanup.forEach(dispose => dispose());
    };
  }, [gl, scene, onMenuAction, onPick, release, report, worldCut]);

  useFrame(() => {
    if (!cut || !organ.current) return;
    organ.current.updateWorldMatrix(true, false);
    worldCut.copy(organCut).applyMatrix4(organ.current.matrixWorld);
  });

  useEffect(() => {
    if (hidden) release();
  }, [hidden, release]);

  useEffect(() => {
    if (!organ.current) return;
    release();
    organ.current.position.copy(organHome);
    organ.current.rotation.set(0, 0, 0);
  }, [reset, release]);

  return <>
    <color attach="background" args={['#263645']}/>
    <hemisphereLight intensity={1.1} color="#e6f2ff" groundColor="#62737a"/>
    <directionalLight position={[2, 4, 2]} intensity={2.1}/>
    <directionalLight position={[-2, 2, -3]} intensity={1} color="#b3d4fb"/>
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[9, 9]}/><meshStandardMaterial color="#526875" roughness={0.88}/>
    </mesh>
    <mesh position={[0, 1.7, -2.7]}>
      <boxGeometry args={[7, 3.4, 0.12]}/><meshStandardMaterial color="#314d5f" roughness={0.8}/>
    </mesh>
    <mesh position={[0, 1.5, -2.626]}>
      <boxGeometry args={[7, 0.13, 0.014]}/><meshStandardMaterial color="#7194a0"/>
    </mesh>
    <mesh position={[0, 0.85, -1.2]}>
      <boxGeometry args={[1.5, 0.12, 0.8]}/>
      <meshStandardMaterial color="#375565" metalness={0.28} roughness={0.56}/>
    </mesh>
    <mesh position={[0, 0.42, -1.2]}>
      <boxGeometry args={[0.55, 0.74, 0.54]}/><meshStandardMaterial color="#58717d"/>
    </mesh>
    <mesh position={[0, 0.94, -1.2]}>
      <cylinderGeometry args={[0.27, 0.29, 0.055, 48]}/>
      <meshStandardMaterial color="#1e3548" roughness={0.53}/>
    </mesh>
    <group ref={organ} position={organHome} visible={!hidden}>
      <ModelBoundary key={url || organId} onError={onModelError}>
        <Suspense fallback={<Html center>Loading model...</Html>}>
          <InspectableOrgan organ={organId} {...{
            url, clippingPlanes, hidden, immersive, separation, zoom, labels, picked,
            isolated, playing, flow, onParts, onPick,
          }}/>
        </Suspense>
      </ModelBoundary>
    </group>
    {immersive && (
      <group ref={menu} position={[0.65, 1.15, -1.2]}>
        <MenuButton action="clip" label={cut ? 'Clipping on' : 'Clipping off'} height={0.22} active={cut}/>
        <MenuButton action="visibility" label={hidden ? 'Show organ' : 'Hide organ'} height={0.04} active={hidden}/>
        <MenuButton action="reset" label="Reset position" height={-0.14}/>
        {!guided && <MenuButton action="next" label="Next organ" height={-0.32}/>}
        <MenuButton action="inspect" label={inspect ? 'Switch to grab' : 'Inspect parts'}
          offset={-1.30} height={0.40} active={inspect}/>
        <MenuButton action="next-part" label="Next label" offset={-1.30} height={0.22}/>
        <MenuButton action="separate" label={separation ? 'Reassemble' : 'Explode parts'}
          offset={-1.30} height={0.04} active={Boolean(separation)}/>
        <MenuButton action="zoom" label={zoom > 1 ? 'Reset zoom' : 'Zoom in'}
          offset={-1.30} height={-0.14} active={zoom > 1}/>
        {simulation && !separation && !isolated && <MenuButton action="simulation"
          label={(playing ? 'Pause ' : 'Play ') + simulation.short.toLowerCase()}
          offset={-1.30} height={-0.32} active={playing}/>}
        {parts.length > 1 && <MenuButton action="isolate" label={isolated ? 'Show all parts' : 'Isolate part'}
          height={0.40} active={isolated}/>}
      </group>
    )}
    <OrbitControls enabled={!immersive} target={[0, 1.2, -1.2]}/>
  </>;
}

export default function VR({guided = false}) {
  const [renderer, setRenderer] = useState(null);
  const [cut, setCut] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reset, setReset] = useState(0);
  const [url, setUrl] = useState('');
  const [organId, setOrganId] = useState(guided ? 'lungs' : 'heart');
  const [modelFailed, setModelFailed] = useState(false);
  const [interaction, setInteraction] = useState('');
  const [parts, setParts] = useState([]);
  const [picked, setPicked] = useState('Left ventricle');
  const [isolated, setIsolated] = useState(false);
  const [labels, setLabels] = useState(true);
  const [inspect, setInspect] = useState(false);
  const [separation, setSeparation] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [flow, setFlow] = useState(true);
  const simulation = !url && organSimulations[organId];
  const isHeart = simulation && organId === 'heart';
  const assembled = !separation && !isolated;
  const selectedPart = parts.includes(picked) ? picked : parts[0] || '';
  const liveParts = useRef([]);
  const {enter, exit, phase, status} = useImmersiveVR(renderer, 'Desktop preview', ['bounded-floor', 'hand-tracking']);

  const onParts = useCallback(names => {
    liveParts.current = names;
    setParts(names);
  }, []);

  useEffect(() => () => {
    if (!url) return;
    useGLTF.clear(url);
    URL.revokeObjectURL(url);
  }, [url]);

  const resetInspection = useCallback(() => {
    setPicked('Left ventricle');
    setIsolated(false);
    setSeparation(0);
    setZoom(1);
  }, []);

  const onMenuAction = useCallback(action => {
    if (action === 'clip') setCut(current => !current);
    if (action === 'visibility') setHidden(current => !current);
    if (action === 'inspect') {
      setInspect(current => !current);
      setLabels(true);
    }
    if (action === 'separate') setSeparation(current => current ? 0 : 1);
    if (action === 'zoom') setZoom(current => current > 1 ? 1 : 1.75);
    if (action === 'simulation') setPlaying(current => !current);
    if (action === 'isolate') setIsolated(current => !current);
    if (action === 'next-part') {
      setLabels(true);
      setPicked(current => {
        const names = liveParts.current;
        if (!names.length) return '';
        return names[(names.indexOf(current) + 1) % names.length];
      });
    }
    if (action === 'next') {
      setUrl('');
      setModelFailed(false);
      setOrganId(current => organKeys[(organKeys.indexOf(current) + 1) % organKeys.length]);
      setHidden(false);
      setReset(current => current + 1);
      resetInspection();
    }
    if (action === 'reset') {
      setReset(current => current + 1);
      setInteraction('Organ position reset');
    }
  }, [resetInspection]);

  function chooseOrgan(id) {
    setUrl('');
    setModelFailed(false);
    setOrganId(id);
    setHidden(false);
    setReset(current => current + 1);
    resetInspection();
  }

  function importOrgan(event) {
    const file = event.target.files[0];
    if (!file) return;
    setModelFailed(false);
    setUrl(URL.createObjectURL(file));
    setHidden(false);
    setReset(current => current + 1);
    resetInspection();
    event.target.value = '';
  }

  return <section style={{padding: 12}}>
    <h2>Immersive laboratory / 04</h2>
    <p role="status">{status}{phase === 'active' && interaction ? ' · ' + interaction : ''}</p>
    <p>{url ? 'Imported organ model' : organCatalog[organId].label + ' (3D reference)'}</p>
    <div className="bar">
      <label>Organ <select aria-label="Reference organ" value={organId} disabled={guided} onChange={event => chooseOrgan(event.target.value)}>
        {organKeys.map(key => <option value={key} key={key}>{organCatalog[key].label}</option>)}
      </select></label>
      <button disabled={!renderer || phase !== 'idle'} onClick={enter}>Enter VR</button>
      <button disabled={phase !== 'active'} onClick={exit}>Exit VR</button>
      <button aria-pressed={cut} onClick={() => onMenuAction('clip')}>Toggle clipping</button>
      <button aria-pressed={hidden} onClick={() => onMenuAction('visibility')}>Hide / restore organ</button>
      <button onClick={() => onMenuAction('reset')}>Reset organ</button>
      {!guided && <label>Import organ GLB <input type="file" accept=".glb" onChange={importOrgan}/></label>}
      {url && <button onClick={() => chooseOrgan(organId)}>Use reference organ</button>}
    </div>
    {modelFailed && <p role="alert">Model failed to load. Choose another GLB or return to the reference organ.</p>}
    <div className="lab-inspection">
      <div className="lab-stage">
        <Canvas camera={{position: [0.36, 1.48, 0.12], fov: 42}} onCreated={({gl}) => setRenderer(gl)}>
          <Lab {...{
            organId, url, cut, hidden, reset, onMenuAction, inspect, separation, zoom, labels,
            isolated, playing, flow, parts, onParts, guided,
          }} picked={selectedPart} onPick={setPicked} immersive={phase === 'active'}
            report={setInteraction} onModelError={() => setModelFailed(true)}/>
        </Canvas>
      </div>
      <aside className="lab-controls" aria-label="Organ inspection">
        <h3>Organ parts {parts.length > 0 && <small>({parts.length})</small>}</h3>
        <div className="bar">
          <button type="button" aria-pressed={labels} onClick={() => setLabels(current => !current)}>Atlas labels</button>
          <button type="button" aria-pressed={isolated} disabled={parts.length < 2}
            onClick={() => onMenuAction('isolate')}>{isolated ? 'Show all parts' : 'Isolate part'}</button>
        </div>
        <label className="lab-range">Exploded view <span aria-hidden="true">{Math.round(separation * 100)}%</span>
          <input type="range" aria-label="Exploded view" min="0" max="1" step="0.05" value={separation} disabled={parts.length < 2}
            aria-valuetext={Math.round(separation * 100) + '% separated'}
            onChange={event => setSeparation(event.target.valueAsNumber)}/>
        </label>
        <label className="lab-range">Zoom <span aria-hidden="true">{Math.round(zoom * 100)}%</span>
          <input type="range" aria-label="Zoom" min="0.75" max="2" step="0.05" value={zoom}
            aria-valuetext={Math.round(zoom * 100) + '%'}
            onChange={event => setZoom(event.target.valueAsNumber)}/>
        </label>
        <label>Selected part <select aria-label="Selected part" value={selectedPart} disabled={!parts.length}
          onChange={event => setPicked(event.target.value)}>
          {!parts.length && <option value="">No parts loaded</option>}
          {parts.map(name => <option key={name}>{name}</option>)}
        </select></label>
        {isHeart && selectedPart && <p className="lab-part-detail" aria-live="polite">
          {heartFunctions[selectedPart] || 'This papillary muscle anchors cords that help stabilize a heart valve during contraction.'}
        </p>}
        {simulation && <div className="lab-simulation">
          <h4>{simulation.title}</h4>
          <div className="bar">
            <button type="button" disabled={!assembled || !parts.length} onClick={() => onMenuAction('simulation')}>
              {(playing ? 'Pause ' : 'Play ') + simulation.short.toLowerCase()}
            </button>
            <button type="button" aria-pressed={flow} disabled={!assembled || !parts.length}
              onClick={() => setFlow(current => !current)}>{isHeart ? 'Blood-flow paths' : 'Show pathways'}</button>
          </div>
          {assembled ? <>
            <p>{simulation.description}</p>
            {flow && <ul className="lab-flow-legend" aria-label="Pathway legend">
              {simulation.legend.map(([color, label]) => <li key={label}>
                <span aria-hidden="true" style={{backgroundColor: color}}/>{label}
              </li>)}
            </ul>}
          </> : <p>{isHeart ? 'Reassemble the heart and show all parts to run circulation.'
            : 'Reassemble the model and show all parts to run the animation.'}</p>}
          <p><small>Illustrative pathways. <a href={simulation.source} target="_blank" rel="noreferrer">Physiology reference</a></small></p>
        </div>}
      </aside>
    </div>
    <p>Drag to orbit on desktop. In VR, aim at a panel button and squeeze and release the trigger. Switch to inspect
      mode to point at a part or use Next label. In grab mode, hold the trigger to move the organ and release to drop it.</p>
    <Tutor/>
  </section>;
}
