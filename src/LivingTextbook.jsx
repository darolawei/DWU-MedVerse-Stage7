import React, {Suspense, useEffect, useRef, useState} from 'react';
import {Canvas} from '@react-three/fiber';
import {Html, OrbitControls} from '@react-three/drei';
import InspectableOrgan from './InspectableOrgan.jsx';
import OrganModel from './organModels.jsx';
import {organSimulations} from './organSimulations.js';
import {textbookChapters as chapters, textbookSource} from './textbookChapters.js';
import './textbook.css';

const noClipping = [];
const reducedMotion = '(prefers-reduced-motion: reduce)';

class FigureBoundary extends React.Component {
  state = {failed: false};

  static getDerivedStateFromError() {
    return {failed: true};
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function Figure({cover = false, ...organProps}) {
  const fallback = <p className="book-figure-message" role="status">
    {cover ? 'DWU MedVerse' : 'The 3D plate is unavailable. You can still read the chapter and open the source.'}
  </p>;
  return <div className={cover ? 'book-cover-art' : 'book-viewport'} aria-hidden={cover || undefined}>
    <FigureBoundary fallback={fallback}>
      <Canvas camera={cover ? {position: [0.8, 0.45, 3.25], fov: 35} : {position: [0.32, 0.2, 1.1], fov: 38}}
        frameloop={cover ? 'demand' : 'always'} fallback={fallback}>
        <ambientLight intensity={1.45}/>
        <directionalLight position={[2, 3, 3]} color="#ffe0bf" intensity={2.2}/>
        <directionalLight position={[-1, -0.35, -1]} color="#a7dfff" intensity={1.85}/>
        <Suspense fallback={<Html center><span className="book-loading" role="status">Loading 3D plate…</span></Html>}>
          {cover ? <OrganModel organ="heart" maxSize={1.85}/> : <InspectableOrgan
            {...organProps} clippingPlanes={noClipping} separation={0} zoom={1}/>}
        </Suspense>
        {!cover && <OrbitControls enablePan={false} minDistance={0.52} maxDistance={1.7}/>}
      </Canvas>
    </FigureBoundary>
  </div>;
}

function LivePlate({chapter, number}) {
  const [playing, setPlaying] = useState(() => !window.matchMedia(reducedMotion).matches);
  const [flow, setFlow] = useState(true);
  const [labels, setLabels] = useState(false);
  const [parts, setParts] = useState([]);
  const [picked, setPicked] = useState('');
  const [playbackRate, setPlaybackRate] = useState(1);
  const [reset, setReset] = useState(0);
  const simulation = organSimulations[chapter.id];

  return <section className="book-plate" aria-labelledby="book-plate-title">
    <div className="book-plate-header">
      <span className="book-eyebrow">Interactive plate {number}</span>
      <span className="book-play-state" data-playing={playing}>{playing ? 'Playing' : 'Paused'}</span>
      <h2 id="book-plate-title">{simulation.title}</h2>
    </div>
    <Figure key={reset} organ={chapter.id} {...{playing, flow, labels, picked, playbackRate}}
      onParts={setParts} onPick={setPicked}/>
    <div className="book-plate-footer">
      <div className="book-controls">
        <button className="book-primary" onClick={() => setPlaying(value => !value)}>{playing ? 'Pause' : 'Play'}</button>
        <button aria-pressed={flow} onClick={() => setFlow(value => !value)}>Pathways</button>
        <button aria-pressed={labels} onClick={() => setLabels(value => !value)}>Labels</button>
        <button onClick={() => setReset(value => value + 1)}>Reset view &amp; motion</button>
      </div>
      <div className="book-controls">
        <label>Speed <select value={playbackRate} onChange={event => setPlaybackRate(Number(event.target.value))}>
          <option value="0.5">0.5×</option><option value="1">1×</option><option value="1.5">1.5×</option>
        </select></label>
        <label>Structure <select value={parts.includes(picked) ? picked : ''} disabled={!parts.length}
          onChange={event => setPicked(event.target.value)}>
          <option value="">Select a structure</option>
          {parts.map(part => <option key={part}>{part}</option>)}
        </select></label>
      </div>
      {flow && <ul className="book-legend" aria-label="Pathway legend">{simulation.legend.map(([color, label]) =>
        <li key={label}><span style={{background: color}}/>{label}</li>,
      )}</ul>}
      <p className="book-plate-caption">{simulation.description} Drag to rotate. Scroll or pinch to zoom.</p>
    </div>
  </section>;
}

function readBookmark(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return {
      chapter: chapters.some(chapter => chapter.id === saved?.chapter) ? saved.chapter : '',
      complete: Array.isArray(saved?.complete) ? chapters.filter(chapter => saved.complete.includes(chapter.id))
        .map(chapter => chapter.id) : [],
    };
  } catch {
    return {chapter: '', complete: []};
  }
}

export default function LivingTextbook({userId}) {
  const storageKey = 'medverse.textbook.' + userId;
  const [bookmark, setBookmark] = useState(() => readBookmark(storageKey));
  const [open, setOpen] = useState(false);
  const [answer, setAnswer] = useState(null);
  const title = useRef(null);
  const {chapter: savedChapter, complete} = bookmark;
  const index = Math.max(0, chapters.findIndex(chapter => chapter.id === savedChapter));
  const chapter = chapters[index];

  useEffect(() => {
    if (!savedChapter) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(bookmark));
    } catch {
      // Reading and chapter checks remain available within this visit.
    }
  }, [bookmark, savedChapter, storageKey]);

  useEffect(() => {
    title.current?.focus({preventScroll: true});
  }, [open, chapter.id]);

  function goTo(chapterIndex) {
    setBookmark(current => ({...current, chapter: chapters[chapterIndex].id}));
    setAnswer(null);
    setOpen(true);
    window.scrollTo(0, 0);
  }

  function closeBook() {
    setOpen(false);
    window.scrollTo(0, 0);
  }

  function checkAnswer(option) {
    setAnswer(option);
    if (option !== chapter.correct) return;
    setBookmark(current => current.complete.includes(chapter.id) ? current
      : {...current, complete: [...current.complete, chapter.id]});
  }

  return <main className="living-textbook">
    {!open ? <div className="book-shelf">
      <section className="book-cover" aria-labelledby="book-title">
        <div className="book-cover-copy">
          <p className="book-eyebrow">DWU MedVerse · Learning library</p>
          <h1 id="book-title" ref={title} tabIndex={-1}>Living<br/>Textbook</h1>
          <p className="book-cover-subtitle">Human anatomy &amp; physiology</p>
          <p>Read a chapter, open its 3D plate, and follow the processes that keep the body working.</p>
          <button className="book-primary" onClick={() => goTo(index)}>
            {savedChapter ? 'Resume reading' : 'Open textbook'} <span aria-hidden="true">→</span>
          </button>
        </div>
        <Figure cover/>
      </section>
      <section className="book-index" aria-labelledby="book-index-title">
        <div className="book-index-header">
          <div><h2 id="book-index-title">Contents</h2><p>{complete.length} of {chapters.length} chapter checks complete</p></div>
          <a href={textbookSource} target="_blank" rel="noreferrer">OpenStax reference ↗</a>
        </div>
        <ol>{chapters.map((item, itemIndex) => <li key={item.id}>
          <button onClick={() => goTo(itemIndex)}>
            <span className="book-index-number">{String(itemIndex + 1).padStart(2, '0')}</span>
            <span><small>{item.system}</small><strong>{item.title}</strong></span>
            <span aria-hidden="true">{complete.includes(item.id) ? '✓' : '→'}</span>
            {complete.includes(item.id) && <span className="book-sr-only">Check complete</span>}
          </button>
        </li>)}</ol>
      </section>
    </div> : <>
      <div className="book-toolbar">
        <button onClick={closeBook}>← Contents</button>
        <label>Chapter <select value={index} onChange={event => goTo(Number(event.target.value))}>
          {chapters.map((item, itemIndex) => <option key={item.id} value={itemIndex}>{itemIndex + 1}. {item.title}</option>)}
        </select></label>
        <span>{complete.length} of {chapters.length} checks complete</span>
      </div>
      <div className="book-spread">
        <article className="book-page" aria-labelledby="book-chapter-title">
          <p className="book-eyebrow">Chapter {String(index + 1).padStart(2, '0')} · {chapter.system}</p>
          <h1 id="book-chapter-title" ref={title} tabIndex={-1}>{chapter.title}</h1>
          <p className="book-reading">{chapter.reading}</p>
          <div className="book-observe">
            <h2>Observe the model</h2><p>{chapter.observe}</p>
          </div>
          <fieldset className="book-question">
            <legend>Check your understanding</legend>
            <p>{chapter.question}</p>
            <div className="book-options">{chapter.options.map((option, optionIndex) =>
              <button key={option} aria-pressed={answer === optionIndex} onClick={() => checkAnswer(optionIndex)}>{option}</button>,
            )}</div>
            <p className="book-feedback" role="status">
              {answer === chapter.correct ? 'Correct. ' + chapter.explanation
                : answer !== null ? 'Try again. Use the chapter or replay the plate.'
                  : complete.includes(chapter.id) ? 'Chapter check complete.' : ''}
            </p>
          </fieldset>
          <a href={organSimulations[chapter.id].source} target="_blank" rel="noreferrer">Read the OpenStax section ↗</a>
        </article>
        <LivePlate key={chapter.id} chapter={chapter} number={index + 1}/>
      </div>
      <div className="book-pagination">
        <button disabled={index === 0} onClick={() => goTo(index - 1)}>← Previous chapter</button>
        <span>Chapter {index + 1} of {chapters.length}</span>
        {index < chapters.length - 1
          ? <button onClick={() => goTo(index + 1)}>Next chapter →</button>
          : <button onClick={closeBook}>Return to contents</button>}
      </div>
      <p className="book-note">The plates use simplified teaching animations of anatomy and flow.</p>
    </>}
  </main>;
}
