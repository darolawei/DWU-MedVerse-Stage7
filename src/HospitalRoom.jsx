import React, {useEffect, useMemo, useRef} from 'react';
import {useFrame, useThree} from '@react-three/fiber';
import {OrbitControls, useGLTF} from '@react-three/drei';
import {CanvasTexture, CatmullRomCurve3, Color, Float32BufferAttribute, Line, LineBasicMaterial, BufferGeometry, PlaneGeometry, Raycaster, SRGBColorSpace, Vector3} from 'three';

import {assetUrl} from './deployment.js';

const actorAsset = assetUrl('models/clinical-figure.glb');
const eyeLevel = 1.13;
const bedCenter = [0.22, 0.81, -1.42];
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const complexion = {fever: '#b77c5f', resp: '#d5a28a', maternal: '#94634f'};
const choices = ['briefing', 'patient', 'monitor'];
const stethoscope = new CatmullRomCurve3([
  new Vector3(-0.084, 1.24, 0.132), new Vector3(-0.102, 1.40, 0.105),
  new Vector3(-0.056, 1.49, 0.032), new Vector3(0.064, 1.48, 0.04),
  new Vector3(0.093, 1.39, 0.126), new Vector3(0.072, 1.24, 0.139),
]);

function Box({position, size, color, roughness = 0.72, rotation, castShadow = false, receiveShadow = false}) {
  return <mesh position={position} rotation={rotation} castShadow={castShadow} receiveShadow={receiveShadow}>
    <boxGeometry args={size}/><meshStandardMaterial color={color} roughness={roughness}/>
  </mesh>;
}

function WardScreen({title, subtitle, position, size, monitor = false}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 256;
    const paint = canvas.getContext('2d');
    paint.fillStyle = monitor ? '#102732' : '#24414b';
    paint.fillRect(0, 0, 640, 256);
    paint.textAlign = monitor ? 'left' : 'center';
    paint.fillStyle = monitor ? '#94f5c1' : '#ffffff';
    paint.font = '700 48px sans-serif';
    const x = monitor ? 40 : 320;
    paint.fillText(title, x, monitor ? 81 : 120, 560);
    paint.font = '400 37px sans-serif';
    paint.fillStyle = '#b7dce1';
    paint.fillText(subtitle, x, monitor ? 151 : 183, 560);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return map;
  }, [monitor, title, subtitle]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <mesh position={position}>
    <planeGeometry args={size}/><meshBasicMaterial map={texture} toneMapped={false}/>
  </mesh>;
}

