import React, {useEffect, useMemo, useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import {Billboard, useGLTF} from '@react-three/drei';
import {
  Box3, BufferGeometry, CanvasTexture, CatmullRomCurve3, Group,
  Line as ThreeLine, LineBasicMaterial, SRGBColorSpace, Vector3,
} from 'three';
import AtlasLabels from './AtlasLabels.jsx';
import {atlasOrgans, organCatalog} from './organModels.jsx';
import {organSimulations} from './organSimulations.js';

const heartNames = {
  'left cardiac atrium': 'Left atrium',
  'right cardiac atrium': 'Right atrium',
  'heart left ventricle': 'Left ventricle',
  'heart right ventricle': 'Right ventricle',
};

export const heartFunctions = {
  'Right atrium': 'Receives oxygen-poor blood returning from the body.',
  'Tricuspid valve': 'Lets blood pass from the right atrium into the right ventricle and closes as the ventricle contracts.',
  'Right ventricle': 'Pumps blood toward the lungs.',
  'Pulmonary valve': 'Lets blood leave the right ventricle for the lungs and prevents backflow into the ventricle.',
  'Left atrium': 'Receives oxygen-rich blood returning from the lungs.',
  'Mitral valve': 'Lets blood pass from the left atrium into the left ventricle and closes as the ventricle contracts.',
  'Left ventricle': 'Pumps oxygen-rich blood into the aorta for delivery to the body.',
  'Aortic valve': 'Lets blood leave the left ventricle for the aorta and prevents backflow into the ventricle.',
  'Interventricular septum': 'Forms the wall between the right and left ventricles.',
};

function displayName(object, imported) {
  const {sourceId, label} = object.userData;
  const raw = typeof label === 'string' && label !== '-' ? label : sourceId || object.name;
  const name = raw.replace(/^VH_[MF]_/i, '').replace(/[_-]+/g, ' ').trim();
  if (!imported && heartNames[name.toLowerCase()]) return heartNames[name.toLowerCase()];
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Unnamed mesh';
}

function makeReference(scene, entry, url) {
  const frame = new Group();
  const groups = new Map();
  const bounds = new Box3();
  scene.updateMatrixWorld(true);
  scene.traverseVisible(object => {
    if (!object.isMesh || (!url && entry.ids && !entry.ids.includes(object.userData.sourceId))) return;
    const name = displayName(object, url);
    if (!groups.has(name)) {
      const group = new Group();
      const motion = new Group();
      group.add(motion);
      frame.add(group);
      groups.set(name, {name, group, motion, materials: new Map()});
    }
    const part = groups.get(name);
    function copyMaterial(original) {
      if (!part.materials.has(original)) {
        const material = original.clone();
        if (!url && entry === organCatalog.placenta && /amnion/i.test(name)) {
          material.transparent = true;
          material.depthWrite = false;
          material.opacity = 0.28;
        }
        part.materials.set(original, {material, emissive: material.emissive?.clone()});
      }
      return part.materials.get(original).material;
    }
    const mesh = object.clone(false);
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copyMaterial) : copyMaterial(mesh.material);
    mesh.userData = {...object.userData, labPart: name};
    const raycast = mesh.raycast;
    mesh.raycast = function (raycaster, intersections) {
      if (part.group.visible) raycast.call(this, raycaster, intersections);
    };
    object.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    part.motion.add(mesh);
  });
  bounds.setFromObject(frame);
  if (bounds.isEmpty()) throw new Error('The file contains no visible anatomy meshes');
  const center = bounds.getCenter(new Vector3());
  const {x, y, z} = bounds.getSize(new Vector3());
  const span = Math.max(x, y, z);
  if (span <= 0) throw new Error('The anatomy meshes have no size');
  const parts = [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
  for (const part of parts) {
    part.bounds = new Box3().setFromObject(part.group);
    part.center = part.bounds.getCenter(new Vector3());
    part.direction = part.center.clone().sub(center);
    part.direction.normalize();
    part.point = {name: part.name, position: new Vector3()};
  }
  frame.scale.setScalar(0.46 / span);
  frame.position.copy(center).multiplyScalar(-frame.scale.x);
  return {frame, parts, span};
}

const ignoreRay = () => {};

function useLabelTexture(name) {
  const map = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 146;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#112c45';
    ctx.fillRect(0, 0, 640, 146);
    ctx.strokeStyle = '#a8e6ff';
    ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, 632, 138);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const words = name.split(' ');
    const lines = [''];
    for (const word of words) {
      const current = lines.at(-1);
      const combined = current ? current + ' ' + word : word;
      if (current && ctx.measureText(combined).width > 586 && lines.length < 2) lines.push(word);
      else lines[lines.length - 1] = combined;
    }
    lines.forEach((line, i) => ctx.fillText(line, 320, 73 + (i - (lines.length - 1) / 2) * 47, 586));
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }, [name]);
  useEffect(() => () => map.dispose(), [map]);
  return map;
}

