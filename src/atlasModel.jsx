import React, {useEffect, useMemo, useState, Suspense} from 'react';
import {Bounds, Html, useGLTF} from '@react-three/drei';
import {Box3, DoubleSide, Plane, Vector3} from 'three';
import AtlasLabels from './AtlasLabels.jsx';
import ModelBoundary from './ModelBoundary.jsx';

function AtlasMesh({
  url, enabled, opacity, selected, setSelected, isolate, labelMode, query,
  onStructures, cut, axis, offset, reverse, explode, removed,
}) {
  const {scene} = useGLTF(url);
  const [labelPoints, setLabelPoints] = useState([]);
  const [hovered, setHovered] = useState(null);

  const model = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse(object => {
      if (!object.isMesh) return;
      object.material = Array.isArray(object.material)
        ? object.material.map(material => material.clone())
        : object.material.clone();
      object.geometry.computeBoundingBox();
      object.userData.base = object.position.clone();
      object.userData.direction = object.geometry.boundingBox.getCenter(new Vector3())
        .multiply(object.scale).applyQuaternion(object.quaternion).add(object.position);
      object.userData.label ||= object.name || object.uuid;
      let parent = object;
      while (parent && !parent.userData.system) parent = parent.parent;
      object.userData.system = parent?.userData.system || 'Unclassified';
      const raycast = object.raycast;
      object.raycast = (raycaster, hits) => {
        if (object.visible) raycast.call(object, raycaster, hits);
      };
    });
    return clone;
  }, [scene]);

  const outline = useMemo(() => {
    const {min, max} = new Box3().setFromObject(model);
    return [min.x, max.x].flatMap(x => [min.y, max.y].flatMap(y => (
      [min.z, max.z].map(z => new Vector3(x, y, z))
    )));
  }, [model]);

  useEffect(() => {
    const structures = new Map();
    model.traverse(object => {
      if (!object.isMesh) return;
      const {label: name, system, sourceId} = object.userData;
      structures.set(name, {name, system, sourceId: typeof sourceId === 'string' ? sourceId : null});
    });
    onStructures([...structures.values()].sort((a, b) => a.name.localeCompare(b.name)));
    return () => model.traverse(object => {
      if (!object.isMesh) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(material => material.dispose());
    });
  }, [model, onStructures]);

  useEffect(() => {
    const search = query.trim().toLowerCase();
    const normal = new Vector3().setComponent(axis, reverse ? -1 : 1);
    const clippingPlanes = cut ? [new Plane(normal, reverse ? offset : -offset)] : [];
    const labelTargets = new Map();

    model.traverse(object => {
      if (!object.isMesh) return;
      const {label, system, base, direction} = object.userData;
      object.position.copy(base).addScaledVector(direction, explode);
      object.visible = !removed.includes(label) &&
        (system === 'Unclassified' || enabled.includes(system)) &&
        (!isolate || !selected || label === selected) &&
        (!search || label.toLowerCase().includes(search));
      if (object.visible && (labelMode === 'all' || (labelMode === 'focus' && label === selected))) {
        labelTargets.set(label, object);
      }
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        material.clippingPlanes = clippingPlanes;
        material.clipShadows = true;
        material.side = DoubleSide;
        material.needsUpdate = true;
        material.transparent = opacity < 1;
        material.opacity = opacity;
        material.depthWrite = opacity === 1;
        material.emissive?.set(label === selected ? '#335500' : '#000000');
      }
    });

    model.updateMatrixWorld(true);
    setLabelPoints([...labelTargets].map(([name, target]) => ({
      name,
      position: new Box3().setFromObject(target).getCenter(new Vector3()),
    })));
  }, [model, enabled, opacity, selected, isolate, labelMode, query, cut, axis, offset, reverse, explode, removed]);

  const focusedLabel = hovered?.object.visible ? hovered : labelPoints[0];

  return <>
    <primitive object={model}
      onClick={event => {
        event.stopPropagation();
        setSelected(event.object.userData.label);
      }}
      onPointerOver={event => {
        if (labelMode !== 'focus') return;
        event.stopPropagation();
        setHovered({name: event.object.userData.label, position: event.point.clone(), object: event.object});
      }}
      onPointerOut={() => setHovered(null)}
    />
    {labelMode === 'focus' && focusedLabel && (
      <AtlasLabels points={[focusedLabel]} outline={outline} selected={selected} onSelect={setSelected} single/>
    )}
    {labelMode === 'all' && (
      <AtlasLabels points={labelPoints} outline={outline} selected={selected} onSelect={setSelected}/>
    )}
  </>;
}

export default function AtlasModel({url, reset, ...options}) {
  useEffect(() => () => {
    if (url.startsWith('blob:')) useGLTF.clear(url);
  }, [url]);

  return (
    <ModelBoundary key={url}>
      <Suspense fallback={<Html center>Loading anatomy...</Html>}>
        <Bounds fit clip observe margin={1.3} key={reset}>
          <AtlasMesh url={url} {...options}/>
        </Bounds>
      </Suspense>
    </ModelBoundary>
  );
}
