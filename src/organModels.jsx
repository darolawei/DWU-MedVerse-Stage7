import React, {useEffect, useMemo} from 'react';
import {useGLTF} from '@react-three/drei';
import {Box3, Group, Vector3} from 'three';
import {assetUrl} from './deployment.js';

export const atlasOrgans = assetUrl('models/lab-organs.glb');
const defaultSize = 2.05;

export const organCatalog = {
  heart: {label: 'Heart', url: assetUrl('models/heart-parts.glb')},
  lungs: {label: 'Lungs and airways', ids: ['lung-left', 'lung-right', 'bronchi', 'trachea']},
  brain: {label: 'Brain', ids: ['brain', 'cerebellum', 'brainstem']},
  liver: {label: 'Liver', url: assetUrl('models/liver-parts.glb')},
  kidney: {label: 'Left kidney', url: assetUrl('models/kidney.glb')},
  pancreas: {label: 'Pancreas', url: assetUrl('models/pancreas-parts.glb')},
  spleen: {label: 'Spleen', url: assetUrl('models/spleen-parts.glb')},
  thymus: {label: 'Thymus', url: assetUrl('models/thymus-parts.glb')},
  aorta: {label: 'Aorta and heart', ids: ['aorta', 'heart']},
  placenta: {label: 'Full-term placenta', url: assetUrl('models/placenta.glb')},
};

export default function OrganModel({organ, url, maxSize = defaultSize, highlight = 0, clippingPlanes}) {
  const entry = organCatalog[organ];
  const {scene} = useGLTF(url || entry?.url || atlasOrgans);
  const {model, materials} = useMemo(() => {
    let group;
    if (url || entry?.url) {
      group = scene.clone(true);
    } else {
      group = new Group();
      scene.updateMatrixWorld(true);
      scene.traverse(object => {
        if (!object.isMesh || !entry.ids.includes(object.userData.sourceId)) return;
        const copy = object.clone(false);
        object.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
        group.add(copy);
      });
      if (!group.children.length) throw new Error('No matching organ mesh');
    }

    const box = new Box3().setFromObject(group);
    if (box.isEmpty()) throw new Error('The file contains no visible model');
    const transform = new Group();
    const span = box.getSize(new Vector3());
    const scale = maxSize / Math.max(span.x, span.y, span.z);
    transform.add(group);
    transform.scale.setScalar(scale);
    transform.position.copy(box.getCenter(new Vector3())).multiplyScalar(-scale);

    const copies = new Map();
    const membranes = [];
    function cloneMaterial(material) {
      if (!copies.has(material)) copies.set(material, material.clone());
      return copies.get(material);
    }
    group.traverse(object => {
      if (!object.isMesh) return;
      object.material = Array.isArray(object.material)
        ? object.material.map(cloneMaterial)
        : cloneMaterial(object.material);
      if (!url && organ === 'placenta' && /amnion/i.test(object.name) && !Array.isArray(object.material)) {
        const membrane = object.material.clone();
        membrane.transparent = true;
        membrane.depthWrite = false;
        membrane.opacity = 0.28;
        object.material = membrane;
        membranes.push(membrane);
      }
    });
    const materials = [...copies.values(), ...membranes].map(material => ({
      material, emissive: material.emissive?.clone(), intensity: material.emissiveIntensity,
    }));
    return {model: transform, materials};
  }, [scene, entry, organ, url, maxSize]);

  useEffect(() => () => materials.forEach(({material}) => material.dispose()), [materials]);
  useEffect(() => {
    for (const {material} of materials) {
      material.clippingPlanes = clippingPlanes || null;
      material.needsUpdate = true;
    }
  }, [materials, clippingPlanes]);
  useEffect(() => {
    for (const {material, emissive, intensity} of materials) {
      if (!emissive) continue;
      if (highlight > 0) {
        material.emissive.set('#cf842d');
        material.emissiveIntensity = highlight * 0.52;
      } else {
        material.emissive.copy(emissive);
        material.emissiveIntensity = intensity;
      }
    }
  }, [materials, highlight]);

  return <primitive object={model}/>;
}
