import {useEffect, useRef, useState} from 'react';

export default function useImmersiveVR(renderer, desktopStatus, optionalFeatures = []) {
  const [status, setStatus] = useState(desktopStatus);
  const [phase, setPhase] = useState('idle');
  const active = useRef(null);

  useEffect(() => () => {
    const session = active.current?.session;
    active.current = null;
    session?.end().catch(() => {});
  }, [renderer]);

  async function enter() {
    if (!renderer || active.current) return;
    if (!navigator.xr) {
      setStatus('Immersive VR unavailable on this browser or connection.');
      return;
    }

    const attempt = {session: null};
    active.current = attempt;
    setPhase('starting');
    let session;
    try {
      session = await navigator.xr.requestSession('immersive-vr', {
        requiredFeatures: ['local-floor'],
        optionalFeatures,
      });
      if (active.current !== attempt) {
        await session.end();
        return;
      }

      attempt.session = session;
      session.addEventListener('end', () => {
        if (active.current !== attempt) return;
        active.current = null;
        setPhase('idle');
        setStatus(desktopStatus);
      }, {once: true});
      renderer.xr.setReferenceSpaceType('local-floor');
      await renderer.xr.setSession(session);
      if (active.current === attempt) {
        setPhase('active');
        setStatus('VR session active');
      }
    } catch (error) {
      if (active.current === attempt) {
        active.current = null;
        setPhase('idle');
        setStatus('Could not enter VR: ' + error.message);
      }
      await session?.end().catch(() => {});
    }
  }

  async function exit() {
    try {
      await active.current?.session?.end();
    } catch (error) {
      setStatus('Could not exit VR: ' + error.message);
    }
  }

  return {enter, exit, phase, status, setStatus};
}
