import React from 'react';
import {getAnatomyDetails} from './anatomyDetails.js';

export default function StructureDetails({structure}) {
  const details = getAnatomyDetails(structure.sourceId);

  return (
    <article className="structure-details" aria-label="Anatomy details">
      <p className="structure-system">{structure.system === 'Unclassified' ? structure.system : structure.system + ' system'}</p>
      {details ? (
        <>
          <dl>
            <dt>Description</dt>
            <dd>{details.description}</dd>
            <dt>Function</dt>
            <dd>{details.role}</dd>
          </dl>
          <a href={details.source} target="_blank" rel="noreferrer">Read more in OpenStax</a>
        </>
      ) : (
        <p>Descriptions and functions are available for structures in the bundled reference atlas.</p>
      )}
    </article>
  );
}