function NameBoard({name, position, width = 0.34}) {
  const map = useLabelTexture(name);
  return <Billboard position={position}>
    <mesh raycast={ignoreRay} renderOrder={5}>
      <planeGeometry args={[width, width * 0.228]}/>
      <meshBasicMaterial map={map} toneMapped={false} depthTest={false}/>
    </mesh>
  </Billboard>;
}

function PartCallout({part, frame, side, row}) {
  const line = useMemo(() => new ThreeLine(
    new BufferGeometry().setFromPoints([new Vector3(), new Vector3(), new Vector3()]),
    new LineBasicMaterial({color: '#aedff6', depthTest: false}),
  ), []);
  const start = useMemo(() => new Vector3(), []);
  const placement = useMemo(() => [side * 0.36, row, 0.18], [side, row]);
  useEffect(() => () => {
    line.geometry.dispose();
    line.material.dispose();
  }, [line]);
  useFrame(() => {
    const points = line.geometry.attributes.position;
    start.copy(part.center).add(part.group.position).multiplyScalar(frame.scale.x).add(frame.position);
    points.setXYZ(0, start.x, start.y, start.z);
    points.setXYZ(1, side * 0.24, row, 0.18);
    points.setXYZ(2, side * 0.27, row, 0.18);
    points.needsUpdate = true;
  });
  return <group>
    <primitive object={line} frustumCulled={false} renderOrder={4} raycast={ignoreRay}/>
    <NameBoard name={part.name} position={placement} width={0.18}/>
  </group>;
}

const circulation = [
  {color: '#609fff', stops: ['Body', 'Right atrium', 'Tricuspid valve', 'Right ventricle', 'Pulmonary valve', 'Lungs']},
  {color: '#ff6575', stops: ['Lungs', 'Left atrium', 'Mitral valve', 'Left ventricle', 'Aortic valve', 'Body']},
];

function FlowTrack({curve, elapsed, color, mode, delay = 0, duration = 3.4, count = 7, tube = true}) {
  const particles = useRef([]);
  const point = useMemo(() => new Vector3(), []);
  const cycle = useRef(null);
  const breathing = mode === 'breath';
  useFrame(() => {
    const time = elapsed.current;
    const phase = (time / 4.8) % 1;
    const inhaling = phase < 0.5;
    const reverseColor = inhaling ? '#70f3d9' : '#ffce69';
    const breath = (1 - Math.cos(phase * Math.PI * 2)) / 2;
    if (breathing && cycle.current) cycle.current.color.set(reverseColor);
    for (let i = 0; i < count; i++) {
      const particle = particles.current[i];
      if (!particle) continue;
      const spacing = mode === 'pulse' ? 0.036 : 1 / count;
      const progress = breathing ? breath * (1 - i * 0.085)
        : (time / duration + 1 + delay + i * spacing) % 1;
      curve.getPointAt(progress, point);
      particle.position.copy(point);
      if (breathing) particle.material.color.set(reverseColor);
    }
  });
  return <group>
    {tube && <mesh raycast={ignoreRay} renderOrder={2}>
      <tubeGeometry args={[curve, 70, 0.003, 6, false]}/>
      <meshBasicMaterial ref={cycle} color={color || '#70f3d9'} transparent opacity={0.7}
        depthTest={false} depthWrite={false}/>
    </mesh>}
    {Array.from({length: count}, (_, i) => <mesh key={i}
      ref={mesh => { particles.current[i] = mesh; }} raycast={ignoreRay} renderOrder={3}>
      <sphereGeometry args={[mode === 'pulse' ? 0.008 : 0.0065, 8, 6]}/>
      <meshBasicMaterial color={color || '#70f3d9'} depthTest={false} depthWrite={false}/>
    </mesh>)}
  </group>;
}

