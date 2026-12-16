import React, {useMemo, useRef, useState} from 'react';
import {Html} from '@react-three/drei';
import {useFrame, useThree} from '@react-three/fiber';
import {Vector3} from 'three';

const rowHeight = 25;
const padding = 15;
const pageFooter = 42;

function screenCenter(_object, _camera, {width, height}) {
  return [width / 2, height / 2];
}

function spread(points, minimum, maximum) {
  points.sort((a, b) => a.y - b.y);
  let previous = minimum - rowHeight;
  for (const item of points) {
    item.labelY = Math.max(item.y, previous + rowHeight);
    previous = item.labelY;
  }
  let next = maximum + rowHeight;
  for (let index = points.length - 1; index >= 0; index--) {
    const item = points[index];
    item.labelY = Math.min(item.labelY, next - rowHeight);
    next = item.labelY;
  }
}

export default function AtlasLabels({points, outline, selected, onSelect, single = false}) {
  const {size} = useThree();
  const overlay = useRef(null);
  const [page, setPage] = useState(0);
  const projected = useMemo(() => new Vector3(), []);
  const perSide = Math.max(1, Math.floor((size.height - padding * 2 - pageFooter) / rowHeight));
  const pageSize = perSide * 2;
  const pages = Math.max(1, Math.ceil(points.length / pageSize));
  const currentPage = Math.min(page, pages - 1);
  const visiblePoints = useMemo(
    () => points.slice(currentPage * pageSize, (currentPage + 1) * pageSize),
    [points, currentPage, pageSize],
  );

  useFrame(({camera}) => {
    if (!overlay.current) return;
    camera.updateMatrixWorld();
    const lines = overlay.current.querySelectorAll('[data-leader]');
    const buttons = overlay.current.querySelectorAll('[data-structure]');
    const {width, height} = size;
    let bodyLeft = width / 2;
    let bodyRight = width / 2;
    for (const corner of outline) {
      projected.copy(corner).project(camera);
      if (Math.abs(projected.z) > 1) continue;
      const x = (projected.x + 1) * width / 2;
      bodyLeft = Math.min(bodyLeft, x);
      bodyRight = Math.max(bodyRight, x);
    }
    const anchors = [];
    for (let index = 0; index < buttons.length; index++) {
      const point = visiblePoints[index];
      const button = buttons[index];
      const line = lines[index];
      if (!point || !line) continue;
      projected.copy(point.position).project(camera);
      const visible = Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 && Math.abs(projected.z) <= 1;
      button.style.visibility = visible ? 'visible' : 'hidden';
      line.style.visibility = button.style.visibility;
      if (!visible) continue;
      anchors.push({
        x: (projected.x + 1) * width / 2,
        y: (1 - projected.y) * height / 2,
        button, line,
      });
    }

    anchors.sort((a, b) => a.x - b.x);
    const middle = (bodyLeft + bodyRight) / 2;
    const naturalSplit = anchors.filter(anchor => anchor.x < middle).length;
    const split = Math.max(anchors.length - perSide, Math.min(perSide, naturalSplit));
    const left = anchors.slice(0, split);
    const right = anchors.slice(split);
    const maxY = height - padding - (pages > 1 ? pageFooter : 0);
    spread(left, padding, maxY);
    spread(right, padding, maxY);
    const railPadding = Math.min(156, width * 0.32);
    const leftRail = Math.max(railPadding, Math.min(width / 2 - 12, bodyLeft - 24));
    const rightRail = Math.min(width - railPadding, Math.max(width / 2 + 12, bodyRight + 24));
    for (const [side, items] of [[-1, left], [1, right]]) {
      for (const {x, y, labelY, button, line} of items) {
        const rail = side < 0 ? leftRail : rightRail;
        button.style.transform = 'translate(' + rail + 'px,' + labelY + 'px) translate(' +
          (side < 0 ? '-100%' : '0') + ',-50%)';
        line.querySelector('polyline').setAttribute('points',
          [x + ',' + y, (rail - side * 13) + ',' + labelY, rail + ',' + labelY].join(' '));
        line.querySelector('circle').setAttribute('cx', x);
        line.querySelector('circle').setAttribute('cy', y);
      }
    }
  });

  return (
    <Html fullscreen calculatePosition={screenCenter} style={{pointerEvents: 'none'}} zIndexRange={[2, 0]}>
      <div ref={overlay} className="atlas-label-overlay" aria-label="Visible structure labels">
        <svg className="atlas-leaders" aria-hidden="true" width="100%" height="100%">
          {visiblePoints.map(({name}) => <g key={name} data-leader className={selected === name ? 'leader-selected' : ''}>
            <polyline/><circle r="2.3"/>
          </g>)}
        </svg>
        {visiblePoints.map(({name}) => (
          <button key={name} type="button" data-structure={name} data-atlas-label={single ? '' : undefined}
            title={name} aria-pressed={selected === name} className="atlas-model-label"
            onPointerDown={event => event.stopPropagation()}
            onClick={event => { event.stopPropagation(); onSelect(name); }}>{name}</button>
        ))}
        {pages > 1 && <div className="atlas-label-pages">
          <button disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous labels</button>
          <span>{currentPage + 1} / {pages}</span>
          <button disabled={currentPage === pages - 1} onClick={() => setPage(currentPage + 1)}>Next labels</button>
        </div>}
      </div>
    </Html>
  );
}
