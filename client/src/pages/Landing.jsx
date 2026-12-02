import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Nav from '../components/Nav.jsx';
import { useStore } from '../store.js';
import { loadImage } from '../game/assets.js';
import NAMED from '../game/named.json';
function useHeroScene(ref) {
  useEffect(() => {
    let dead = false;
    (async () => {
      const fl = await loadImage('Environment/Tilesets/Floors_Tiles.png'); const tr = await loadImage('Environment/Props/Static/Trees/Model_01/Size_05.png');
      const c = ref.current; if (!c || dead) return; const g = c.getContext('2d'); c.width = 480; c.height = 300; g.imageSmoothingEnabled = false;
      let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let y = 0; y < 19; y++) for (let x = 0; x < 30; x++) g.drawImage(fl, (1 + Math.floor(r() * 3)) * 16, (10 + Math.floor(r() * 2)) * 16, 16, 16, x * 16, y * 16, 16, 16);
      const trees = ['treeGreenL', 'treeYellowL', 'treeOrangeL', 'treeGoldL'].map((n) => NAMED[n]).sort(() => r() - 0.5);
      for (let i = 0; i < 16; i++) { const t = trees[i % 4]; g.drawImage(tr, t[1], t[2], t[3], t[4], Math.floor(r() * 440) - 20, 60 + Math.floor(r() * 240) - t[4] / 2, t[3], t[4]); }
    })();
    return () => { dead = true; };
  }, [ref]);
}
export default function Landing() {
  const ref = useRef(); useHeroScene(ref); const user = useStore((s) => s.user);
  return (<><Nav />
    <section className="hero"><canvas ref={ref} aria-hidden />
      <div className="inner">
        <div className="steps"><span>Explore</span><span>Interact</span><span>Accept quest</span><span>Solve DSA</span><span>Earn XP</span><span>Restore world</span></div>
        <h1>The Shattered Logic Loom</h1>
        <p>The Great Fracture has snapped the threads of the Logic Loom, and the kingdom is sliding into disorder. As an apprentice of the Order of Logic you will roam an open pixel-art world, talk to its people, solve real programming challenges in a live code editor — and watch every victory repair the land around you.</p>
        <p className="muted" style={{ fontSize: '.9rem' }}>Arrays, strings, and a first Loom fragment await in Firstlight Village. Six sealed regions wait beyond the gates.</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18, flexWrap: 'wrap' }}>
          {user ? <Link className="btn gold" to="/game">Continue your journey</Link> : <><Link className="btn gold" to="/register">Begin your apprenticeship</Link><Link className="btn" to="/login">Sign in</Link></>}
        </div>
      </div></section></>);
}