function HeartCirculation({reference, elapsed}) {
  const landmarks = useMemo(() => {
    const {frame, parts} = reference;
    const pulmonarySide = parts.find(part => part.name === 'Right ventricle')?.center.x >
      parts.find(part => part.name === 'Left ventricle')?.center.x ? 1 : -1;
    const stops = new Map(parts.map(part => [
      part.name, part.center.clone().multiplyScalar(frame.scale.x).add(frame.position),
    ]));
    stops.set('Lungs', new Vector3(pulmonarySide * 0.42, 0.20, -0.04));
    stops.set('Body', new Vector3(-pulmonarySide * 0.45, -0.24, 0.05));
    return stops;
  }, [reference]);
  const paths = useMemo(() => circulation.map(({color, stops}, pathIndex) => {
    const points = stops.map(name => landmarks.get(name));
    // Separate the return legs at the two endpoints and carry the left-heart route over the top.
    points.splice(1, 0, points[0].clone().lerp(points[1], 0.43).add(new Vector3(0, pathIndex ? 0.09 : -0.055, 0.03)));
    points.splice(-1, 0, points.at(-2).clone().lerp(points.at(-1), 0.53).add(new Vector3(0, pathIndex ? 0.13 : -0.045, -0.025)));
    const curve = new CatmullRomCurve3(points);
    return {color, curve};
  }), [landmarks]);

  return <>
    {paths.map(({color, curve}, index) => <FlowTrack key={color} {...{color, curve, elapsed}}
      count={9} duration={2.4} delay={index * 0.5}/>)}
    {['Lungs', 'Body'].map(name => <NameBoard key={name} name={name} width={0.13}
      position={landmarks.get(name).clone().add(new Vector3(0, 0.036, 0))}/>)}
  </>;
}

function OrganProcess({reference, simulation, elapsed, immersive}) {
  const {landmarks, routes} = useMemo(() => {
    const positions = new Map(reference.parts.map(part => [
      part.name, part.center.clone().multiplyScalar(reference.frame.scale.x).add(reference.frame.position),
    ]));
    function locate(stop) {
      if (typeof stop === 'string') return positions.get(stop);
      if (typeof stop[0] === 'number') return new Vector3(...stop);
      const [name, x, y, z] = stop;
      return positions.get(name)?.clone().add(new Vector3(x, y, z));
    }
    const markers = [];
    for (const [name, stop] of Object.entries(simulation.landmarks)) {
      const point = locate(stop);
      if (!point) continue;
      positions.set(name, point);
      markers.push([name, point.clone().add(new Vector3(0, 0.032, 0))]);
    }
    const tracks = simulation.routes.map(({stops, ...style}) => {
      const points = stops.map(locate);
      return points.every(Boolean) ? {...style, curve: new CatmullRomCurve3(points)} : null;
    }).filter(Boolean);
    return {landmarks: markers, routes: tracks};
  }, [reference, simulation]);

  return <>
    {routes.map((route, index) => <FlowTrack key={index} {...route} elapsed={elapsed}/>)}
    {landmarks.map(([name, position]) => <NameBoard key={name} name={name} position={position} width={0.15}/>)}
    {immersive && <NameBoard name={simulation.title} position={[0, 0.39, 0]} width={0.33}/>}
  </>;
}

