"""Read frame count, canvas size and per-frame durations straight from the .aseprite binaries
(there are no JSON exports in the pack). Output: client/src/game/anim-meta.json"""
import os, struct, json
ROOT = os.path.join(os.path.dirname(__file__), '..', 'client', 'public', 'assets', 'pixel-crawler')
out = {}
for d, _, fs in os.walk(ROOT):
    for f in fs:
        if not f.endswith('.aseprite'): continue
        p = os.path.join(d, f)
        try:
            b = open(p, 'rb').read()
            size, magic, frames, w, h = struct.unpack_from('<IHHHH', b, 0)
            if magic != 0xA5E0: continue
            off, durs = 128, []
            for _ in range(frames):
                fsize, fmagic, _old, dur = struct.unpack_from('<IHHH', b, off)
                if fmagic != 0xF1FA: break
                durs.append(dur); off += fsize
            rel = os.path.relpath(p, ROOT)[:-9]
            out[rel] = {'w': w, 'h': h, 'n': frames, 'd': durs}
        except Exception as e:
            print('skip', p, e)
dst = os.path.join(os.path.dirname(__file__), '..', 'client', 'src', 'game', 'anim-meta.json')
json.dump(out, open(dst, 'w'), separators=(',', ':'))
print(len(out), 'files')
for k in ['Entities/Characters/Body_A/Animations/Idle_Base/Idle_Down', "Entities/Characters/Body_A/Animations/Walk_Base/Walk_Side", 'Entities/Characters/Body_A/Animations/Run_Base/Run_Side', "Entities/Npc's/Knight/Idle/Idle", "Entities/Npc's/Knight/Run/Run", 'Environment/Structures/Stations/Bonfire/Bonfire_01', 'Environment/Structures/Stations/Bonfire/Fire_01', 'Environment/Structures/Stations/Furnace/Stone_02']:
    print(k.split('/')[-1], out.get(k))