function bodyGeometry(scene, doctor, caseId) {
  let skin;
  scene.traverse(object => { if (!skin && object.isMesh) skin = object; });
  const geometry = skin.geometry.clone();
  const original = skin.geometry.getAttribute('position');
  const positions = new Float32Array(original.count * 3);
  for (let i = 0; i < original.count; i++) {
    positions.set([original.getX(i), original.getY(i), original.getZ(i)], i * 3);
  }
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.applyMatrix4(skin.matrixWorld);
  geometry.computeBoundingBox();
  const {min, max} = geometry.boundingBox;
  const height = max.y - min.y;
  const palette = {
    skin: new Color(doctor ? '#986b50' : complexion[caseId] || complexion.resp),
    hair: new Color(doctor ? '#27252a' : '#443229'),
    scrubs: new Color(doctor ? '#244d61' : '#a1bec9'),
    trim: new Color(doctor ? '#488a8c' : '#d3dfe5'),
    trousers: new Color(doctor ? '#203541' : '#a1bec9'),
    shoes: new Color(doctor ? '#263340' : '#7795a0'),
  };
  const color = new Color();
  const colors = new Float32Array(original.count * 3);
  for (let i = 0; i < original.count; i++) {
    const side = Math.abs(positions[i * 3]);
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    const level = (y - min.y) / height;
    const bareArm = side > 0.225 && level < 0.735 && level > 0.39;
    const neck = level > 0.857 || (z > 0 && level > 0.827 && side < 0.055);
    const hair = level > 0.982 || (level > 0.929 && z < -0.045);
    let fabric = 'scrubs';
    if (level < 0.057) fabric = 'shoes';
    else if (bareArm || neck) fabric = hair ? 'hair' : 'skin';
    else if (level < 0.465) fabric = 'trousers';
    else if ((side > 0.218 && Math.abs(level - 0.735) < 0.009) ||
      (side < 0.058 && z > 0 && Math.abs(level - 0.823) < 0.008)) fabric = 'trim';
    color.copy(palette[fabric]);
    color.multiplyScalar(0.97 + 0.035 * Math.sin(23 * y + 16 * z) +
      0.02 * Math.cos(70 * side + 64 * y));
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

function ClinicalFigure({doctor = false, caseId, selected, speaking, onAction}) {
  const {scene} = useGLTF(actorAsset);
  const figure = useRef(null);
  const staticMotion = useMemo(reducedMotion, []);
  const geometry = useMemo(() => {
    scene.updateMatrixWorld(true);
    return bodyGeometry(scene, doctor, doctor ? '' : caseId);
  }, [scene, doctor, caseId]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({clock}, delta) => {
    if (!figure.current || staticMotion) return;
    const time = clock.elapsedTime;
    const mix = 1 - Math.exp(-4 * delta);
    if (doctor) {
      const lean = (selected || speaking ? 0.047 : 0.013) + Math.sin(time * (speaking ? 5 : 1.3)) * 0.01;
      figure.current.rotation.x += (lean - figure.current.rotation.x) * mix;
      figure.current.rotation.y = 0.95 + Math.sin(time * 0.48) * 0.045;
    } else {
      figure.current.scale.z = 1 + Math.sin(time * (speaking ? 4 : 2)) * 0.018;
    }
  });

  if (!doctor) {
    return <group name="Patient" userData={{station: 'patient'}} position={[0.22, 1.095, -0.47]}
      rotation={[-Math.PI / 2, 0, 0]} onClick={event => { event.stopPropagation(); onAction('patient'); }}>
      <mesh ref={figure} geometry={geometry} castShadow>
        <meshStandardMaterial vertexColors roughness={0.83}/>
      </mesh>
    </group>;
  }

  return <group name="Clinician" userData={{station: 'briefing'}} position={[-0.77, 0, -1.78]}
    onClick={event => { event.stopPropagation(); onAction('briefing'); }}>
    <group ref={figure} rotation={[0.025, 0.95, 0]}>
      <mesh geometry={geometry} castShadow>
        <meshStandardMaterial vertexColors roughness={0.82}/>
      </mesh>
      <Box position={[-0.082, 1.33, 0.123]} size={[0.066, 0.045, 0.008]} color="#deebe8"/>
      <Box position={[-0.084, 1.33, 0.128]} size={[0.037, 0.008, 0.004]} color="#328869"/>
      <mesh><tubeGeometry args={[stethoscope, 28, 0.009, 7, false]}/>
        <meshStandardMaterial color="#14262d" roughness={0.63}/>
      </mesh>
      <mesh position={[0.072, 1.24, 0.142]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.027, 0.027, 0.01, 20]}/>
        <meshStandardMaterial color="#94a4aa" metalness={0.65}/>
      </mesh>
      <group position={[0.278, 0.92, 0.075]} rotation={[0.12, 0.15, -0.18]}>
        <Box position={[0, 0, 0]} size={[0.15, 0.21, 0.019]} color="#172a35"/>
        <Box position={[0, 0, 0.011]} size={[0.123, 0.178, 0.005]} color="#99bdc9"/>
      </group>
    </group>
  </group>;
}

function Bed({onAction}) {
  const staticMotion = useMemo(reducedMotion, []);
  const cloth = useMemo(() => {
    const geometry = new PlaneGeometry(0.94, 1.49, 40, 48);
    geometry.rotateX(-Math.PI / 2);
    const positions = geometry.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      const edge = Math.pow(Math.abs(x) / 0.47, 6);
      const torso = Math.exp(-Math.pow((z + 0.27) / 0.31, 2)) * 0.092;
      const legs = 0.034 + 0.019 * Math.cos((Math.abs(x) - 0.12) * 17);
      const hands = 0.054 * Math.exp(-Math.pow((Math.abs(x) - 0.28) / 0.13, 2) - Math.pow((z - 0.02) / 0.35, 2));
      const toes = 0.101 * Math.exp(-Math.pow((z - 0.54) / 0.21, 2) - Math.pow(x / 0.33, 2));
      const wrinkle = Math.sin(60 * x + 24 * z) * Math.sin(14 * z) * 0.012;
      positions.setY(i, torso + legs + hands + toes - edge * 0.095 + wrinkle);
    }
    geometry.computeVertexNormals();
    return geometry;
  }, []);

  useEffect(() => () => cloth.dispose(), [cloth]);
  const blanket = useRef(null);
  useFrame(({clock}) => {
    if (blanket.current && !staticMotion) blanket.current.position.y = 1.102 + 0.007 * Math.sin(clock.elapsedTime * 2);
  });

  return <>
    <Box position={bedCenter} size={[1.03, 0.14, 2.15]} color="#536d76" castShadow/>
    <Box position={[0.22, 0.90, -1.43]} size={[0.91, 0.14, 1.98]} color="#e4ebe8" castShadow receiveShadow/>
    <Box position={[0.22, 1.01, -2.13]} size={[0.61, 0.085, 0.37]} color="#f2f4eb" castShadow receiveShadow/>
    <Box position={[0.22, 0.97, -2.50]} size={[1.01, 0.51, 0.087]} color="#557482"/>
    <Box position={[0.22, 0.91, -0.36]} size={[0.99, 0.44, 0.085]} color="#54717d"/>
    <Box position={[0.22, 0.32, -1.45]} size={[0.67, 0.2, 1.37]} color="#8fa0a4"/>
    {[-0.16, 0.6].flatMap(x => [-2.17, -0.72].map(z => (
      <group key={x + ',' + z}>
        <Box position={[x, 0.40, z]} size={[0.09, 0.63, 0.11]} color="#677a82"/>
        <mesh position={[x, 0.095, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.093, 0.093, 0.065, 20]}/><meshStandardMaterial color="#262e33"/>
        </mesh>
      </group>
    )))}
    <group ref={blanket} position={[0.22, 1.102, -1.13]} userData={{station: 'patient'}}
      onClick={event => { event.stopPropagation(); onAction('patient'); }}>
      <mesh geometry={cloth} castShadow receiveShadow>
        <meshStandardMaterial color="#9cbab6" roughness={0.98} side={2}/>
      </mesh>
    </group>
  </>;
}

