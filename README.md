# DWU MedVerse AI — Stage 7
Educational prototype with a bundled 3D human reference atlas. The Atlas opens on the muscle and skeleton layers. Choose Surface, Muscles, Skeleton, or Organs to change layers, or turn individual body systems on and off.

## Run
Install Node.js 20.19+ or 22.12+. Open this folder in a terminal, run `npm install`, then `npm run dev`. Open the localhost URL printed by Vite. `npm run build` creates dist/.

## Anatomical assets

The bundled reference contains 250 named structures across ten display systems. It is a neutral model adapted from an adult male source. Reproductive anatomy and some fine structures are omitted, and the kidney shapes are illustrative. See [model credits and license](public/models/ATTRIBUTION.txt) for the upstream sources, the model adaptations, and CC BY-SA 4.0 licensing.

Search the structure directory by name or filter it by body system. Select a name or click a visible structure in the model to open its description and function. All 250 bundled structures have reference notes with links to OpenStax. Use the Model labels menu for leader lines from the selected and hovered structures to names outside the body. All visible structures shows the same callouts in pages when the viewport fills up.

To use another atlas, choose Import GLB or place licensed sex-specific files at public/models/male.glb and public/models/female.glb and select them from the Model menu.

Obtain an appropriately licensed atlas from Z-Anatomy (https://www.z-anatomy.com/) or BodyParts3D (https://lifesciencedb.jp/bp3d/). Check the specific release license, attribution and redistribution conditions. Import into Blender. Preserve separate named meshes for structures. Set a custom property `system` on each mesh or its parent using exactly one of: Integumentary, Skeletal, Muscular, Nervous, Endocrine, Cardiovascular, Lymphatic, Respiratory, Digestive, Urinary, Reproductive. Optionally set `label` on each mesh. Export glTF 2.0 binary (.glb) with Custom Properties enabled and materials/textures included. Place files at public/models/male.glb and public/models/female.glb, or import a GLB through the UI. Do not assume the source atlas covers both sexes or all systems; audit coverage first. Unclassified meshes remain visible. For large atlases, simplify meshes and use texture compression after testing. Keep attribution and license files with assets.

## Limitations
The atlas is an educational preview. The VR lab, optional NVIDIA tutor and hospital exercises are described below. No clinical validation, offline service worker or real medical dataset is included. The tutor uses twelve bundled reference entries. Transparency and isolation operate on imported meshes. Fullscreen depends on browser support. Test model load, selection, filters, camera, texture rendering and both atlas variants before a pilot.

## Stage 3 additions
Imported GLB meshes support world-axis clipping (Y-up atlas assumed), signed offset in model units, reversed clipping, hide/restore by structure label, and approximate exploded view using local mesh centers. Clipping exposes open mesh surfaces, not sealed anatomical cuts. Imported atlas orientation and scale must be checked; nested mesh transforms may produce uneven explosion. No automatic tissue segmentation.

The volume slice lab includes a synthetic CT phantom and JSON import, three voxel-index planes, and window/level controls. It is separate from the GLB viewer; no registration or volume rendering. JSON shape is [x,y,z], data flattened x-fastest. Only use approved de-identified data. Install 3D Slicer from https://www.slicer.org/, load a scalar CT/MRI volume, open Python Interactor, run `exec(open(r'C:\Projects\DWU-MedVerse-AI\slicer\export_volume.py').read())`, then call `export_volume(slicer.util.getNode('YourVolume'), r'C:\Projects\volume.json', 'CT', 2)` (replace node name, path and modality). Import JSON in the web app. Stride downsamples; no patient metadata is exported, but voxel data itself may identify people. Index views do not preserve physical spacing, orientation or diagnostic fidelity. For anatomical planes, reorient/resample to a known canonical orientation in Slicer first and verify. Use Slicer itself for full-resolution imaging and segmentation.

## Stage 3 verification
Run npm install, npm run build, npm run dev. Test imported GLB with distinct labeled meshes: clipping both directions on each axis, offset, removal/restore, explosion and reset slider. Test phantom and all three volume planes, slice endpoints, window/level, malformed JSON and a permitted Slicer export. No clinical use. No patient scan assets are bundled.

## Stage 4 VR extension

Use the Immersive Laboratory's Atlas labels or Selected part menu to inspect named organ meshes. Use Exploded view to separate the pieces, Isolate part to view one structure, and Zoom to magnify the model. Drag the viewport to orbit. In the headset, use Inspect parts and point at a mesh, or use Next label to browse internal parts. Explode parts, Zoom in and Isolate part are also on the headset panels.

The Heart reference has 14 meshes, including four chambers, four valves, the interventricular septum and papillary muscles. The assembled heart beats at an illustrative 72 beats per minute. Blue and red markers follow teaching paths for oxygen-poor and oxygen-rich blood through the heart, lungs and body. Show all parts and reassemble to play the animation. For anatomy and circulation references, see [OpenStax Heart Anatomy](https://openstax.org/books/anatomy-and-physiology-2e/pages/19-1-heart-anatomy) and [Circulatory Pathways](https://openstax.org/books/anatomy-and-physiology-2e/pages/20-5-circulatory-pathways).

All ten reference models have a physiology animation. The lungs expand and recoil as airflow reverses. The other models illustrate motor signaling, liver blood processing and bile drainage, kidney filtration and urine drainage, pancreatic secretion, splenic blood filtration, thymic T-cell maturation, aortic flow, and maternal–fetal circulation. Use the on-screen legend and the linked physiology reference for each organ. The paths are teaching overlays on the model geometry. Play and pause are available on desktop and in the headset.

Run npm install and npm run dev. Choose Open VR laboratory. Desktop orbit preview works without a headset. For standalone headsets serve over trusted HTTPS (localhost is only local to the device); use a WebXR-compatible browser that supports floor-relative tracking. Enter VR with a user click. Aim and hold trigger to grab the organ; release to drop. Choose a reference from the organ library or import a GLB. The lab centers and scales organs to the display stand. Use Next organ on the headset panel to change references. The panel next to the organ can toggle clipping, hide or restore the organ, and reset its position. Aim at a button and squeeze and release the controller trigger to use it. The desktop controls share the panel's settings. The clipping plane follows the organ as you move it. Optional hand models depend on device support. Use a controller for the interaction steps. Physical-headset testing is still pending. OpenXR is provided by the compatible browser/runtime, not a separate native integration. Omniverse is optional asset preparation via Blender/USD conversion, not a live connection.

### Collaborative classroom design (not implemented)
Authenticated WebSocket server with room IDs, lecturer/student roles, authoritative object ownership, pose updates at 10–20 Hz, versioned dissection events and reconnect snapshots. Use TLS, access control, rate limits and no patient data. Keep models local and exchange asset IDs rather than meshes. Lecturer controls shared cuts; students can use private copies. Test latency and conflicting grabs before deployment.

## Stage 5 tutor
In a separate terminal: `cd backend`, `python -m venv .venv`, `.venv\Scripts\python -m pip install -r requirements.txt`, `.venv\Scripts\python -m uvicorn app:app --port 8000`. In the project root run `npm install` and `npm run dev`. Offline reference mode works without a key. Copy backend/.env.example to backend/.env and enter your NVIDIA API key and exact chat model ID from build.nvidia.com; restart backend. Never commit .env. The in-memory reference index uses hashed lexical embeddings, not a trained medical embedding model. Seed notes are draft educational paraphrases with reference links, not lecturer-approved. Voice controls are desktop/browser only; immersive voice and VR highlighting are not implemented. Exact-name atlas highlighting requires matching GLB labels. Quiz retries are a simple adaptive rule. Do not expose this unauthenticated development server publicly. No patient data. Safety rules are incomplete and generated answers require review.

## Stage 6: PNG pathology laboratory
Open Pathology to examine published specimen images for seven learning modules. Use the zoom controls to inspect the field and open Original specimen for the source. CDC, Wellcome Collection and Wikimedia Commons images are credited individually with their licenses. The teaching exercises are fictional. A separately reviewed GLB can be loaded under Compare a reviewed 3D specimen.

Windows: from backend run `python -m venv .venv`, `.venv\Scripts\python -m pip install -r requirements.txt`, `Copy-Item .env.example .env`, then `.venv\Scripts\python -m uvicorn app:app --port 8000`. Set NVIDIA_API_KEY and NVIDIA_MODEL in .env for hosted inference; blank values enable local retrieval. In a second terminal at project root run `npm install` and `npm run dev`. Open http://localhost:5173. The inherited tutor uses hashed lexical vectors, not trained medical embeddings. API keys must stay server-side. No live inference or browser/headset testing performed.

## Stage 7 hospital
Start backend and frontend as in Stage 6. Choose Hospital in navigation. Select the clinician for the case handover, the patient to start the interview, or the monitor for synthetic vital signs. In VR, point and select those same stations. The interview, case reasoning and feedback export stay in the browser panel. VR requires trusted HTTPS and a compatible headset.

In Patient interview, enter a question or choose a suggested question. With Speak interview selected, the clinician reads the question and the patient answers aloud using the browser's speech voices. The transcript supports replay, and the reasoning prompt has a separate Read reasoning question button.

The patient uses NVIDIA NIM to generate conversational replies in the selected fictional case. Set NVIDIA_API_KEY and NVIDIA_MODEL in backend/.env using backend/.env.example as a template, then restart FastAPI. NVIDIA receives the current question, up to four recent interview turns and a summary of patient-reported facts. Vitals, lab results and reasoning answers remain in their own sections. If NIM is unavailable, the hospital shows the connection issue. Turn on Allow scripted practice if NVIDIA is unavailable to make scripted replies available as a fallback.

## Guided respiratory lesson

Choose **Respiratory lesson** in the navigation. Select the trachea and bronchi in the Atlas, observe airflow in the Immersive Lab, answer the comparison specimen question in Pathology, then review the fictional patient's history, vital signs, and synthetic results in Hospital. The final assessment gives feedback and exports an anonymous JSON results file. The pneumonia specimen illustrates a mechanism of impaired gas exchange and belongs to a separate published case.

The lesson works with keyboard and mouse. If hosted inference is unavailable, the interview can use scripted backend replies. If the API itself is unavailable, the learner can read the written case history and still finish. Progress and assessment results are saved in the current browser. The lesson does not store the interview transcript or send results to a central account. Lecturers can review an exported result. This starter lesson is ready for lecturer review ahead of a classroom pilot.

## Serve the built app

### GitHub Pages portal entry

Run `npm ci` and `npm run build:pages`. Publish the contents of `dist/` at the root of the `gh-pages` branch with a `.nojekyll` file. GitHub Pages offers staff and student demo sign-in using fictional records. Demo changes stay in the browser. The entry also links to the school server when configured.

### FastAPI

Staff and students sign in at the FastAPI server’s main URL. MedVerse opens their role-specific dashboard after sign-in. From the backend directory, create the first staff account with `.\.venv\Scripts\python.exe -m portal staffname "Staff Name"` (replace the username and display name). The command prompts for the password. Staff can create accounts, enroll students, publish courses and lessons, post announcements, and mark submitted work. Students change their temporary password at first sign-in, then see their own courses and results. Browser-saved respiratory lesson progress is tied to the signed-in account.

The portal uses a SQLite database at `backend/portal.sqlite3` by default. On a hosted instance, set `MEDVERSE_PORTAL_DB` to a database file on persistent storage and serve the built app and API from the same HTTPS origin. Set `MEDVERSE_PORTAL_SECURE_COOKIE=1` for the hosted instance. Leave `MEDVERSE_ACCESS_PASSWORD` empty when you want to reach the portal directly through its individual sign-in page. Keep NVIDIA disabled on publicly reachable deployments unless the inference API has appropriate access controls.

GitHub Pages can link to the school portal when its build has `VITE_MEDVERSE_PORTAL_URL` set to the hosted HTTPS page, for example `https://portal.example.edu/?portal`. The school server handles sign-in, accounts, courses, and marks.

Run npm run build from the project root. Then start Uvicorn from backend with the backend virtual environment:

    .\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8000

Open http://127.0.0.1:8000. FastAPI serves both the built frontend and the API. If you instead host dist separately, route /api to FastAPI on the same public HTTPS origin. For a headset or classroom deployment, put an HTTPS reverse proxy in front of Uvicorn and set MEDVERSE_ACCESS_PASSWORD in backend/.env. The sign-in username is medverse. Use a strong shared password and keep the backend bound to loopback. Apply request-size and per-user rate limits at the gateway for a shared deployment.

Without a password, hosted inference is restricted to loopback clients. Keep the Vite dev server bound to loopback. When NIM is enabled, questions go to NVIDIA. Use fictional prompts and keep identifiable information out of all questions. Each backend worker limits hosted inference to two concurrent requests and 30 requests per minute. The health route reports NIM configuration and local eligibility. A live provider request is needed to verify the key and model.
