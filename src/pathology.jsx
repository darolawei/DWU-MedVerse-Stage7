import React, {Suspense, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Canvas} from '@react-three/fiber';
import {Html, OrbitControls, useGLTF} from '@react-three/drei';
import Tutor from './tutor.jsx';
import ModelBoundary from './ModelBoundary.jsx';
import OrganModel from './organModels.jsx';
import data from './pathology.json';
import {assetUrl} from './deployment.js';

function SpecimenViewer({specimen}) {
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  const viewport = useRef(null);
  const previousCenter = useRef(null);

  function changeZoom(next) {
    if (next === zoom || !viewport.current) return;
    const view = viewport.current;
    previousCenter.current = {
      x: (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth,
      y: (view.scrollTop + view.clientHeight / 2) / view.scrollHeight,
    };
    setZoom(next);
  }

  useLayoutEffect(() => {
    const view = viewport.current;
    const center = previousCenter.current;
    if (!view || !center) return;
    view.scrollLeft = center.x * view.scrollWidth - view.clientWidth / 2;
    view.scrollTop = center.y * view.scrollHeight - view.clientHeight / 2;
  }, [zoom]);

  return <figure className="specimen">
    <div className="specimen-heading">
      <div><small>{specimen.type}</small><h3>{specimen.title}</h3></div>
      <div className="specimen-zoom" aria-label="Specimen zoom controls">
        <button disabled={zoom === 1 || failed} onClick={() => changeZoom(zoom - 0.5)}>Zoom out</button>
        <output aria-label="Zoom level">{Math.round(zoom * 100)}%</output>
        <button disabled={zoom === 3 || failed} onClick={() => changeZoom(zoom + 0.5)}>Zoom in</button>
        <button disabled={zoom === 1 || failed} onClick={() => changeZoom(1)}>Reset zoom</button>
      </div>
    </div>
    <div ref={viewport} className="specimen-viewport" tabIndex={0} role="region" aria-label="Scrollable specimen image">
      {failed ? <p role="alert">The image did not load. Open the original specimen below.</p>
        : <div className="specimen-image" style={{width: zoom * 100 + '%', height: zoom * 100 + '%'}}>
          <img src={assetUrl('specimens/' + specimen.image)} alt={specimen.alt} onError={() => setFailed(true)}/>
        </div>}
    </div>
    <figcaption className="specimen-caption">
      <p>{specimen.detail}</p>
      <small>{specimen.credit} | <a href={specimen.licenseUrl} target="_blank" rel="noreferrer">{specimen.license}</a>
        {' | '}<a href={specimen.source} target="_blank" rel="noreferrer">Original specimen</a></small>
    </figcaption>
  </figure>;
}

function ImportedSpecimen({url}) {
  return <div className="pathology-view">
    <Canvas camera={{position: [0, 0.2, 4], fov: 40}}>
      <ambientLight intensity={0.8}/>
      <directionalLight position={[3, 4, 5]} intensity={2.25}/>
      <directionalLight position={[-3, 0.5, -2]} intensity={1.15} color="#b6d7ff"/>
      <ModelBoundary key={url}>
        <Suspense fallback={<Html center>Loading specimen...</Html>}>
          <OrganModel url={url}/>
        </Suspense>
      </ModelBoundary>
      <OrbitControls minDistance={1.7} maxDistance={8} enablePan={false}/>
    </Canvas>
  </div>;
}

export default function Pathology({guided = false, lessonComplete = false, onLessonCorrect}) {
  const [index, setIndex] = useState(() => guided ? data.findIndex(entry => entry.organ === 'Pneumonia') : 0);
  const [choice, setChoice] = useState(() => guided && lessonComplete ? data[index].correct : -1);
  const [upload, setUpload] = useState('');
  const item = data[index];

  useEffect(() => () => {
    if (!upload) return;
    useGLTF.clear(upload);
    URL.revokeObjectURL(upload);
  }, [upload]);

  function selectCase(next) {
    setIndex(next);
    setChoice(-1);
    setUpload('');
  }

  function importFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    setUpload(URL.createObjectURL(file));
    event.target.value = '';
  }

  return <section className="pathology-lab">
    <h2>PNG Pathology Laboratory / 06</h2>
    <label>Case <select value={index} disabled={guided} onChange={event => selectCase(+event.target.value)}>
      {data.map((entry, i) => <option key={entry.organ} value={i}>{entry.organ}</option>)}
    </select></label>
    <div className="specimen-layout">
      <SpecimenViewer key={item.organ} specimen={item.specimen}/>
      <aside className="specimen-case">
        <h3>Case exercise</h3>
        <p>{item.text}</p>
        <a href={item.url} target="_blank" rel="noreferrer">Suggested WHO reading</a>
        <h3>Fictional case</h3>
        <p>{item.case}</p>
        {item.caseReport && <p><a href={item.caseReport} target="_blank" rel="noreferrer">Related published case</a></p>}
        <div className="specimen-answers">
          {item.options.map((option, i) => <button key={option} aria-pressed={choice === i} onClick={() => {
            setChoice(i);
            if (guided && i === item.correct) onLessonCorrect();
          }}>{option}</button>)}
        </div>
        {choice >= 0 && <p role="status">{choice === item.correct ? 'Correct.' : 'Review the specimen and try again.'}</p>}
      </aside>
    </div>
    <details className="pathology-upload">
      <summary>Compare a reviewed 3D specimen</summary>
      <label>Import reviewed GLB <input type="file" accept=".glb" onChange={importFile}/></label>
      {upload && <><ImportedSpecimen url={upload}/><button onClick={() => setUpload('')}>Remove imported specimen</button></>}
    </details>
    <Tutor key={index} organ={item.organ}/>
  </section>;
}
