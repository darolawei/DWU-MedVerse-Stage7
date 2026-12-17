import React, {lazy, Suspense, useCallback, useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import Imaging from './imaging.jsx';
import Tutor from './tutor.jsx';
import {assetUrl} from './deployment.js';
import {LessonAssessment, LessonGuide} from './RespiratoryLesson.jsx';
import {airwayTargets, completedStations, lessonKey, lessonStations, readProgress} from './respiratoryLesson.js';
import './style.css';

const AtlasViewport = lazy(() => import('./atlasViewport.jsx'));
const Hospital = lazy(() => import('./hospital.jsx'));
const Pathology = lazy(() => import('./pathology.jsx'));
const RequireSignIn = lazy(() => import('./Portal.jsx'));
const PortalDashboard = lazy(() => import('./Portal.jsx').then(module => ({default: module.PortalDashboard})));
const VR = lazy(() => import('./vr.jsx'));
const LivingTextbook = lazy(() => import('./LivingTextbook.jsx'));
const StructureDetails = lazy(() => import('./StructureDetails.jsx'));

const referenceUrl = assetUrl('models/reference.glb');
const bodySystems = {
  Integumentary: '#bd927e',
  Skeletal: '#e6d9bc',
  Muscular: '#a94248',
  Nervous: '#e5c65e',
  Endocrine: '#bd85d5',
  Cardiovascular: '#bd354a',
  Lymphatic: '#74b88c',
  Respiratory: '#d899a7',
  Digestive: '#b77a4d',
  Urinary: '#a65e85',
  Reproductive: '#b27e9b',
};
const allSystems = Object.keys(bodySystems);
const layerPresets = {
  Surface: ['Integumentary'],
  Muscles: ['Muscular', 'Skeletal'],
  Skeleton: ['Skeletal'],
  Organs: ['Cardiovascular', 'Respiratory', 'Digestive', 'Urinary', 'Endocrine', 'Lymphatic', 'Nervous'],
};
const referenceAliases = {
  Brain: ['Brain (cerebrum)'],
  Lungs: ['Left lung', 'Right lung'],
  Kidneys: ['Left kidney', 'Right kidney'],
};

function App({onLessonStructure}) {
  const [source, setSource] = useState('reference');
  const [url, setUrl] = useState(referenceUrl);
  const [sourceMessage, setSourceMessage] = useState('');
  const [structures, setStructures] = useState([]);
  const [enabled, setEnabled] = useState(onLessonStructure ? ['Respiratory'] : layerPresets.Muscles);
  const [opacity, setOpacity] = useState(1);
  const [selected, setSelected] = useState('');
  const [isolate, setIsolate] = useState(false);
  const [labelMode, setLabelMode] = useState('focus');
  const [structureSystem, setStructureSystem] = useState(onLessonStructure ? 'Respiratory' : '');
  const [query, setQuery] = useState('');
  const [spin, setSpin] = useState(false);
  const [reset, setReset] = useState(0);
  const [cut, setCut] = useState(false);
  const [axis, setAxis] = useState(1);
  const [offset, setOffset] = useState(0);
  const [reverse, setReverse] = useState(false);
  const [explode, setExplode] = useState(0);
  const [removed, setRemoved] = useState([]);

  useEffect(() => {
    if (source !== 'male' && source !== 'female') return;
    const controller = new AbortController();
    const modelPath = assetUrl('models/' + source + '.glb');
    async function checkModel() {
      try {
        const response = await fetch(modelPath, {method: 'HEAD', signal: controller.signal});
        if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
          throw new Error('File unavailable');
        }
        setUrl(modelPath);
      } catch {
        if (!controller.signal.aborted) setSourceMessage('File unavailable. Add a GLB to public/models or import one here.');
      }
    }
    checkModel();
    return () => controller.abort();
  }, [source]);

  useEffect(() => () => {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  }, [url]);

  function selectSource(nextSource, uploadUrl = '') {
    setSource(nextSource);
    setSourceMessage('');
    setUrl(nextSource === 'reference' ? referenceUrl : uploadUrl);
    setEnabled(nextSource === 'reference' ? layerPresets.Muscles : allSystems);
    setStructures([]);
    setSelected('');
    setRemoved([]);
    setQuery('');
    setStructureSystem('');
    setIsolate(false);
    setCut(false);
    setExplode(0);
  }

  function pickStructure(structure, clearSearch = false) {
    const {name, system} = structure;
    selectStructure(name);
    setRemoved(current => current.filter(item => item !== name));
    if (clearSearch) setQuery('');
    if (!system || !bodySystems[system]) return;
    setEnabled(current => {
      const visible = source === 'reference' && system !== 'Integumentary'
        ? current.filter(layer => layer !== 'Integumentary') : current;
      return visible.includes(system) ? visible : [...visible, system];
    });
  }

  function selectStructure(name) {
    setSelected(name);
    onLessonStructure?.(name);
  }

  function highlightFromTutor(name) {
    const candidates = [name, ...(referenceAliases[name] || [])].map(label => label.toLowerCase());
    const match = structures.find(structure => candidates.includes(structure.name.toLowerCase()));
    if (match) pickStructure(match, true);
  }

  function applyPreset(layers) {
    setEnabled(layers);
    setSelected('');
    setIsolate(false);
    setQuery('');
  }

  const displayStatus = url === referenceUrl ? '3D human reference atlas'
    : url ? 'Imported anatomical model' : 'Choose an anatomy model';
  const selectedStructure = structures.find(structure => structure.name === selected);
  const systemsWithStructures = [...new Set(structures.map(structure => structure.system))].sort();
  const structureGroups = new Map();
  const search = query.trim().toLowerCase();
  for (const structure of structures) {
    if (structureSystem && structure.system !== structureSystem) continue;
    if (!structure.name.toLowerCase().includes(search)) continue;
    if (!structureGroups.has(structure.system)) structureGroups.set(structure.system, []);
    structureGroups.get(structure.system).push(structure);
  }
  const visibleSystems = source === 'reference'
    ? allSystems.filter(system => system !== 'Reproductive')
    : allSystems;

  return <>
    <header>
      <strong>MEDVERSE <em>AI</em></strong><small>DWU • DISSECTION LAB / 03</small>
      <button onClick={() => document.fullscreenElement
        ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()}>Full screen</button>
    </header>
    <main>
      <aside>
        <h3>ANATOMICAL ATLAS</h3>
        <label className="atlas-source">Model
          <select value={source} onChange={event => selectSource(event.target.value)}>
            <option value="reference">Reference atlas</option>
            <option value="male">Male GLB from models folder</option>
            <option value="female">Female GLB from models folder</option>
            {source === 'upload' && <option value="upload">Imported GLB</option>}
          </select>
        </label>
        {sourceMessage && <p role="status">{sourceMessage}</p>}
        <label className="upload">Import GLB
          <input type="file" accept=".glb" onChange={event => {
            const file = event.target.files[0];
            if (!file) return;
            selectSource('upload', URL.createObjectURL(file));
            event.target.value = '';
          }}/>
        </label>
        {source === 'reference' && <div className="atlas-presets">
          {Object.entries(layerPresets).map(([name, layers]) => (
            <button key={name} aria-pressed={layers.length === enabled.length && layers.every(layer => enabled.includes(layer))}
              onClick={() => applyPreset(layers)}>{name}</button>
          ))}
        </div>}
        <h3>BODY SYSTEMS</h3>
        {visibleSystems.map(system => <label className="layer" key={system}>
          <input type="checkbox" checked={enabled.includes(system)} onChange={event => {
            const checked = event.target.checked;
            setEnabled(current => checked ? [...current, system] : current.filter(layer => layer !== system));
          }}/>
          <i style={{background: bodySystems[system]}}/>{system}
        </label>)}
        <h3>STRUCTURES</h3>
        <input aria-label="Search anatomy" placeholder="Search anatomy" value={query} onChange={event => setQuery(event.target.value)}/>
        <label className="structure-filter">Filter by system
          <select value={structureSystem} onChange={event => setStructureSystem(event.target.value)}>
            <option value="">All systems</option>
            {systemsWithStructures.map(system => <option key={system}>{system}</option>)}
          </select>
        </label>
        <div className="names" role="region" aria-label="Anatomical structures">
          {systemsWithStructures.filter(system => structureGroups.has(system)).map(system => (
            <section key={system} className="structure-group" aria-label={system}>
              <h4>{system} <span>{structureGroups.get(system).length}</span></h4>
              {structureGroups.get(system).map(structure => (
                <button key={structure.name} aria-pressed={selected === structure.name}
                  onClick={() => pickStructure(structure)}>{structure.name}</button>
              ))}
            </section>
          ))}
          {structureGroups.size === 0 && structures.length > 0 && <p>No matching structures.</p>}
        </div>
      </aside>
      <section>
        <div className="bar"><span>{displayStatus}</span>
          <button onClick={() => setReset(current => current + 1)}>Reset camera</button>
        </div>
        <div className="view">
          {url ? <Suspense fallback={<p className="view-loading" role="status">Loading 3D viewer...</p>}>
            <AtlasViewport
              setSelected={selectStructure}
              {...{reset, spin, url, enabled, opacity, selected, isolate, labelMode, query,
                onStructures: setStructures, cut, axis, offset, reverse, explode, removed}}
            />
          </Suspense> : <div className="view-loading">
            <button onClick={() => selectSource('reference')}>Open reference atlas</button>
          </div>}
        </div>
        <div className="bar">
          <label>Opacity <input type="range" min="0.05" max="1" step="0.05" value={opacity} onChange={event => setOpacity(+event.target.value)}/></label>
          <button aria-pressed={isolate} onClick={() => setIsolate(!isolate)}>Isolate</button>
          <label>Model labels <select value={labelMode} onChange={event => setLabelMode(event.target.value)}>
            <option value="focus">Selected and hovered</option>
            <option value="all">All visible structures</option>
            <option value="none">Off</option>
          </select></label>
          <button aria-pressed={spin} onClick={() => setSpin(!spin)}>Rotate</button>
        </div>
        <div className="bar">
          <label><input type="checkbox" checked={cut} onChange={event => setCut(event.target.checked)}/> Clip model</label>
          <select aria-label="Clipping plane" value={axis} onChange={event => setAxis(+event.target.value)}>
            <option value={1}>Axial Y</option>
            <option value={0}>Sagittal X</option>
            <option value={2}>Coronal Z</option>
          </select>
          <label>Offset <input type="number" step="0.05" value={offset} onChange={event => setOffset(+event.target.value)}/></label>
          <label><input type="checkbox" checked={reverse} onChange={event => setReverse(event.target.checked)}/> Reverse</label>
          <label>Explode <input type="range" min="0" max="2" step="0.05" value={explode} onChange={event => setExplode(+event.target.value)}/></label>
          <button disabled={!selected} onClick={() => setRemoved(current => [...new Set([...current, selected])])}>Remove selected</button>
          <button onClick={() => setRemoved([])}>Restore tissues ({removed.length})</button>
        </div>
        <Imaging/>
      </section>
      <aside>
        <h3>STRUCTURE INSPECTOR</h3>
        <div aria-live="polite">
          <h2>{selected || 'No structure selected'}</h2>
          {selectedStructure ? (
            <Suspense fallback={<p>Loading anatomy details...</p>}>
              <StructureDetails structure={selectedStructure}/>
            </Suspense>
          ) : <p>Select a structure in the viewer or use the anatomy search.</p>}
        </div>
        <Tutor organ={selected} highlight={highlightFromTutor}/>
        <h3>MODEL STATUS</h3>
        <p>{structures.length} named structures loaded.</p>
        {source === 'reference' && <p><a href={assetUrl('models/ATTRIBUTION.txt')} target="_blank" rel="noreferrer">Model credits and license</a></p>}
        <small>Educational anatomy reference. Unclassified meshes remain visible.</small>
      </aside>
    </main>
  </>;
}