function Monitor({vitals, revealed, onAction}) {
  const wave = useRef(null);
  const staticMotion = useMemo(reducedMotion, []);
  useFrame(({clock}) => {
    if (wave.current && !staticMotion) wave.current.position.x = -0.14 + (clock.elapsedTime * 0.11 % 0.27);
  });
  return <group position={[1.04, 1.52, -2.01]} rotation={[0, -0.24, 0]} name="Vital signs monitor"
    userData={{station: 'monitor'}} onClick={event => { event.stopPropagation(); onAction('monitor'); }}>
    <Box position={[0, 0, 0]} size={[0.52, 0.35, 0.11]} color="#323f46"/>
    <Box position={[0, -0.31, 0]} size={[0.058, 0.4, 0.072]} color="#68777e"/>
    <Box position={[0, -0.49, 0]} size={[0.48, 0.05, 0.31]} color="#5e737b"/>
    <WardScreen position={[0, 0.012, 0.066]} size={[0.464, 0.277]} monitor
      title={revealed ? 'HR ' + vitals.HR : 'PATIENT MONITOR'}
      subtitle={revealed ? 'SpO2 ' + vitals.SpO2 + '%' : 'Select to review'}/>
    <Box position={[0, -0.084, 0.067]} size={[0.345, 0.007, 0.006]} color="#537c6c"/>
    <mesh ref={wave} position={[-0.14, -0.084, 0.073]}>
      <planeGeometry args={[0.018, 0.025]}/><meshBasicMaterial color="#8cf8b0"/>
    </mesh>
  </group>;
}