export default function InspectableOrgan({
  organ, url, clippingPlanes, separation, zoom, picked, isolated, labels, immersive,
  hidden, playing, flow, onParts, onPick, playbackRate = 1,
}) {
  const entry = organCatalog[organ];
  const {scene} = useGLTF(url || entry.url || atlasOrgans);
  const reference = useMemo(() => makeReference(scene, entry, url), [scene, entry, url]);
  const {frame, parts, span} = reference;
  const root = useRef(null);
  const pulse = useRef(null);
  const elapsed = useRef(0);
  const outline = useMemo(() => Array.from({length: 8}, () => new Vector3()), []);
  const bounds = useMemo(() => new Box3(), []);
  const shifted = useMemo(() => new Box3(), []);
  const visible = useMemo(() => isolated ? parts.filter(part => part.name === picked) : parts, [isolated, parts, picked]);
  const selected = visible.find(part => part.name === picked);
  const points = useMemo(() => visible.map(part => part.point), [visible]);
  const simulation = !url && organSimulations[organ];
  const active = simulation && !separation && !isolated;
  const movingParts = useMemo(() => {
    if (organ === 'lungs') return parts.filter(part => /^(Left|Right) lung$/.test(part.name));
    if (organ === 'aorta') return parts.filter(part => part.name === 'Heart');
    return [];
  }, [organ, parts]);

  useEffect(() => {
    onParts(parts.map(part => part.name));
    return () => onParts([]);
  }, [parts, onParts]);
  useEffect(() => () => {
    for (const {materials} of parts) for (const {material} of materials.values()) material.dispose();
  }, [parts]);
  useEffect(() => {
    for (const part of parts) {
      part.group.position.copy(part.direction).multiplyScalar(span * 0.45 * separation);
      part.group.visible = visible.includes(part);
      for (const {material, emissive} of part.materials.values()) {
        material.clippingPlanes = clippingPlanes;
        material.needsUpdate = true;
        if (emissive) {
          material.emissive.copy(emissive);
          if (selected === part) material.emissive.lerp({r: 0.6, g: 0.24, b: 0.04}, 0.38);
        }
      }
    }
  }, [parts, span, separation, visible, clippingPlanes, selected]);

  useFrame((_, delta) => {
    if (!root.current || hidden) return;
    if (active && playing) elapsed.current += Math.min(delta, 0.1) * playbackRate;
    const phase = (elapsed.current * 1.2) % 1;
    const contraction = active ? 0.065 * Math.pow(Math.max(0, Math.sin(phase * Math.PI * 2)), 3) : 0;
    const beatScale = organ === 'heart' ? contraction : 0;
    pulse.current.scale.set(1 - beatScale, 1 - beatScale * 0.65, 1 - beatScale);
    for (const {center, motion} of movingParts) {
      const breath = active ? (1 - Math.cos(elapsed.current * Math.PI * 2 / 4.8)) / 2 : 0;
      if (organ === 'lungs') motion.scale.set(1 + breath * 0.10, 1 + breath * 0.07, 1 + breath * 0.10);
      else motion.scale.set(1 - contraction, 1 - contraction * 0.65, 1 - contraction);
      motion.position.copy(center).multiply(motion.scale).negate().add(center);
    }
    if (immersive || !labels) return;
    frame.updateWorldMatrix(true, false);
    bounds.makeEmpty();
    for (const part of visible) {
      part.point.position.copy(part.center).add(part.group.position).applyMatrix4(frame.matrixWorld);
      bounds.union(shifted.copy(part.bounds).translate(part.group.position));
    }
    for (let i = 0; i < 8; i++) outline[i].set(
      i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z,
    ).applyMatrix4(frame.matrixWorld);
  });

  return <group ref={root} scale={zoom}>
    <group ref={pulse}>
      <primitive object={frame} onClick={event => {
        if (clippingPlanes.some(plane => plane.distanceToPoint(event.point) < 0)) return;
        event.stopPropagation();
        if (event.object.userData.labPart) onPick(event.object.userData.labPart);
      }}/>
      {active && flow && (organ === 'heart' ? <HeartCirculation reference={reference} elapsed={elapsed}/>
        : <OrganProcess reference={reference} simulation={simulation} elapsed={elapsed} immersive={immersive}/>)}
      {!hidden && labels && immersive && selected && <PartCallout part={selected} frame={frame}
        side={selected.center.x * frame.scale.x + frame.position.x < 0 ? -1 : 1} row={0.26}/>}
    </group>
    {!hidden && labels && !immersive && <AtlasLabels points={points} outline={outline}
      selected={picked} onSelect={onPick}/>}
  </group>;
}