function Workspace({user, setUser, signOut}) {
  const [page, setPage] = useState('portal');
  const accountLessonKey = lessonKey + '.' + user.id;
  const [progress, setProgress] = useState(() => readProgress(accountLessonKey));
  const [saving, setSaving] = useState(true);

  useEffect(() => {
    try {
      window.localStorage.setItem(accountLessonKey, JSON.stringify(progress));
      setSaving(true);
    } catch {
      setSaving(false);
    }
  }, [progress, accountLessonKey]);

  function markAirway(name) {
    if (!airwayTargets.includes(name)) return;
    setProgress(current => current.airways.includes(name) ? current
      : {...current, airways: [...current.airways, name]});
  }

  function markStation(name) {
    setProgress(current => current[name] ? current : {...current, [name]: true});
  }

  const markHospital = useCallback(item => {
    setProgress(current => current.hospital[item] ? current
      : {...current, hospital: {...current.hospital, [item]: true}});
  }, []);

  function goToStep(step) {
    const locked = completedStations(progress).indexOf(false);
    if (locked >= 0 && step > locked) return;
    setProgress(current => ({...current, step}));
    window.scrollTo(0, 0);
  }

  function submitLesson(answers) {
    setProgress(current => ({...current, attempts: current.attempts + 1, result: {answers}}));
  }

  const guided = page === 'lesson';
  const station = guided ? lessonStations[progress.step].id : page;
  return <>
    <nav aria-label="MedVerse">
      <button aria-current={page === 'portal' ? 'page' : undefined} onClick={() => setPage('portal')}>Dashboard</button>
      <button aria-current={page === 'textbook' ? 'page' : undefined} onClick={() => setPage('textbook')}>Living textbook</button>
      <button aria-current={guided ? 'page' : undefined} onClick={() => setPage('lesson')}>Respiratory lesson</button>
      {['atlas', 'vr', 'pathology', 'hospital'].map(lab => <button key={lab}
        aria-current={page === lab ? 'page' : undefined} onClick={() => setPage(lab)}>{lab}</button>)}
      <button onClick={signOut}>Sign out</button>
    </nav>
    {user.demo && <p className="demo-session" role="status">Demo · {user.role === 'staff' ? 'Staff' : 'Student'} · Fictional data saved in this browser</p>}
    {guided && <LessonGuide progress={progress} saving={saving} onGo={goToStep}
      onCompleteBreathing={() => markStation('breathing')}/>}
    <Suspense fallback={<p role="status">Loading lab...</p>}>
      <React.Fragment key={(guided ? 'lesson-' : '') + station}>
        {station === 'portal' ? <PortalDashboard user={user} setUser={setUser} openLesson={() => setPage('lesson')}
          openTextbook={() => setPage('textbook')}/>
          : station === 'textbook' ? <LivingTextbook userId={user.id}/>
          : station === 'assessment' ? <LessonAssessment progress={progress} onSubmit={submitLesson}/>
          : station === 'hospital' ? <Hospital lessonProgress={guided ? progress.hospital : undefined}
            onLessonReview={guided ? markHospital : undefined}/>
          : station === 'vr' ? <VR guided={guided}/>
          : station === 'pathology' ? <Pathology guided={guided} lessonComplete={progress.specimen}
            onLessonCorrect={() => markStation('specimen')}/>
          : <App onLessonStructure={guided ? markAirway : undefined}/>}
      </React.Fragment>
    </Suspense>
  </>;
}

function Root() {
  return <Suspense fallback={<p role="status">Loading MedVerse…</p>}>
    <RequireSignIn>{session => <Workspace key={session.user.id} {...session}/>}</RequireSignIn>
  </Suspense>;
}

createRoot(document.getElementById('root')).render(<Root/>);