function Room({caseData, station, revealed, onAction, immersive, speaker}) {
  const {gl, scene} = useThree();
  const hotspots = useRef(null);

  useEffect(() => {
    if (!immersive) return;
    const raycaster = new Raycaster(undefined, undefined, 0, 5);
    const release = [];
    for (let index = 0; index < 2; index++) {
      const controller = gl.xr.getController(index);
      const ray = new Line(
        new BufferGeometry().setFromPoints([new Vector3(), new Vector3(0, 0, -5)]),
        new LineBasicMaterial({color: '#9de9e0'}),
      );
      function select() {
        if (!controller.visible || !hotspots.current) return;
        controller.updateWorldMatrix(true, false);
        raycaster.setFromXRController(controller);
        const hit = raycaster.intersectObject(hotspots.current, true)[0];
        for (let object = hit?.object; object; object = object.parent) {
          if (choices.includes(object.userData.station)) {
            onAction(object.userData.station);
            return;
          }
        }
      }
      scene.add(controller);
      controller.add(ray);
      controller.addEventListener('select', select);
      release.push(() => {
        controller.removeEventListener('select', select);
        controller.remove(ray);
        scene.remove(controller);
        ray.geometry.dispose();
        ray.material.dispose();
      });
    }
    return () => release.forEach(cleanup => cleanup());
  }, [gl, scene, immersive, onAction]);

  return <>
    <color attach="background" args={['#272f3b']}/>
    <hemisphereLight intensity={1.75} color="#e4f1ff" groundColor="#87766b"/>
    <directionalLight position={[-2, 5, 2]} intensity={2.15} castShadow shadow-mapSize={[1024, 1024]}/>
    <directionalLight position={[3, 2, -2]} intensity={0.65} color="#c6e5f5"/>
    <Box position={[0, -0.035, -1.5]} size={[4.8, 0.07, 5.3]} color="#9aadb4" receiveShadow/>
    <Box position={[0, 1.43, -3.1]} size={[4.8, 2.86, 0.1]} color="#c3cdc9"/>
    <Box position={[-2.24, 1.43, -2.06]} size={[0.11, 2.86, 2.2]} color="#a7bcbb"/>
    <Box position={[0, 0.25, -3.033]} size={[4.77, 0.5, 0.029]} color="#9faeaa"/>
    <Box position={[0, 1.22, -3.02]} size={[4.72, 0.17, 0.067]} color="#547f87"/>
    <Box position={[-1.41, 0.44, -2.61]} size={[0.73, 0.85, 0.6]} color="#849d9b" castShadow/>
    <Box position={[-1.41, 0.88, -2.61]} size={[0.79, 0.065, 0.68]} color="#e4e9df"/>
    {[-0.18, 0.09, 0.36].map(y => (
      <Box key={y} position={[-1.41, 0.44 + y, -2.295]} size={[0.24, 0.036, 0.037]} color="#5c777b"/>
    ))}
    <Box position={[0.08, 2.1, -3.032]} size={[1.44, 0.45, 0.055]} color="#24414b"/>
    <WardScreen position={[0.08, 2.1, -2.995]} size={[1.39, 0.42]} title="BED 07 / CASE REVIEW"
      subtitle={station === 'briefing' ? 'Clinician briefing' : station === 'patient' ? 'Patient history' : station === 'monitor' ? 'Vital signs reviewed' : 'Choose a bedside station'}/>
    <Box position={[1.52, 0.37, -2.11]} size={[0.48, 0.095, 0.44]} color="#3e565f"/>
    <mesh position={[1.52, 1.12, -2.11]}>
      <cylinderGeometry args={[0.016, 0.016, 1.47, 12]}/><meshStandardMaterial color="#b2c5c9" metalness={0.65}/>
    </mesh>
    <Box position={[1.51, 1.89, -2.11]} size={[0.31, 0.035, 0.04]} color="#aebdc3"/>
    <Box position={[1.62, 1.72, -2.11]} size={[0.113, 0.235, 0.046]} color="#a8d8d7" roughness={0.25}/>
    <group ref={hotspots}>
      <Bed onAction={onAction}/>
      <ClinicalFigure doctor caseId={caseData.id} selected={station === 'briefing'}
        speaking={speaker === 'doctor'} onAction={onAction}/>
      <ClinicalFigure caseId={caseData.id} speaking={speaker === 'patient'} onAction={onAction}/>
      <Monitor vitals={caseData.vitals} revealed={revealed} onAction={onAction}/>
    </group>
    <OrbitControls enabled={!immersive} target={[0.27, eyeLevel, -1.43]} minDistance={2.1}
      maxDistance={6} minAzimuthAngle={-0.72} maxAzimuthAngle={1.55} maxPolarAngle={1.49}/>
  </>;
}

export default Room;
