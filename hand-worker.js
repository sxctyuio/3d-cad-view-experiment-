// Runs MediaPipe off the page's main thread, so tracking never holds up drawing. Classic worker: its loader needs importScripts.
let Landmarker,model,tracker=null,delegate='',slow=0,seen=0;
const here=f=>new URL(f,self.location.href).href;
async function open(want){
  tracker?.close();tracker=null;
  tracker=await Landmarker.createFromOptions({wasmLoaderPath:here('vision_wasm_internal.js'),wasmBinaryPath:here('vision_wasm_internal.wasm')},
    {baseOptions:{modelAssetBuffer:model.slice(),delegate:want},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.6,minHandPresenceConfidence:.6,minTrackingConfidence:.5});
  delegate=want;slow=seen=0;
}
async function handle({data}){
  if(data.start){
    const [lib,file]=await Promise.all([import('./vision_bundle.js'),import('./hand_model.js')]);
    Landmarker=lib.HandLandmarker;model=Uint8Array.from(atob(file.default),c=>c.charCodeAt(0));
    try{await open('GPU');}catch{await open('CPU');}
    postMessage({ready:delegate});return;
  }
  const {frame,t}=data,began=performance.now();let r;
  try{r=tracker.detectForVideo(frame,t);}
  catch(e){if(delegate!=='GPU')throw e;await open('CPU');r=tracker.detectForVideo(frame,t);} // the graphics card gave up
  finally{frame.close();}
  const ms=performance.now()-began;
  postMessage({t,ms,delegate,hands:r.landmarks.map((points,i)=>({points,world:r.worldLandmarks[i],side:r.handednesses?.[i]?.[0]?.categoryName}))});
  // skip the first frames, which include setup; a GPU this slow is really software, and the CPU path is faster
  if(delegate==='GPU'&&++seen>3){slow+=ms;if(seen===10&&slow/7>70)await open('CPU');}
}
let queue=Promise.resolve();
onmessage=e=>{queue=queue.then(()=>handle(e)).catch(err=>postMessage({error:err.message||String(err)}));};
