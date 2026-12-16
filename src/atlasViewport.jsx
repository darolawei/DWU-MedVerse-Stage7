import React, {lazy, Suspense} from 'react';
import {Canvas} from '@react-three/fiber';
import {Html, OrbitControls} from '@react-three/drei';

const AtlasModel = lazy(() => import('./atlasModel.jsx'));

export default function AtlasViewport({reset, spin, ...modelOptions}) {
  return (
    <Canvas
      onCreated={({gl}) => { gl.localClippingEnabled = true; }}
      camera={{position: [3, 2, 5], fov: 42}}
    >
      <ambientLight intensity={1.2}/>
      <directionalLight position={[3, 5, 4]} intensity={2.5}/>
      <directionalLight position={[-3, 1, -4]} intensity={1}/>
      <Suspense fallback={<Html center>Loading anatomy...</Html>}>
        <AtlasModel reset={reset} {...modelOptions}/>
      </Suspense>
      <OrbitControls makeDefault autoRotate={spin}/>
    </Canvas>
  );
}
